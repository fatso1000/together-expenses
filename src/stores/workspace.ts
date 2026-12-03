/**
 * Multi-tenant cloud workspace store: owns platform config, user memberships, active
 * workspace lifecycle/quotas/RBAC, team invites, Stripe checkout/portal triggers, and
 * Platform Owner backoffice controls + safe impersonation.
 *
 * Persistence boundary: Firestore & Firebase Cloud Functions v2 via `src/lib/workspace-cloud.ts`.
 * Only the last selected `ACTIVE_WORKSPACE_KEY` ID is cached in `localStorage`.
 *
 * Connected to: `App.vue`, `src/stores/expenses.ts` (`lastLoadedAppData` hydration),
 * `src/stores/auth.ts`, `src/lib/ai-provider.ts`, `AdminBackoffice.vue`, `BillingSettings.vue`,
 * `TeamSettings.vue`, `firestore.rules`, and `functions/src/{provisioning,stripe,billing,workspace-triggers}.ts`.
 */
import { defineStore } from "pinia";
import { computed, ref, shallowRef, watch } from "vue";
import { useAuth } from "@/stores/auth";
import { formatIsoDate } from "@/lib/finance";
import {
  DEFAULT_PLATFORM_CONFIG,
  TRIAL_TERMS_VERSION,
  getPlanAnnualPriceCents,
  getPlanForBusinessSize,
  getTrialDaysRemaining,
  hasStorePermission,
  isWorkspaceHardBlocked,
  isWorkspaceWriteBlocked,
  resolveWorkspaceFeatures,
  type AiUsageMonth,
  type AuditLogEntry,
  type BillingInterval,
  type BillingPlan,
  type BusinessModePolicy,
  type EmailLogEntry,
  type ManagedAiConfig,
  type PlatformConfig,
  type StoreInvoice,
  type StorePermission,
  type StoreRole,
  type SupportTicket,
  type UserMembershipSummary,
  type UserProfileDocument,
  type WorkspaceAdminNote,
  type WorkspaceBanner,
  type WorkspaceBilling,
  type WorkspaceDocument,
  type WorkspaceFeatureFlags,
  type WorkspaceInvite,
  type WorkspaceLifecycleStatus,
  type WorkspaceMember,
  type WorkspaceNotificationPrefs,
  type WorkspaceQuotas,
} from "@/lib/saas-types";
import {
  acceptWorkspaceInvite,
  appendAuditLog,
  callCloudFunction,
  createCloudWorkspace,
  createInvoiceDocument,
  createSupportTicketDirect,
  createWorkspaceInvite,
  fetchAllWorkspaces,
  fetchPlatformEmailLogs,
  fetchPlatformSupportTickets,
  fetchWorkspaceAdminNote,
  fetchWorkspaceAiUsage,
  fetchWorkspaceAuditLogs,
  fetchWorkspaceDoc,
  fetchWorkspaceInvites,
  fetchWorkspaceInvoices,
  fetchWorkspaceMembers,
  findPendingInvitesForEmail,
  loadPlatformConfig,
  loadWorkspaceAppData,
  markInvoicePaidLocally,
  pushWorkspaceAppData,
  removeWorkspaceMember,
  revokeWorkspaceInvite,
  savePlatformConfig,
  saveWorkspaceAdminNote,
  subscribeWorkspaceDoc,
  updateSupportTicketStatus,
  updateWorkspaceAdminControl,
  updateWorkspaceMemberRole,
  updateWorkspaceMemberStatus,
  updateWorkspaceNotificationPrefs,
  upsertUserProfile,
} from "@/lib/workspace-cloud";
import type { AppData, AppMode, BusinessSize } from "@/lib/types";
import type { Unsubscribe } from "firebase/firestore";
import { today } from "@/lib/finance";
import { setManagedAiRuntimeContext } from "@/lib/ai-provider";
import { defaultProfile } from "@/lib/storage";

const ACTIVE_WORKSPACE_KEY = "together-active-workspace-id";

export interface ImpersonationState {
  workspaceId: string;
  workspaceName: string;
  writeEnabled: boolean;
  startedAt: number;
}

export const useWorkspace = defineStore("workspace", () => {
  const auth = useAuth();

  // --- Store State & Realtime Workspace Listener ---
  const platformConfig = ref<PlatformConfig>({ ...DEFAULT_PLATFORM_CONFIG });
  const userProfile = ref<UserProfileDocument | null>(null);
  const activeWorkspace = ref<WorkspaceDocument | null>(null);
  const members = ref<WorkspaceMember[]>([]);
  const invites = ref<WorkspaceInvite[]>([]);
  const incomingInvites = ref<WorkspaceInvite[]>([]);
  const invoices = ref<StoreInvoice[]>([]);
  const auditLogs = ref<AuditLogEntry[]>([]);
  const currentMonthAiUsage = ref<AiUsageMonth | null>(null);
  const impersonation = ref<ImpersonationState | null>(null);

  // Backoffice collections (Platform Owner only)
  const allWorkspaces = ref<WorkspaceDocument[]>([]);
  const emailLogs = ref<EmailLogEntry[]>([]);
  const supportTickets = ref<SupportTicket[]>([]);

  const loading = shallowRef(false);
  const bootstrappedUid = shallowRef<string | null>(null);
  const switchingWorkspace = shallowRef(false);
  const busy = shallowRef(false);
  const error = shallowRef("");
  const lastLoadedAppData = ref<AppData | null>(null);
  let activeWorkspaceUnsub: Unsubscribe | null = null;

  function detachWorkspaceListener() {
    if (activeWorkspaceUnsub) {
      activeWorkspaceUnsub();
      activeWorkspaceUnsub = null;
    }
  }

  // Keep the active workspace doc synced in real time so Stripe webhooks or Platform Owner
  // lifecycle updates (`trial` -> `active` / `read_only`) take effect without a full reload.
  function attachWorkspaceListener(workspaceId: string) {
    detachWorkspaceListener();
    try {
      activeWorkspaceUnsub = subscribeWorkspaceDoc(workspaceId, (fresh) => {
        if (!fresh) return;
        if (activeWorkspace.value?.id === workspaceId) {
          activeWorkspace.value = fresh;
        }
        allWorkspaces.value = allWorkspaces.value.map((ws) =>
          ws.id === workspaceId ? fresh : ws,
        );
      });
    } catch {
      // Non-fatal in offline/test environments
    }
  }

  // --- Derived Workspace Membership, Roles, Lifecycle & Quotas ---
  const memberships = computed<UserMembershipSummary[]>(() =>
    Object.values(userProfile.value?.memberships ?? {}),
  );

  const personalWorkspace = computed<UserMembershipSummary | null>(
    () => memberships.value.find((m) => m.mode === "personal") ?? null,
  );

  const hasPersonalWorkspace = computed<boolean>(() =>
    Boolean(personalWorkspace.value),
  );

  const hasBusinessWorkspace = computed<boolean>(() =>
    memberships.value.some((m) => m.mode === "business"),
  );

  const isResolvingWorkspace = computed<boolean>(() => {
    if (auth.status === "loading") return true;
    if (auth.isAuthenticated && bootstrappedUid.value !== auth.user.uid) {
      return true;
    }
    if (switchingWorkspace.value) return true;
    return false;
  });

  // Trust the verified Firebase Auth custom claim exclusively so revoked platform admins
  // cannot retain client-side `/admin` access from a stale Firestore `users/{uid}` cache.
  const isPlatformOwner = computed(() => auth.isPlatformOwner);

  const activeRole = computed<StoreRole | null>(() => {
    if (!activeWorkspace.value) return null;
    if (impersonation.value) {
      return impersonation.value.writeEnabled ? "store_owner" : "viewer";
    }
    const uid = auth.user.uid;
    const memberRecord = members.value.find((m) => m.uid === uid);
    if (memberRecord) {
      // Never fall back to cached `userProfile.memberships` if live membership is disabled/inactive.
      return memberRecord.status === "active" ? memberRecord.role : null;
    }
    const summary = userProfile.value?.memberships?.[activeWorkspace.value.id];
    if (summary) return summary.role;
    if (activeWorkspace.value.ownerUid === uid) return "store_owner";
    return null;
  });

  const isManagedAiActive = computed(() =>
    Boolean(
      activeWorkspace.value?.managedAi?.enabled &&
        !isWorkspaceWriteBlocked(activeWorkspace.value?.lifecycleStatus),
    ),
  );

  const isReadOnlyImpersonation = computed(
    () => Boolean(impersonation.value && !impersonation.value.writeEnabled),
  );

  const businessModePolicy = computed<BusinessModePolicy>(
    () => platformConfig.value.businessModePolicy ?? "open",
  );

  const canCreatePersonalWorkspace = computed<boolean>(
    () =>
      auth.isAuthenticated &&
      !auth.needsEmailVerification &&
      !hasPersonalWorkspace.value,
  );

  const canCreateBusinessWorkspace = computed<boolean>(
    () =>
      auth.isAuthenticated &&
      !auth.needsEmailVerification &&
      (isPlatformOwner.value || businessModePolicy.value !== "disabled"),
  );

  const enabledPricingPlans = computed<BillingPlan[]>(() =>
    platformConfig.value.pricingPlans.filter((plan) => plan.enabled !== false),
  );

  const isLifecycleBlocked = computed(() =>
    isWorkspaceWriteBlocked(activeWorkspace.value?.lifecycleStatus),
  );

  const isHardBlocked = computed(() => {
    if (!auth.isAuthenticated || !activeWorkspace.value) return false;
    if (impersonation.value || isPlatformOwner.value) return false;
    return isWorkspaceHardBlocked(activeWorkspace.value.lifecycleStatus);
  });

  const isWriteBlocked = computed(() => {
    if (!auth.isAuthenticated || !activeWorkspace.value) return false;
    if (auth.needsEmailVerification) return true;
    if (isReadOnlyImpersonation.value) return true;
    if (!impersonation.value && isLifecycleBlocked.value) return true;
    if (activeRole.value === "viewer") return true;
    return false;
  });

  const writeBlockedReason = computed<string>(() => {
    if (auth.needsEmailVerification) {
      return "Verify your email address first before saving changes.";
    }
    if (isReadOnlyImpersonation.value) {
      return "Backoffice Read-Only Support Mode is active. Enable Write Access in the top banner to make changes.";
    }
    if (activeWorkspace.value?.lifecycleStatus === "pending_payment") {
      return "This business workspace is awaiting payment confirmation before activation.";
    }
    if (activeWorkspace.value?.lifecycleStatus === "suspended") {
      return "This workspace is suspended due to overdue billing. Contact support to restore access.";
    }
    if (activeWorkspace.value?.lifecycleStatus === "archived") {
      return "This workspace has been archived. Contact support if you need access restored.";
    }
    if (activeWorkspace.value?.lifecycleStatus === "read_only") {
      return "This workspace is in Read-Only grace mode due to an overdue invoice or ended trial. Subscribe or settle your balance to restore editing.";
    }
    if (activeWorkspace.value?.lifecycleStatus === "paused") {
      return "This workspace is currently paused. Contact support or resume your subscription to edit records.";
    }
    if (activeRole.value === "viewer") {
      return "Your role is Viewer (read-only). Contact a store admin to edit records.";
    }
    return "";
  });

  const trialDaysRemaining = computed<number | null>(() => {
    if (activeWorkspace.value?.lifecycleStatus !== "trial") return null;
    return getTrialDaysRemaining(activeWorkspace.value.billing.trialEndsAt);
  });

  const isTrialEndingSoon = computed<boolean>(
    () => trialDaysRemaining.value !== null && trialDaysRemaining.value <= 10,
  );

  const activeFeatures = computed<WorkspaceFeatureFlags>(() =>
    resolveWorkspaceFeatures(activeWorkspace.value),
  );

  function isFeatureEnabled(feature: keyof WorkspaceFeatureFlags): boolean {
    if (!activeWorkspace.value || activeWorkspace.value.mode !== "business") return true;
    return activeFeatures.value[feature];
  }

  const canAddMember = computed<boolean>(() => {
    if (!activeWorkspace.value || isPlatformOwner.value) return true;
    const max = activeWorkspace.value.quotas?.maxUsers ?? 5;
    const activeCount = members.value.filter((m) => m.status === "active").length;
    const pendingCount = invites.value.filter((i) => i.status === "pending").length;
    return activeCount + pendingCount < max;
  });

  function canAddProduct(currentProductCount: number): boolean {
    if (!activeWorkspace.value || activeWorkspace.value.mode !== "business" || isPlatformOwner.value) {
      return true;
    }
    const max = activeWorkspace.value.quotas?.maxProducts ?? 1000;
    return currentProductCount < max;
  }

  const overdueInvoices = computed(() =>
    invoices.value.filter((inv) => inv.status === "overdue"),
  );

  const openInvoices = computed(() =>
    invoices.value.filter((inv) => inv.status === "open" || inv.status === "overdue"),
  );

  function can(permission: StorePermission): boolean {
    if (!auth.isAuthenticated || !activeWorkspace.value) return true;
    if (isReadOnlyImpersonation.value && permission !== "read_ledger" && permission !== "view_reports") {
      return false;
    }
    return hasStorePermission(
      activeRole.value,
      permission,
      isPlatformOwner.value && !isReadOnlyImpersonation.value,
    );
  }

  // --- Workspace Bootstrap, Selection & Cloud Persistence ---
  async function initPlatformConfig() {
    platformConfig.value = await loadPlatformConfig();
  }

  function alignAppDataWithWorkspace(appData: AppData, ws: WorkspaceDocument): AppData {
    const existingProfile = appData.profile ?? defaultProfile(ws.mode);
    return {
      ...appData,
      profile: {
        ...existingProfile,
        mode: ws.mode,
        name: existingProfile.name?.trim() || ws.name,
        regionCode: existingProfile.regionCode ?? ws.regionCode,
        baseCurrency: existingProfile.baseCurrency ?? ws.baseCurrency,
        ...(ws.businessType && !existingProfile.businessType
          ? { businessType: ws.businessType }
          : {}),
        ...(ws.businessSize && !existingProfile.businessSize
          ? { businessSize: ws.businessSize }
          : {}),
      },
    };
  }

  // Monotonic counters used to discard stale async loads when auth or workspace switches overlap.
  let bootstrapRequestSeq = 0;
  let selectRequestSeq = 0;

  async function bootstrapForAuthenticatedUser() {
    const requestSeq = ++bootstrapRequestSeq;
    if (!auth.isAuthenticated) {
      bootstrappedUid.value = null;
      switchingWorkspace.value = false;
      userProfile.value = null;
      activeWorkspace.value = null;
      lastLoadedAppData.value = null;
      members.value = [];
      invites.value = [];
      incomingInvites.value = [];
      invoices.value = [];
      auditLogs.value = [];
      currentMonthAiUsage.value = null;
      impersonation.value = null;
      return;
    }
    const targetUid = auth.user.uid;
    loading.value = true;
    error.value = "";
    try {
      await initPlatformConfig();
      const profile = await upsertUserProfile({
        uid: targetUid,
        email: auth.user.email ?? "",
        displayName: auth.user.displayName ?? "",
        emailVerified: auth.user.emailVerified,
        platformRole: auth.user.platformRole,
      });
      if (requestSeq !== bootstrapRequestSeq || !auth.isAuthenticated || auth.user.uid !== targetUid) {
        return;
      }
      userProfile.value = profile;

      const savedId =
        typeof localStorage !== "undefined"
          ? localStorage.getItem(ACTIVE_WORKSPACE_KEY)
          : null;
      const membershipIds = Object.keys(profile.memberships ?? {});
      const candidateIds = [
        ...(savedId && profile.memberships?.[savedId] ? [savedId] : []),
        ...(profile.defaultWorkspaceId ? [profile.defaultWorkspaceId] : []),
        ...membershipIds,
      ].filter((id, index, arr) => Boolean(id) && arr.indexOf(id) === index);

      let opened = false;
      for (const candidateId of candidateIds) {
        if (requestSeq !== bootstrapRequestSeq) return;
        const loaded = await selectWorkspace(candidateId, {
          trackSwitching: false,
          manageLoading: false,
        });
        if (loaded) {
          opened = true;
          break;
        }
      }
      if (!opened && requestSeq === bootstrapRequestSeq) {
        detachWorkspaceListener();
        activeWorkspace.value = null;
        lastLoadedAppData.value = null;
      }
      if (requestSeq !== bootstrapRequestSeq) return;
      if (auth.user.email && auth.user.emailVerified) {
        incomingInvites.value = await findPendingInvitesForEmail(auth.user.email).catch(
          () => [],
        );
      } else {
        incomingInvites.value = [];
      }
    } catch (reason) {
      if (requestSeq === bootstrapRequestSeq) {
        error.value =
          reason instanceof Error ? reason.message : "Failed to load workspace.";
      }
    } finally {
      if (requestSeq === bootstrapRequestSeq) {
        loading.value = false;
        if (auth.isAuthenticated && auth.user.uid === targetUid) {
          bootstrappedUid.value = targetUid;
        }
      }
    }
  }

  async function selectWorkspace(
    workspaceId: string,
    options?: { trackSwitching?: boolean; manageLoading?: boolean },
  ): Promise<AppData | null> {
    const requestSeq = ++selectRequestSeq;
    const isInitialBootstrap =
      !auth.isAuthenticated || bootstrappedUid.value !== auth.user.uid;
    const shouldTrackSwitch = options?.trackSwitching ?? !isInitialBootstrap;
    const shouldManageLoading = options?.manageLoading ?? true;
    if (shouldManageLoading) {
      loading.value = true;
    }
    if (shouldTrackSwitch) {
      switchingWorkspace.value = true;
    }
    error.value = "";
    try {
      const ws = await fetchWorkspaceDoc(workspaceId);
      if (requestSeq !== selectRequestSeq) return null;
      if (!ws) {
        throw new Error("Workspace not found or access denied.");
      }
      const currentMonth = today().slice(0, 7);
      const [wsMembers, wsInvites, wsInvoices, wsAudit, wsAiUsage, appData] =
        await Promise.all([
          fetchWorkspaceMembers(workspaceId).catch(() => []),
          fetchWorkspaceInvites(workspaceId).catch(() => []),
          fetchWorkspaceInvoices(workspaceId).catch(() => []),
          fetchWorkspaceAuditLogs(workspaceId).catch(() => []),
          fetchWorkspaceAiUsage(workspaceId, currentMonth).catch(() => null),
          loadWorkspaceAppData(workspaceId),
        ]);
      if (requestSeq !== selectRequestSeq) return null;
      const alignedAppData = alignAppDataWithWorkspace(appData, ws);
      activeWorkspace.value = ws;
      attachWorkspaceListener(workspaceId);
      if (typeof localStorage !== "undefined" && !impersonation.value) {
        localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId);
      }
      if (
        !impersonation.value &&
        userProfile.value &&
        !userProfile.value.memberships?.[ws.id]
      ) {
        const ownMember = wsMembers.find((m) => m.uid === auth.user.uid);
        const resolvedRole: StoreRole =
          ownMember?.role ??
          (ws.ownerUid === auth.user.uid ? "store_owner" : "viewer");
        userProfile.value = {
          ...userProfile.value,
          memberships: {
            ...userProfile.value.memberships,
            [ws.id]: {
              workspaceId: ws.id,
              workspaceName: ws.name,
              mode: ws.mode,
              role: resolvedRole,
              lifecycleStatus: ws.lifecycleStatus,
            },
          },
        };
      }
      members.value = wsMembers;
      invites.value = wsInvites;
      invoices.value = wsInvoices;
      auditLogs.value = wsAudit;
      currentMonthAiUsage.value = wsAiUsage;
      lastLoadedAppData.value = alignedAppData;
      return alignedAppData;
    } catch (reason) {
      if (requestSeq === selectRequestSeq) {
        error.value =
          reason instanceof Error ? reason.message : "Could not open workspace.";
      }
      return null;
    } finally {
      if (requestSeq === selectRequestSeq) {
        if (shouldManageLoading) {
          loading.value = false;
        }
        if (shouldTrackSwitch) {
          switchingWorkspace.value = false;
        }
      }
    }
  }

  async function createNewWorkspaceFromData(params: {
    initialData: AppData;
    businessSize?: BusinessSize;
    planId?: string;
    billingInterval?: BillingInterval;
    billingEmail?: string;
    trialTermsAccepted?: boolean;
  }): Promise<WorkspaceDocument> {
    if (!auth.isAuthenticated) {
      throw new Error("Sign in first to create a cloud workspace.");
    }
    if (auth.needsEmailVerification) {
      throw new Error("Verify your email address before creating a cloud workspace.");
    }
    const mode = params.initialData.profile?.mode ?? "personal";
    if (mode === "personal" && hasPersonalWorkspace.value) {
      throw new Error(
        "You already have a personal project. Switch to it from the account menu.",
      );
    }
    const explicitPlan = platformConfig.value.pricingPlans.find(
      (p) => p.id === params.planId,
    );
    const sizeFallbackPlan =
      mode === "business"
        ? getPlanForBusinessSize(
            params.businessSize,
            platformConfig.value.pricingPlans,
          )
        : undefined;
    const plan = explicitPlan ?? sizeFallbackPlan;

    let created: WorkspaceDocument | null = null;
    if (mode === "business") {
      // Business workspaces MUST be provisioned server-side (`functions/src/provisioning.ts`)
      // so trial eligibility (`platform/trialRegistry`), pricing, and quotas cannot be bypassed.
      // Never fall back to direct client Firestore creation for business mode (`firestore.rules` blocks it).
      const res = await callCloudFunction<
        Record<string, unknown>,
        { workspace: WorkspaceDocument; alreadyUsedTrial?: boolean }
      >("provisionBusinessWorkspace", {
        name: params.initialData.profile?.name?.trim() || "My NZ Business",
        businessType: params.initialData.profile?.businessType ?? "retail",
        businessSize: params.businessSize ?? params.initialData.profile?.businessSize ?? "small",
        regionCode: params.initialData.profile?.regionCode ?? "NZ",
        baseCurrency: params.initialData.profile?.baseCurrency ?? "NZD",
        planId: plan?.id,
        billingInterval: params.billingInterval ?? "month",
        billingEmail: params.billingEmail,
        trialTermsAccepted: Boolean(params.trialTermsAccepted),
        trialTermsVersion: TRIAL_TERMS_VERSION,
        // Send initial onboarding settings so `functions/src/provisioning.ts` persists
        // `meta/settings` server-side even when the workspace starts in `pending_payment`.
        initialSettings: {
          profile: params.initialData.profile ?? null,
          accountsList: params.initialData.accountsList ?? [],
          customCategories: params.initialData.customCategories ?? [],
        },
        initialProducts: (params.initialData.products ?? []).slice(0, 50),
        initialFrequentPayments: (params.initialData.frequentPayments ?? []).slice(0, 30),
      });
      if (!res?.workspace?.id) {
        throw new Error(
          "Could not provision your business workspace. Please try again or contact support.",
        );
      }
      created = res.workspace;

      // Push any remaining operational records (e.g. demo sales/expenses) when writable immediately.
      if (created.lifecycleStatus !== "pending_payment") {
        await pushWorkspaceAppData(created.id, params.initialData, undefined);
      }
    } else {
      created = await createCloudWorkspace({
        ownerUid: auth.user.uid,
        ownerEmail: auth.user.email ?? "",
        ownerDisplayName: auth.user.displayName ?? "",
        initialData: params.initialData,
        businessSize: params.businessSize ?? params.initialData.profile?.businessSize,
        planId: plan?.id,
        planName: plan?.name,
        billingInterval: params.billingInterval,
        monthlyBaseCents: plan?.monthlyPriceCents,
        annualBaseCents: plan ? getPlanAnnualPriceCents(plan) : undefined,
        maxUsers: plan?.maxUsers,
        maxProducts: plan?.maxProducts,
        includedAiRequests: plan?.includedAiRequests,
        defaultFeatures: plan?.defaultFeatures,
        billingEmail: params.billingEmail,
        trialDays: plan?.trialDays ?? platformConfig.value.defaultTrialDays,
        graceDays: platformConfig.value.defaultGraceDays,
        trialTermsAccepted: params.trialTermsAccepted,
        businessModePolicy: businessModePolicy.value,
        isPlatformOwner: isPlatformOwner.value,
      });
    }

    const membershipEntry: UserMembershipSummary = {
      workspaceId: created.id,
      workspaceName: created.name,
      mode: created.mode,
      role: "store_owner",
      lifecycleStatus: created.lifecycleStatus,
    };
    if (userProfile.value) {
      userProfile.value = {
        ...userProfile.value,
        defaultWorkspaceId: created.id,
        memberships: {
          ...userProfile.value.memberships,
          [created.id]: membershipEntry,
        },
      };
    } else {
      userProfile.value = {
        uid: auth.user.uid,
        email: auth.user.email ?? "",
        displayName: auth.user.displayName ?? "",
        emailVerified: auth.user.emailVerified,
        platformRole: auth.user.platformRole,
        defaultWorkspaceId: created.id,
        memberships: {
          [created.id]: membershipEntry,
        },
        createdAt: created.createdAt,
        lastLoginAt: created.updatedAt,
      };
    }
    const alignedInitialData = alignAppDataWithWorkspace(params.initialData, created);
    activeWorkspace.value = created;
    members.value = [
      {
        uid: auth.user.uid,
        email: auth.user.email ?? "",
        displayName: auth.user.displayName || auth.user.email || "Owner",
        role: "store_owner",
        status: "active",
        joinedAt: created.createdAt,
        updatedAt: created.updatedAt,
      },
    ];
    invites.value = [];
    invoices.value = [];
    auditLogs.value = [];
    currentMonthAiUsage.value = null;
    attachWorkspaceListener(created.id);
    lastLoadedAppData.value = alignedInitialData;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(ACTIVE_WORKSPACE_KEY, created.id);
    }
    return created;
  }

  // Persists incremental `AppData` diffs (or full subcollection replacements on backup restore)
  // via `src/lib/workspace-cloud.ts`; guarded by `isWriteBlocked` to align with `firestore.rules`.
  async function persistAppDataToCloud(
    nextData: AppData,
    options?: { fullReplace?: boolean },
  ): Promise<void> {
    if (!auth.isAuthenticated || !activeWorkspace.value) return;
    if (isWriteBlocked.value) {
      throw new Error(writeBlockedReason.value || "Write access is blocked.");
    }
    await pushWorkspaceAppData(
      activeWorkspace.value.id,
      nextData,
      lastLoadedAppData.value ?? undefined,
      undefined,
      options,
    );
    lastLoadedAppData.value = nextData;
  }

  async function recordAudit(action: string, targetType: string, summary: string, targetId?: string) {
    if (!auth.isAuthenticated || !activeWorkspace.value) return;
    await appendAuditLog({
      workspaceId: activeWorkspace.value.id,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email ?? "unknown",
      ...(impersonation.value
        ? {
            impersonatedByUid: auth.user.uid,
            impersonatedByEmail: auth.user.email ?? "platform_owner",
          }
        : {}),
      action,
      targetType,
      ...(targetId ? { targetId } : {}),
      summary,
    });
  }

  function assertWorkspaceWritable(actionLabel: string): void {
    if (auth.needsEmailVerification) {
      throw new Error(`Verify your email address before ${actionLabel}.`);
    }
    if (isWriteBlocked.value) {
      throw new Error(`Workspace is currently read-only or blocked; cannot ${actionLabel}.`);
    }
  }

  // --- Team Invites, Member Roles & Notification Preferences ---
  // Team Management
  async function inviteMember(email: string, role: StoreRole) {
    if (!activeWorkspace.value) throw new Error("No active workspace.");
    assertWorkspaceWritable("inviting team members");
    if (!canAddMember.value) {
      const limit = activeWorkspace.value.quotas?.maxUsers ?? 5;
      throw new Error(
        `Team seat limit reached (${limit} users on ${activeWorkspace.value.billing.planName}). Upgrade your plan in Settings → Billing to add more staff.`,
      );
    }
    busy.value = true;
    try {
      const invite = await createWorkspaceInvite({
        workspaceId: activeWorkspace.value.id,
        workspaceName: activeWorkspace.value.name,
        email,
        role,
        invitedByUid: auth.user.uid,
        invitedByEmail: auth.user.email ?? "",
      });
      invites.value = [invite, ...invites.value];
      await recordAudit("invite_member", "invite", `Invited ${invite.email} as ${role}`, invite.id);
      // Best-effort email dispatch via Cloud Function
      await callCloudFunction("sendStoreEmail", {
        workspaceId: activeWorkspace.value.id,
        to: [invite.email],
        template: "team_invite",
        subject: `You're invited to ${activeWorkspace.value.name}`,
        data: {
          workspaceName: activeWorkspace.value.name,
          role,
          invitedBy: auth.user.email ?? "Store Admin",
          appUrl: typeof window !== "undefined" ? window.location.origin : "",
        },
      }).catch(() => {});
    } finally {
      busy.value = false;
    }
  }

  async function revokeInvite(inviteId: string) {
    if (!activeWorkspace.value) return;
    assertWorkspaceWritable("revoking invites");
    await revokeWorkspaceInvite(activeWorkspace.value.id, inviteId);
    invites.value = invites.value.map((inv) =>
      inv.id === inviteId ? { ...inv, status: "revoked" } : inv,
    );
    await recordAudit("revoke_invite", "invite", `Revoked invite ${inviteId}`, inviteId);
  }

  async function acceptIncomingInvite(invite: WorkspaceInvite): Promise<AppData | null> {
    if (!auth.isAuthenticated || auth.needsEmailVerification) {
      throw new Error("Verify your email address before joining a store.");
    }
    busy.value = true;
    try {
      await acceptWorkspaceInvite({
        invite,
        uid: auth.user.uid,
        email: auth.user.email ?? "",
        displayName: auth.user.displayName ?? "",
      });
      incomingInvites.value = incomingInvites.value.filter((i) => i.id !== invite.id);
      if (userProfile.value) {
        userProfile.value = {
          ...userProfile.value,
          memberships: {
            ...userProfile.value.memberships,
            [invite.workspaceId]: {
              workspaceId: invite.workspaceId,
              workspaceName: invite.workspaceName,
              mode: "business",
              role: invite.role,
              lifecycleStatus: "active",
            },
          },
        };
      }
      return await selectWorkspace(invite.workspaceId);
    } finally {
      busy.value = false;
    }
  }

  async function changeMemberRole(memberUid: string, role: StoreRole) {
    if (!activeWorkspace.value) return;
    assertWorkspaceWritable("changing member roles");
    await updateWorkspaceMemberRole(activeWorkspace.value.id, memberUid, role);
    members.value = members.value.map((m) =>
      m.uid === memberUid ? { ...m, role, updatedAt: Date.now() } : m,
    );
    await recordAudit("change_role", "member", `Changed member ${memberUid} role to ${role}`, memberUid);
  }

  async function removeMember(memberUid: string) {
    if (!activeWorkspace.value) return;
    assertWorkspaceWritable("removing team members");
    await removeWorkspaceMember(activeWorkspace.value.id, memberUid);
    members.value = members.value.filter((m) => m.uid !== memberUid);
    await recordAudit("remove_member", "member", `Removed member ${memberUid}`, memberUid);
  }

  async function saveNotificationPreferences(
    prefs: WorkspaceNotificationPrefs,
    billingEmail?: string,
  ) {
    if (!activeWorkspace.value) return;
    assertWorkspaceWritable("updating notification settings");
    await updateWorkspaceNotificationPrefs(activeWorkspace.value.id, prefs, billingEmail);
    activeWorkspace.value = {
      ...activeWorkspace.value,
      notificationPrefs: prefs,
      billing: {
        ...activeWorkspace.value.billing,
        ...(billingEmail !== undefined ? { billingEmail: billingEmail.trim() } : {}),
      },
    };
  }

  // =========================================================================
  // Platform Owner Backoffice & Safe Impersonation
  // =========================================================================

  async function loadBackofficeData() {
    if (!isPlatformOwner.value) return;
    loading.value = true;
    error.value = "";
    try {
      const [wsList, logs, tickets, cfg] = await Promise.all([
        fetchAllWorkspaces(),
        fetchPlatformEmailLogs().catch(() => []),
        fetchPlatformSupportTickets().catch(() => []),
        loadPlatformConfig(),
      ]);
      allWorkspaces.value = wsList;
      emailLogs.value = logs;
      supportTickets.value = tickets;
      platformConfig.value = cfg;
    } catch (reason) {
      error.value =
        reason instanceof Error ? reason.message : "Failed to load backoffice data.";
    } finally {
      loading.value = false;
    }
  }

  async function enterImpersonation(
    workspaceId: string,
    writeEnabled = false,
  ): Promise<AppData | null> {
    if (!isPlatformOwner.value) {
      throw new Error("Platform Owner access required.");
    }
    const ws =
      allWorkspaces.value.find((w) => w.id === workspaceId) ??
      (await fetchWorkspaceDoc(workspaceId));
    if (!ws) throw new Error("Store not found.");

    impersonation.value = {
      workspaceId: ws.id,
      workspaceName: ws.name,
      writeEnabled,
      startedAt: Date.now(),
    };
    const loaded = await selectWorkspace(ws.id);
    await recordAudit(
      "backoffice_impersonate_start",
      "workspace",
      `Platform Owner opened store in ${writeEnabled ? "Write" : "Read-Only"} mode`,
      ws.id,
    );
    return loaded;
  }

  function toggleImpersonationWrite() {
    if (!impersonation.value || !isPlatformOwner.value) return;
    impersonation.value = {
      ...impersonation.value,
      writeEnabled: !impersonation.value.writeEnabled,
    };
    void recordAudit(
      "backoffice_impersonate_toggle_write",
      "workspace",
      `Platform Owner switched impersonation to ${impersonation.value.writeEnabled ? "Write Enabled" : "Read-Only"}`,
      impersonation.value.workspaceId,
    );
  }

  async function exitImpersonation() {
    const exitingWorkspaceId = impersonation.value?.workspaceId;
    if (exitingWorkspaceId) {
      void recordAudit(
        "backoffice_impersonate_exit",
        "workspace",
        "Platform Owner exited store session",
        exitingWorkspaceId,
      );
    }
    // Detach the client store listener and clear client-scoped state immediately so
    // the Platform Owner cannot accidentally keep editing the client store after exiting.
    impersonation.value = null;
    detachWorkspaceListener();
    activeWorkspace.value = null;
    lastLoadedAppData.value = null;
    members.value = [];
    invites.value = [];
    invoices.value = [];
    auditLogs.value = [];
    currentMonthAiUsage.value = null;

    // Restore the Platform Owner's own saved/default workspace if one exists.
    const savedId =
      typeof localStorage !== "undefined"
        ? localStorage.getItem(ACTIVE_WORKSPACE_KEY)
        : null;
    const ownMemberships = userProfile.value?.memberships ?? {};
    const restoreId =
      (savedId && ownMemberships[savedId] && savedId !== exitingWorkspaceId ? savedId : null) ||
      (userProfile.value?.defaultWorkspaceId &&
      userProfile.value.defaultWorkspaceId !== exitingWorkspaceId
        ? userProfile.value.defaultWorkspaceId
        : null) ||
      Object.keys(ownMemberships).find((id) => id !== exitingWorkspaceId) ||
      null;
    if (restoreId) {
      await selectWorkspace(restoreId, { trackSwitching: false });
    }
  }

  async function refreshActiveWorkspace(): Promise<WorkspaceDocument | null> {
    if (!activeWorkspace.value) return null;
    loading.value = true;
    try {
      const fresh = await fetchWorkspaceDoc(activeWorkspace.value.id);
      if (fresh) {
        activeWorkspace.value = fresh;
      }
      return fresh;
    } finally {
      loading.value = false;
    }
  }

  // =========================================================================
  // Stripe Subscription Checkout & Customer Portal
  // =========================================================================

  // Stripe checkout & portal callables live in `functions/src/stripe.ts`;
  // webhook fulfillment updates `workspaces/{id}` and triggers `attachWorkspaceListener`.
  async function startStripeCheckout(params?: {
    planId?: string;
    interval?: BillingInterval;
  }): Promise<string> {
    if (!activeWorkspace.value) throw new Error("No active workspace.");
    const origin = typeof window !== "undefined" ? window.location.origin : "https://expenses-tracker-fec08.web.app";
    const result = await callCloudFunction<
      {
        workspaceId: string;
        planId?: string;
        interval: BillingInterval;
        successUrl: string;
        cancelUrl: string;
      },
      { url: string; sessionId: string }
    >("createStripeCheckoutSession", {
      workspaceId: activeWorkspace.value.id,
      planId: params?.planId ?? activeWorkspace.value.billing.planId,
      interval: params?.interval ?? activeWorkspace.value.billing.billingInterval ?? "month",
      successUrl: `${origin}/#/settings/billing?checkout=success`,
      cancelUrl: `${origin}/#/settings/billing?checkout=cancelled`,
    });
    if (!result?.url) {
      throw new Error("Could not create Stripe Checkout session.");
    }
    return result.url;
  }

  async function openStripePortal(): Promise<string> {
    if (!activeWorkspace.value) throw new Error("No active workspace.");
    const origin = typeof window !== "undefined" ? window.location.origin : "https://expenses-tracker-fec08.web.app";
    const result = await callCloudFunction<
      { workspaceId: string; returnUrl: string },
      { url: string }
    >("createStripePortalSession", {
      workspaceId: activeWorkspace.value.id,
      returnUrl: `${origin}/#/settings/billing`,
    });
    if (!result?.url) {
      throw new Error("Could not open Stripe billing portal.");
    }
    return result.url;
  }

  // =========================================================================
  // Platform Owner Workspace Controls, Provisioning & Support
  // =========================================================================

  async function adminUpdateWorkspace(
    workspaceId: string,
    patch: {
      mode?: AppMode;
      businessSize?: BusinessSize;
      ownerUid?: string;
      lifecycleStatus?: WorkspaceLifecycleStatus;
      blockReason?: string | null;
      blockClientMessage?: string | null;
      allowExportWhileBlocked?: boolean;
      featureFlags?: Partial<WorkspaceFeatureFlags>;
      billing?: Partial<WorkspaceBilling>;
      quotas?: Partial<WorkspaceQuotas>;
      managedAi?: Partial<ManagedAiConfig>;
      supportBanner?: WorkspaceBanner | null;
    },
  ) {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    const existing = allWorkspaces.value.find((w) => w.id === workspaceId);
    const ownerUid = patch.ownerUid ?? existing?.ownerUid;
    await updateWorkspaceAdminControl(workspaceId, {
      ...patch,
      ...(ownerUid ? { ownerUid } : {}),
    });
    allWorkspaces.value = allWorkspaces.value.map((ws) => {
      if (ws.id !== workspaceId) return ws;
      return {
        ...ws,
        ...(patch.ownerUid ? { ownerUid: patch.ownerUid } : {}),
        ...(patch.mode ? { mode: patch.mode } : {}),
        ...(patch.businessSize ? { businessSize: patch.businessSize } : {}),
        ...(patch.lifecycleStatus ? { lifecycleStatus: patch.lifecycleStatus } : {}),
        ...(patch.blockReason !== undefined ? { blockReason: patch.blockReason } : {}),
        ...(patch.blockClientMessage !== undefined ? { blockClientMessage: patch.blockClientMessage } : {}),
        ...(patch.allowExportWhileBlocked !== undefined ? { allowExportWhileBlocked: patch.allowExportWhileBlocked } : {}),
        ...(patch.featureFlags ? { featureFlags: { ...(ws.featureFlags ?? {}), ...patch.featureFlags } } : {}),
        ...(patch.supportBanner !== undefined ? { supportBanner: patch.supportBanner } : {}),
        billing: patch.billing ? { ...ws.billing, ...patch.billing } : ws.billing,
        quotas: patch.quotas ? { ...ws.quotas, ...patch.quotas } : ws.quotas,
        managedAi: patch.managedAi ? { ...ws.managedAi, ...patch.managedAi } : ws.managedAi,
        updatedAt: Date.now(),
      };
    });
    if (activeWorkspace.value?.id === workspaceId) {
      const updated = allWorkspaces.value.find((w) => w.id === workspaceId);
      if (updated) activeWorkspace.value = updated;
    }
  }

  async function adminExtendTrial(workspaceId: string, extraDays: number): Promise<number> {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    const ws = allWorkspaces.value.find((w) => w.id === workspaceId) ?? (await fetchWorkspaceDoc(workspaceId));
    if (!ws) throw new Error("Workspace not found.");
    const baseMs = Math.max(Date.now(), ws.billing.trialEndsAt ?? Date.now());
    const nextTrialEndsAt = baseMs + extraDays * 24 * 60 * 60 * 1000;
    const nextInvoiceDate = formatIsoDate(new Date(nextTrialEndsAt));

    await adminUpdateWorkspace(workspaceId, {
      lifecycleStatus: "trial",
      blockReason: null,
      blockClientMessage: null,
      billing: {
        trialEndsAt: nextTrialEndsAt,
        trialExtendedCount: (ws.billing.trialExtendedCount ?? 0) + 1,
        nextInvoiceDate,
        overdueDays: 0,
      },
    });
    try {
      await callCloudFunction("adminManageStripeSubscription", {
        workspaceId,
        action: "extend_trial",
        trialEndTimestamp: nextTrialEndsAt,
      });
    } catch (reason) {
      error.value = `Workspace updated, but Stripe sync failed: ${
        reason instanceof Error ? reason.message : "unknown error"
      }`;
    }
    await appendAuditLog({
      workspaceId,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email ?? "platform_owner",
      action: "admin_extend_trial",
      targetType: "billing",
      summary: `Extended free trial by +${extraDays} days (ends ${nextInvoiceDate})`,
    });
    return nextTrialEndsAt;
  }

  async function adminBlockWorkspace(params: {
    workspaceId: string;
    status: "suspended" | "pending_payment" | "read_only" | "paused";
    blockReason?: string;
    blockClientMessage?: string;
    allowExportWhileBlocked?: boolean;
  }) {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    await adminUpdateWorkspace(params.workspaceId, {
      lifecycleStatus: params.status,
      blockReason: params.blockReason?.trim() || null,
      blockClientMessage: params.blockClientMessage?.trim() || null,
      allowExportWhileBlocked: params.allowExportWhileBlocked ?? true,
    });
    if (params.status === "paused") {
      try {
        await callCloudFunction("adminManageStripeSubscription", {
          workspaceId: params.workspaceId,
          action: "pause",
        });
      } catch (reason) {
        error.value = `Workspace paused locally, but Stripe pause failed: ${
          reason instanceof Error ? reason.message : "unknown error"
        }`;
      }
    }
    await appendAuditLog({
      workspaceId: params.workspaceId,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email ?? "platform_owner",
      action: `admin_set_${params.status}`,
      targetType: "workspace",
      summary: `Set workspace status to ${params.status}${params.blockReason ? ` (${params.blockReason})` : ""}`,
    });
  }

  async function adminEnableWorkspace(
    workspaceId: string,
    targetStatus: "active" | "complimentary" = "active",
  ) {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    await adminUpdateWorkspace(workspaceId, {
      lifecycleStatus: targetStatus,
      blockReason: null,
      blockClientMessage: null,
      billing: {
        overdueDays: 0,
        ...(targetStatus === "complimentary"
          ? { billingProvider: "complimentary", monthlyBaseCents: 0 }
          : {}),
      },
    });
    if (targetStatus === "active") {
      try {
        await callCloudFunction("adminManageStripeSubscription", {
          workspaceId,
          action: "resume",
        });
      } catch (reason) {
        error.value = `Workspace re-enabled locally, but Stripe resume failed: ${
          reason instanceof Error ? reason.message : "unknown error"
        }`;
      }
    }
    await appendAuditLog({
      workspaceId,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email ?? "platform_owner",
      action: "admin_enable_workspace",
      targetType: "workspace",
      summary: `Enabled workspace (${targetStatus})`,
    });
  }

  async function adminGeneratePaymentLink(params: {
    workspaceId: string;
    planId?: string;
    interval?: BillingInterval;
  }): Promise<string> {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    const origin = typeof window !== "undefined" ? window.location.origin : "https://expenses-tracker-fec08.web.app";
    const res = await callCloudFunction<
      {
        workspaceId: string;
        planId?: string;
        interval: BillingInterval;
        returnOrigin: string;
      },
      { url: string }
    >("adminGeneratePaymentLink", {
      workspaceId: params.workspaceId,
      planId: params.planId,
      interval: params.interval ?? "month",
      returnOrigin: origin,
    });
    if (!res?.url) throw new Error("Could not generate Stripe payment link.");
    return res.url;
  }

  async function adminFetchProjectDetails(workspaceId: string): Promise<{
    members: WorkspaceMember[];
    invites: WorkspaceInvite[];
    invoices: StoreInvoice[];
    auditLogs: AuditLogEntry[];
    aiUsage: AiUsageMonth | null;
    adminNote: WorkspaceAdminNote | null;
  }> {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    const currentMonth = today().slice(0, 7);
    const [wsMembers, wsInvites, wsInvoices, wsAudit, wsAiUsage, adminNote] =
      await Promise.all([
        fetchWorkspaceMembers(workspaceId).catch(() => []),
        fetchWorkspaceInvites(workspaceId).catch(() => []),
        fetchWorkspaceInvoices(workspaceId).catch(() => []),
        fetchWorkspaceAuditLogs(workspaceId).catch(() => []),
        fetchWorkspaceAiUsage(workspaceId, currentMonth).catch(() => null),
        fetchWorkspaceAdminNote(workspaceId).catch(() => null),
      ]);
    return {
      members: wsMembers,
      invites: wsInvites,
      invoices: wsInvoices,
      auditLogs: wsAudit,
      aiUsage: wsAiUsage,
      adminNote,
    };
  }

  async function adminSaveWorkspaceNote(note: Omit<WorkspaceAdminNote, "updatedAt" | "updatedByUid">) {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    await saveWorkspaceAdminNote({
      ...note,
      updatedAt: Date.now(),
      updatedByUid: auth.user.uid,
    });
  }

  async function adminSetMemberStatus(
    workspaceId: string,
    memberUid: string,
    status: "active" | "disabled",
  ) {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    await updateWorkspaceMemberStatus(workspaceId, memberUid, status);
  }

  // Provisioning & ownership transfer callables live in `functions/src/provisioning.ts`.
  async function adminCreateClientWorkspace(params: {
    name: string;
    ownerEmail: string;
    businessType: string;
    businessSize: BusinessSize;
    planId: string;
    initialStatus: "trial" | "active" | "pending_payment" | "complimentary";
    trialDays: number;
    sendInviteEmail: boolean;
  }): Promise<WorkspaceDocument> {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    const res = await callCloudFunction<typeof params, { workspace: WorkspaceDocument }>(
      "adminCreateClientWorkspace",
      params,
    );
    if (res?.workspace) {
      allWorkspaces.value = [res.workspace, ...allWorkspaces.value];
      return res.workspace;
    }
    throw new Error("Could not provision client workspace.");
  }

  async function adminTransferOwnership(workspaceId: string, newOwnerEmail: string) {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    const res = await callCloudFunction<
      { workspaceId: string; newOwnerEmail: string },
      { ok: boolean; newOwnerUid: string; newOwnerEmail: string }
    >("adminTransferOwnership", { workspaceId, newOwnerEmail });
    if (res?.ok) {
      allWorkspaces.value = allWorkspaces.value.map((ws) =>
        ws.id === workspaceId
          ? { ...ws, ownerUid: res.newOwnerUid, ownerEmail: res.newOwnerEmail }
          : ws,
      );
    }
    return res;
  }

  async function adminAssignUser(params: {
    workspaceId: string;
    email: string;
    role: StoreRole;
  }) {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    return callCloudFunction("adminAssignUserToStore", params);
  }

  async function adminCreateAndSendInvoice(params: {
    workspace: WorkspaceDocument;
    period: string;
    dueDate: string;
    sendEmail: boolean;
  }): Promise<StoreInvoice> {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    const now = Date.now();
    const baseCents = params.workspace.billing.monthlyBaseCents;
    const aiCents = params.workspace.managedAi.enabled
      ? params.workspace.managedAi.extraMonthlyFeeCents
      : 0;
    const lineItems = [
      {
        description: `${params.workspace.billing.planName} Monthly Subscription (${params.period})`,
        quantity: 1,
        unitPriceCents: baseCents,
        totalCents: baseCents,
      },
      ...(aiCents > 0
        ? [
            {
              description: `Managed AI Add-On (${params.workspace.managedAi.model})`,
              quantity: 1,
              unitPriceCents: aiCents,
              totalCents: aiCents,
            },
          ]
        : []),
    ];
    const totalCents = lineItems.reduce((sum, item) => sum + item.totalCents, 0);
    // NZ GST-inclusive component is 3/23 (15 / 115) of the gross invoice total.
    const gstCents = Math.round((totalCents * 15) / 115);
    const subtotalCents = totalCents - gstCents;
    const invoice: StoreInvoice = {
      id: crypto.randomUUID(),
      workspaceId: params.workspace.id,
      workspaceName: params.workspace.name,
      invoiceNumber: `INV-${params.period.replace("-", "")}-${Math.floor(1000 + Math.random() * 9000)}`,
      period: params.period,
      issuedDate: today(),
      dueDate: params.dueDate,
      currency: params.workspace.billing.currency || "NZD",
      lineItems,
      subtotalCents,
      gstCents,
      totalCents,
      status: "open",
      createdAt: now,
      updatedAt: now,
    };
    await createInvoiceDocument(invoice);
    if (activeWorkspace.value?.id === params.workspace.id) {
      invoices.value = [invoice, ...invoices.value];
    }
    if (params.sendEmail && params.workspace.billing.billingEmail) {
      await callCloudFunction("sendStoreEmail", {
        workspaceId: params.workspace.id,
        to: [params.workspace.billing.billingEmail],
        template: "monthly_invoice",
        subject: `Invoice ${invoice.invoiceNumber} — ${params.workspace.name}`,
        data: { invoice, bank: platformConfig.value },
      }).catch(() => {});
    }
    return invoice;
  }

  async function adminRecordClientPayment(params: {
    workspaceId: string;
    workspaceName: string;
    billingEmail: string;
    invoiceId: string;
    invoiceNumber: string;
    amountCents: number;
    paymentMethod: NonNullable<StoreInvoice["paymentMethod"]>;
    paymentReference?: string;
    notes?: string;
    sendReceipt: boolean;
  }) {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    await markInvoicePaidLocally({
      workspaceId: params.workspaceId,
      invoiceId: params.invoiceId,
      paymentMethod: params.paymentMethod,
      paymentReference: params.paymentReference,
      notes: params.notes,
    });
    allWorkspaces.value = allWorkspaces.value.map((ws) =>
      ws.id === params.workspaceId
        ? {
            ...ws,
            lifecycleStatus: "active",
            billing: {
              ...ws.billing,
              overdueDays: 0,
              lastPaidAt: Date.now(),
            },
          }
        : ws,
    );
    if (activeWorkspace.value?.id === params.workspaceId) {
      invoices.value = invoices.value.map((inv) =>
        inv.id === params.invoiceId
          ? {
              ...inv,
              status: "paid",
              paidAt: Date.now(),
              paymentMethod: params.paymentMethod,
              paymentReference: params.paymentReference,
            }
          : inv,
      );
    }
    if (params.sendReceipt && params.billingEmail) {
      await callCloudFunction("sendStoreEmail", {
        workspaceId: params.workspaceId,
        to: [params.billingEmail],
        template: "payment_receipt",
        subject: `Payment Received — ${params.invoiceNumber}`,
        data: {
          workspaceName: params.workspaceName,
          invoiceNumber: params.invoiceNumber,
          amountCents: params.amountCents,
          paymentMethod: params.paymentMethod,
          paymentReference: params.paymentReference,
        },
      }).catch(() => {});
    }
  }

  async function adminSendStoreAlert(params: {
    workspaceId: string;
    to: string[];
    subject: string;
    message: string;
    template: "store_alert" | "overdue_warning";
  }) {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    await callCloudFunction("sendStoreEmail", {
      workspaceId: params.workspaceId,
      to: params.to,
      template: params.template,
      subject: params.subject,
      data: { message: params.message },
    });
  }

  async function adminExportWorkspaceJson(workspaceId: string): Promise<string> {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    const full = await loadWorkspaceAppData(workspaceId, { fullExport: true });
    return JSON.stringify(full, null, 2);
  }

  async function updateGlobalPlatformConfig(next: PlatformConfig) {
    if (!isPlatformOwner.value) throw new Error("Platform Owner access required.");
    await savePlatformConfig(next);
    platformConfig.value = { ...next, updatedAt: Date.now() };
  }

  // Routes support submissions through `functions/src/billing.ts` (`submitSupportTicket`),
  // falling back to a direct Firestore write if an authenticated user hits a transient function error.
  async function submitSupportRequest(input: {
    subject: string;
    category: SupportTicket["category"];
    message: string;
    contactEmail?: string;
  }) {
    const email = input.contactEmail?.trim() || auth.user.email || "guest@local";
    try {
      await callCloudFunction("submitSupportTicket", {
        workspaceId: activeWorkspace.value?.id,
        workspaceName: activeWorkspace.value?.name,
        userEmail: email,
        subject: input.subject.trim(),
        category: input.category,
        message: input.message.trim(),
      });
    } catch (reason) {
      if (!auth.isAuthenticated) {
        throw reason;
      }
      await createSupportTicketDirect({
        workspaceId: activeWorkspace.value?.id,
        workspaceName: activeWorkspace.value?.name,
        userUid: auth.user.uid,
        userEmail: email,
        subject: input.subject.trim(),
        category: input.category,
        message: input.message.trim(),
      });
    }
  }

  async function setTicketStatus(ticketId: string, status: SupportTicket["status"]) {
    if (!isPlatformOwner.value) return;
    await updateSupportTicketStatus(ticketId, status);
    supportTickets.value = supportTickets.value.map((t) =>
      t.id === ticketId ? { ...t, status, updatedAt: Date.now() } : t,
    );
  }

  // --- Reactive AI Context & Auth Lifecycle Watchers ---
  watch(
    () => [activeWorkspace.value, isManagedAiActive.value] as const,
    ([ws, managed]) => {
      if (ws && managed) {
        setManagedAiRuntimeContext({
          enabled: true,
          workspaceId: ws.id,
          provider: ws.managedAi.provider,
          model: ws.managedAi.model,
        });
      } else {
        setManagedAiRuntimeContext(null);
      }
    },
    { immediate: true },
  );

  watch(
    () => [auth.isAuthenticated, auth.user.uid, auth.user.emailVerified] as const,
    ([authenticated]) => {
      if (authenticated) {
        void bootstrapForAuthenticatedUser();
      } else {
        detachWorkspaceListener();
        bootstrappedUid.value = null;
        switchingWorkspace.value = false;
        loading.value = false;
        error.value = "";
        userProfile.value = null;
        activeWorkspace.value = null;
        lastLoadedAppData.value = null;
        members.value = [];
        invites.value = [];
        incomingInvites.value = [];
        invoices.value = [];
        auditLogs.value = [];
        currentMonthAiUsage.value = null;
        impersonation.value = null;
        allWorkspaces.value = [];
        emailLogs.value = [];
        supportTickets.value = [];
        void initPlatformConfig();
      }
    },
    { immediate: true },
  );

  return {
    platformConfig,
    userProfile,
    memberships,
    personalWorkspace,
    hasPersonalWorkspace,
    hasBusinessWorkspace,
    canCreatePersonalWorkspace,
    canCreateBusinessWorkspace,
    isResolvingWorkspace,
    activeWorkspace,
    activeRole,
    isPlatformOwner,
    isManagedAiActive,
    isReadOnlyImpersonation,
    isLifecycleBlocked,
    isHardBlocked,
    businessModePolicy,
    enabledPricingPlans,
    isWriteBlocked,
    writeBlockedReason,
    trialDaysRemaining,
    isTrialEndingSoon,
    activeFeatures,
    isFeatureEnabled,
    canAddMember,
    canAddProduct,
    impersonation,
    members,
    invites,
    incomingInvites,
    invoices,
    overdueInvoices,
    openInvoices,
    auditLogs,
    currentMonthAiUsage,
    lastLoadedAppData,
    allWorkspaces,
    emailLogs,
    supportTickets,
    loading,
    busy,
    error,
    can,
    initPlatformConfig,
    bootstrapForAuthenticatedUser,
    selectWorkspace,
    refreshActiveWorkspace,
    createNewWorkspaceFromData,
    persistAppDataToCloud,
    recordAudit,
    inviteMember,
    revokeInvite,
    acceptIncomingInvite,
    changeMemberRole,
    removeMember,
    saveNotificationPreferences,
    loadBackofficeData,
    enterImpersonation,
    toggleImpersonationWrite,
    exitImpersonation,
    startStripeCheckout,
    openStripePortal,
    adminUpdateWorkspace,
    adminExtendTrial,
    adminBlockWorkspace,
    adminEnableWorkspace,
    adminGeneratePaymentLink,
    adminFetchProjectDetails,
    adminSaveWorkspaceNote,
    adminSetMemberStatus,
    adminCreateClientWorkspace,
    adminTransferOwnership,
    adminAssignUser,
    adminCreateAndSendInvoice,
    adminRecordClientPayment,
    adminSendStoreAlert,
    adminExportWorkspaceJson,
    updateGlobalPlatformConfig,
    submitSupportRequest,
    setTicketStatus,
  };
});
