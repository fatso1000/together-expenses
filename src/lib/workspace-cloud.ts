/**
 * Multi-tenant Firestore client and Cloud Functions v2 RPC bridge for authenticated
 * Personal and Business workspaces, team invites, billing, and Platform Owner controls.
 *
 * Connected to:
 * - Called by `src/stores/workspace.ts`, `src/stores/expenses.ts`, `src/lib/ai-provider.ts`,
 *   and admin/team/billing views.
 * - Security rules and backend handlers live in `firestore.rules` and `functions/src/`.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseApp, getSharedFirestore } from "@/lib/firebase-client";
import type { AppData, AppMode, BusinessSize } from "@/lib/types";
import { formatIsoDate } from "@/lib/finance";
import { emptyData, parseBackup } from "@/lib/storage";
import {
  DEFAULT_GRACE_DAYS,
  DEFAULT_PLATFORM_CONFIG,
  DEFAULT_TRIAL_DAYS,
  DEFAULT_WORKSPACE_FEATURES,
  TRIAL_TERMS_VERSION,
  resolveInitialBusinessLifecycle,
  type AiUsageMonth,
  type AuditLogEntry,
  type BillingInterval,
  type BusinessModePolicy,
  type EmailLogEntry,
  type ManagedAiConfig,
  type PlatformConfig,
  type StoreInvoice,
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

const SUBCOLLECTION_KINDS = [
  "expenses",
  "products",
  "shops",
  "frequentPayments",
  "savingsRecords",
  "incomes",
  "goals",
  "sales",
  "stockMovements",
  "dailyCloses",
] as const;

type SubcollectionKind = (typeof SUBCOLLECTION_KINDS)[number];

// Must stay below Firestore's 500-op `writeBatch` limit across `pushWorkspaceAppData`.
const BATCH_LIMIT = 350;

function db(override?: Firestore): Firestore {
  return override ?? getSharedFirestore();
}

/**
 * Calls a Firebase Cloud Functions v2 HTTPS callable in `australia-southeast1`
 * (aligned with `functions/src/index.ts` and `setGlobalOptions({ region })`).
 */
export async function callCloudFunction<TReq, TRes>(
  name: string,
  payload: TReq,
): Promise<TRes> {
  const { getFunctions, httpsCallable } = await import("firebase/functions");
  const region =
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_FIREBASE_FUNCTIONS_REGION || "australia-southeast1";
  const functions = getFunctions(getFirebaseApp(), region);
  const fn = httpsCallable<TReq, TRes>(functions, name);
  const result = await fn(payload);
  return result.data;
}

export async function loadPlatformConfig(
  database?: Firestore,
): Promise<PlatformConfig> {
  try {
    const snap = await getDoc(doc(db(database), "platform", "config"));
    if (!snap.exists()) return { ...DEFAULT_PLATFORM_CONFIG };
    return {
      ...DEFAULT_PLATFORM_CONFIG,
      ...(snap.data() as Partial<PlatformConfig>),
    };
  } catch {
    return { ...DEFAULT_PLATFORM_CONFIG };
  }
}

export async function savePlatformConfig(
  config: PlatformConfig,
  database?: Firestore,
): Promise<void> {
  await setDoc(
    doc(db(database), "platform", "config"),
    {
      ...config,
      updatedAt: Date.now(),
    },
    { merge: true },
  );
}

function normalizeUserMemberships(
  raw: Record<string, unknown>,
): Record<string, UserMembershipSummary> {
  const result: Record<string, UserMembershipSummary> = {};
  const nested = raw.memberships;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    for (const [id, entry] of Object.entries(nested as Record<string, unknown>)) {
      if (entry && typeof entry === "object") {
        result[id] = entry as UserMembershipSummary;
      }
    }
  }
  // Recover any legacy entries written as literal top-level "memberships.<id>" fields
  for (const [key, value] of Object.entries(raw)) {
    if (!key.startsWith("memberships.") || !value || typeof value !== "object") {
      continue;
    }
    const workspaceId = key.slice("memberships.".length);
    if (!workspaceId || workspaceId.includes(".")) continue;
    if (!result[workspaceId]) {
      result[workspaceId] = value as UserMembershipSummary;
    }
  }
  return result;
}

export async function upsertUserProfile(
  params: {
    uid: string;
    email: string;
    displayName: string;
    emailVerified: boolean;
    platformRole: "user" | "platform_owner";
  },
  database?: Firestore,
): Promise<UserProfileDocument> {
  const ref = doc(db(database), "users", params.uid);
  const snap = await getDoc(ref);
  const now = Date.now();
  if (snap.exists()) {
    const raw = snap.data() as Record<string, unknown>;
    const existing = raw as unknown as UserProfileDocument;
    const memberships = normalizeUserMemberships(raw);
    const updated: UserProfileDocument = {
      ...existing,
      email: params.email || existing.email,
      displayName: params.displayName || existing.displayName,
      emailVerified: params.emailVerified,
      // Mirror the live verified token claim rather than preserving a stale Firestore admin flag.
      platformRole: params.platformRole,
      memberships,
      lastLoginAt: now,
    };
    const hasLegacyKeys = Object.keys(raw).some((k) => k.startsWith("memberships."));
    await setDoc(
      ref,
      {
        email: updated.email,
        displayName: updated.displayName,
        emailVerified: updated.emailVerified,
        ...(hasLegacyKeys ? { memberships } : {}),
        lastLoginAt: now,
      },
      { merge: true },
    );
    return updated;
  }

  const created: UserProfileDocument = {
    uid: params.uid,
    email: params.email,
    displayName: params.displayName || params.email.split("@")[0] || "User",
    emailVerified: params.emailVerified,
    platformRole: params.platformRole,
    memberships: {},
    createdAt: now,
    lastLoginAt: now,
  };
  await setDoc(ref, created);
  return created;
}

function defaultMaxUsersForPlan(planId?: string): number {
  if (planId === "multi-site") return 30;
  if (planId === "growth-shop") return 15;
  if (planId === "solo") return 2;
  return 5;
}

function defaultMaxProductsForPlan(planId?: string): number {
  if (planId === "multi-site") return 15000;
  if (planId === "growth-shop") return 3500;
  if (planId === "solo") return 250;
  return 1000;
}

export async function createCloudWorkspace(
  params: {
    ownerUid: string;
    ownerEmail: string;
    ownerDisplayName: string;
    initialData: AppData;
    businessSize?: BusinessSize;
    planId?: string;
    planName?: string;
    billingInterval?: BillingInterval;
    monthlyBaseCents?: number;
    annualBaseCents?: number;
    maxUsers?: number;
    maxProducts?: number;
    includedAiRequests?: number;
    defaultFeatures?: Partial<WorkspaceFeatureFlags>;
    billingEmail?: string;
    trialDays?: number;
    graceDays?: number;
    trialTermsAccepted?: boolean;
    businessModePolicy?: BusinessModePolicy;
    isPlatformOwner?: boolean;
  },
  database?: Firestore,
): Promise<WorkspaceDocument> {
  const firestore = db(database);
  const now = Date.now();
  const workspaceId = crypto.randomUUID();
  const mode = params.initialData.profile?.mode ?? "personal";

  if (
    mode === "business" &&
    params.businessModePolicy === "disabled" &&
    !params.isPlatformOwner
  ) {
    throw new Error(
      "Business mode is currently closed for self-signup. Contact support to activate a business plan.",
    );
  }

  const trialDays = params.trialDays ?? DEFAULT_TRIAL_DAYS;
  const trialEndsAt = now + trialDays * 24 * 60 * 60 * 1000;
  const nextInvoiceDate = formatIsoDate(new Date(trialEndsAt));

  let lifecycleStatus: WorkspaceLifecycleStatus = "active";
  if (mode === "business" && !params.isPlatformOwner) {
    lifecycleStatus = resolveInitialBusinessLifecycle(
      params.businessModePolicy,
      trialDays,
    );
  }

  const businessSize =
    params.businessSize ?? params.initialData.profile?.businessSize ?? "small";
  const monthlyBaseCents = params.monthlyBaseCents ?? (mode === "business" ? 3300 : 0);
  const annualBaseCents = params.annualBaseCents ?? monthlyBaseCents * 10;

  const workspace: WorkspaceDocument = {
    id: workspaceId,
    name:
      params.initialData.profile?.name?.trim() ||
      (mode === "business" ? "My Business Store" : "Personal Workspace"),
    mode,
    regionCode: params.initialData.profile?.regionCode ?? "NZ",
    baseCurrency: params.initialData.profile?.baseCurrency ?? "NZD",
    ...(params.initialData.profile?.businessType
      ? { businessType: params.initialData.profile.businessType }
      : {}),
    ...(mode === "business" ? { businessSize } : {}),
    ownerUid: params.ownerUid,
    ownerEmail: params.ownerEmail,
    lifecycleStatus,
    allowExportWhileBlocked: true,
    ...(mode === "business"
      ? {
          featureFlags: {
            ...DEFAULT_WORKSPACE_FEATURES,
            staffPinMode: businessSize !== "solo",
            dailyOwnerDigest: businessSize === "medium" || businessSize === "multi_site",
            ...(params.defaultFeatures ?? {}),
          },
        }
      : {}),
    billing: {
      planId: params.planId ?? (mode === "business" ? "small-shop" : "personal-free"),
      planName: params.planName ?? (mode === "business" ? "Small Shop" : "Personal Free"),
      billingProvider: "manual",
      billingInterval: params.billingInterval ?? "month",
      monthlyBaseCents,
      annualBaseCents,
      aiAddonCents: 0,
      currency: "NZD",
      billingEmail: params.billingEmail?.trim() || params.ownerEmail,
      billingCycleDay: Math.min(28, new Date(now).getDate()),
      ...(mode === "business" && lifecycleStatus === "trial" ? { trialEndsAt } : {}),
      ...(mode === "business" && params.trialTermsAccepted
        ? {
            trialTermsAcceptedAt: now,
            trialTermsVersion: TRIAL_TERMS_VERSION,
          }
        : {}),
      nextInvoiceDate,
      overdueDays: 0,
      graceDays: params.graceDays ?? DEFAULT_GRACE_DAYS,
    },
    managedAi: {
      enabled: false,
      provider: "gemini",
      model: "gemini-2.5-flash",
      monthlyRequestLimit: Math.max(0, params.includedAiRequests ?? 0),
      monthlyTokenLimit: Math.max(0, params.includedAiRequests ?? 0) * 2000,
      extraMonthlyFeeCents: 0,
    },
    quotas: {
      maxUsers: params.maxUsers ?? defaultMaxUsersForPlan(params.planId),
      maxProducts: params.maxProducts ?? defaultMaxProductsForPlan(params.planId),
      maxMonthlyAiRequests: Math.max(0, params.includedAiRequests ?? 0),
    },
    stats: {
      memberCount: 1,
      productCount: params.initialData.products.length,
      expenseCount: params.initialData.expenses.length,
      saleCount: params.initialData.sales?.length ?? 0,
      lastActivityAt: now,
    },
    notificationPrefs: {
      billingEmails: true,
      overdueAlerts: true,
      lowStockDigest: true,
      systemAlerts: true,
      alertEmails: params.ownerEmail ? [params.ownerEmail] : [],
    },
    supportBanner: null,
    createdAt: now,
    updatedAt: now,
  };

  const member: WorkspaceMember = {
    uid: params.ownerUid,
    email: params.ownerEmail,
    displayName: params.ownerDisplayName || params.ownerEmail,
    role: "store_owner",
    status: "active",
    joinedAt: now,
    updatedAt: now,
  };

  const membershipSummary: UserMembershipSummary = {
    workspaceId,
    workspaceName: workspace.name,
    mode: workspace.mode,
    role: "store_owner",
    lifecycleStatus: workspace.lifecycleStatus,
  };

  const batch = writeBatch(firestore);
  batch.set(doc(firestore, "workspaces", workspaceId), workspace);
  batch.set(doc(firestore, "workspaces", workspaceId, "members", params.ownerUid), member);
  batch.set(
    doc(firestore, "users", params.ownerUid),
    {
      defaultWorkspaceId: workspaceId,
      memberships: {
        [workspaceId]: membershipSummary,
      },
      lastLoginAt: now,
    },
    { merge: true },
  );
  await batch.commit();

  await pushWorkspaceAppData(workspaceId, params.initialData, undefined, firestore);
  return workspace;
}

/**
 * Loads a cloud workspace's operational data from its Firestore subcollections.
 * Reads all operational records so account balances, all-time P&L, reports, and
 * diffed deletions (`pushWorkspaceAppData`) never silently truncate past 400 rows.
 */
export async function loadWorkspaceAppData(
  workspaceId: string,
  options?: {
    monthPrefix?: string;
    fullExport?: boolean;
    database?: Firestore;
  },
): Promise<AppData> {
  const firestore = db(options?.database);
  const settingsSnap = await getDoc(
    doc(firestore, "workspaces", workspaceId, "meta", "settings"),
  );
  const settingsData = settingsSnap.exists()
    ? (settingsSnap.data() as Record<string, unknown>)
    : null;
  const detectedMode =
    (settingsData?.profile as { mode?: string } | undefined)?.mode === "business"
      ? "business"
      : "personal";
  // Seed `emptyData` with the workspace's true mode so Business stores without an explicit
  // `accountsList` in `meta/settings` receive Business defaults rather than Personal `global`/`nz`.
  const next = emptyData(detectedMode);
  if (settingsData) {
    Object.assign(next, settingsData);
    if (
      detectedMode === "business" &&
      (!Array.isArray(settingsData.accountsList) || settingsData.accountsList.length === 0)
    ) {
      next.accountsList = emptyData("business").accountsList;
    }
  }

  const readSub = async <T>(kind: SubcollectionKind, orderedByDate = false): Promise<T[]> => {
    const colRef = collection(firestore, "workspaces", workspaceId, kind);
    const q = orderedByDate ? query(colRef, orderBy("date", "desc")) : colRef;
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as T);
  };

  const [
    products,
    shops,
    frequentPayments,
    savingsRecords,
    incomes,
    goals,
    expenses,
    sales,
    stockMovements,
    dailyCloses,
  ] = await Promise.all([
    readSub("products"),
    readSub("shops"),
    readSub("frequentPayments"),
    readSub("savingsRecords"),
    readSub("incomes"),
    readSub("goals"),
    readSub("expenses", true),
    readSub("sales", true),
    readSub("stockMovements", true),
    readSub("dailyCloses", true),
  ]);

  next.products = products as AppData["products"];
  next.shops = shops as AppData["shops"];
  next.frequentPayments = frequentPayments as AppData["frequentPayments"];
  next.savingsRecords = savingsRecords as AppData["savingsRecords"];
  next.incomes = incomes as AppData["incomes"];
  next.goals = goals as AppData["goals"];
  next.expenses = expenses as AppData["expenses"];
  next.sales = sales as AppData["sales"];
  next.stockMovements = stockMovements as AppData["stockMovements"];
  next.dailyCloses = dailyCloses as AppData["dailyCloses"];

  return parseBackup(JSON.stringify(next));
}

/**
 * Persists changed subcollection documents in chunked write batches (<=350 ops).
 * When `options.fullReplace` is true (used by backup restore / full wipe), inspects
 * existing Firestore doc IDs directly so no stale remote documents remain behind.
 */
export async function pushWorkspaceAppData(
  workspaceId: string,
  nextData: AppData,
  previousData?: AppData,
  database?: Firestore,
  options?: { fullReplace?: boolean },
): Promise<void> {
  const firestore = db(database);
  const ops: Array<{
    type: "set" | "delete";
    ref: ReturnType<typeof doc>;
    data?: Record<string, unknown>;
  }> = [];

  const settingsPayload = {
    profile: nextData.profile ?? null,
    accountsList: nextData.accountsList ?? [],
    allocationPlan: nextData.allocationPlan ?? null,
    weeklyLimit: nextData.weeklyLimit,
    limits: nextData.limits,
    categoryLimits: nextData.categoryLimits ?? [],
    accounts: nextData.accounts ?? { globalInitialNZD: 0, nzInitialNZD: 0 },
    salary: nextData.salary ?? { weeklyAverageNZD: 0, payDayOfWeek: 1 },
    customCategories: nextData.customCategories ?? [],
    updatedAt: Date.now(),
  };

  for (const kind of SUBCOLLECTION_KINDS) {
    const nextList = ((nextData[kind] ?? []) as Array<{ id: string }>);
    const prevList = ((previousData?.[kind] ?? []) as Array<{ id: string }>);
    const prevMap = new Map(prevList.map((item) => [item.id, JSON.stringify(item)]));
    const nextIds = new Set<string>();

    for (const item of nextList) {
      nextIds.add(item.id);
      const serialized = JSON.stringify(item);
      if (options?.fullReplace || prevMap.get(item.id) !== serialized) {
        ops.push({
          type: "set",
          ref: doc(firestore, "workspaces", workspaceId, kind, item.id),
          data: item as unknown as Record<string, unknown>,
        });
      }
    }

    if (options?.fullReplace) {
      const remoteSnap = await getDocs(collection(firestore, "workspaces", workspaceId, kind));
      for (const remoteDoc of remoteSnap.docs) {
        if (!nextIds.has(remoteDoc.id)) {
          ops.push({
            type: "delete",
            ref: remoteDoc.ref,
          });
        }
      }
    } else if (previousData) {
      for (const prevItem of prevList) {
        if (!nextIds.has(prevItem.id)) {
          ops.push({
            type: "delete",
            ref: doc(firestore, "workspaces", workspaceId, kind, prevItem.id),
          });
        }
      }
    }
  }

  // Write `meta/settings` last so multi-batch restores commit settings only after record chunks succeed.
  ops.push({
    type: "set",
    ref: doc(firestore, "workspaces", workspaceId, "meta", "settings"),
    data: settingsPayload,
  });

  for (let offset = 0; offset < ops.length; offset += BATCH_LIMIT) {
    const chunk = ops.slice(offset, offset + BATCH_LIMIT);
    const batch = writeBatch(firestore);
    for (const op of chunk) {
      if (op.type === "set" && op.data) {
        batch.set(op.ref, op.data);
      } else {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }

  await updateDoc(doc(firestore, "workspaces", workspaceId), {
    name: nextData.profile?.name?.trim() || "Workspace",
    "stats.productCount": nextData.products.length,
    "stats.expenseCount": nextData.expenses.length,
    "stats.saleCount": nextData.sales?.length ?? 0,
    "stats.lastActivityAt": Date.now(),
    updatedAt: Date.now(),
  }).catch(() => {
    // Non-fatal stats update if permissions are restricted
  });
}

export async function fetchWorkspaceDoc(
  workspaceId: string,
  database?: Firestore,
): Promise<WorkspaceDocument | null> {
  const snap = await getDoc(doc(db(database), "workspaces", workspaceId));
  return snap.exists() ? (snap.data() as WorkspaceDocument) : null;
}

/**
 * Real-time listener on a workspace document so admin blocks, activations,
 * trial extensions, banners, and Stripe webhook activations take effect
 * immediately on every open shop device without reloading.
 */
export function subscribeWorkspaceDoc(
  workspaceId: string,
  onChange: (workspace: WorkspaceDocument | null) => void,
  database?: Firestore,
): Unsubscribe {
  return onSnapshot(
    doc(db(database), "workspaces", workspaceId),
    (snap) => {
      onChange(snap.exists() ? (snap.data() as WorkspaceDocument) : null);
    },
    () => {
      // Keep last known snapshot intact on transient offline errors
    },
  );
}

export async function fetchWorkspaceMembers(
  workspaceId: string,
  database?: Firestore,
): Promise<WorkspaceMember[]> {
  const snap = await getDocs(
    collection(db(database), "workspaces", workspaceId, "members"),
  );
  return snap.docs.map((d) => d.data() as WorkspaceMember);
}

export async function fetchWorkspaceInvites(
  workspaceId: string,
  database?: Firestore,
): Promise<WorkspaceInvite[]> {
  const snap = await getDocs(
    query(
      collection(db(database), "workspaces", workspaceId, "invites"),
      orderBy("createdAt", "desc"),
      limit(50),
    ),
  );
  return snap.docs.map((d) => d.data() as WorkspaceInvite);
}

export async function createWorkspaceInvite(
  invite: Omit<WorkspaceInvite, "id" | "status" | "createdAt" | "expiresAt">,
  database?: Firestore,
): Promise<WorkspaceInvite> {
  const now = Date.now();
  const record: WorkspaceInvite = {
    ...invite,
    id: crypto.randomUUID(),
    email: invite.email.trim().toLowerCase(),
    status: "pending",
    createdAt: now,
    expiresAt: now + 7 * 24 * 60 * 60 * 1000,
  };
  await setDoc(
    doc(db(database), "workspaces", invite.workspaceId, "invites", record.id),
    record,
  );
  return record;
}

export async function revokeWorkspaceInvite(
  workspaceId: string,
  inviteId: string,
  database?: Firestore,
): Promise<void> {
  await updateDoc(
    doc(db(database), "workspaces", workspaceId, "invites", inviteId),
    { status: "revoked" },
  );
}

export async function updateWorkspaceMemberRole(
  workspaceId: string,
  memberUid: string,
  role: StoreRole,
  database?: Firestore,
): Promise<void> {
  await updateDoc(
    doc(db(database), "workspaces", workspaceId, "members", memberUid),
    { role, updatedAt: Date.now() },
  );
}

export async function updateWorkspaceMemberStatus(
  workspaceId: string,
  memberUid: string,
  status: "active" | "disabled",
  database?: Firestore,
): Promise<void> {
  await updateDoc(
    doc(db(database), "workspaces", workspaceId, "members", memberUid),
    { status, updatedAt: Date.now() },
  );
}

export async function removeWorkspaceMember(
  workspaceId: string,
  memberUid: string,
  database?: Firestore,
): Promise<void> {
  await deleteDoc(
    doc(db(database), "workspaces", workspaceId, "members", memberUid),
  );
}

export async function fetchWorkspaceInvoices(
  workspaceId: string,
  database?: Firestore,
): Promise<StoreInvoice[]> {
  const snap = await getDocs(
    query(
      collection(db(database), "workspaces", workspaceId, "invoices"),
      orderBy("issuedDate", "desc"),
      limit(48),
    ),
  );
  return snap.docs.map((d) => d.data() as StoreInvoice);
}

export async function fetchWorkspaceAuditLogs(
  workspaceId: string,
  database?: Firestore,
): Promise<AuditLogEntry[]> {
  const snap = await getDocs(
    query(
      collection(db(database), "workspaces", workspaceId, "auditLogs"),
      orderBy("createdAt", "desc"),
      limit(100),
    ),
  );
  return snap.docs.map((d) => d.data() as AuditLogEntry);
}

export async function appendAuditLog(
  entry: Omit<AuditLogEntry, "id" | "createdAt">,
  database?: Firestore,
): Promise<void> {
  const id = crypto.randomUUID();
  const payload: AuditLogEntry = {
    ...entry,
    id,
    createdAt: Date.now(),
  };
  await setDoc(
    doc(db(database), "workspaces", entry.workspaceId, "auditLogs", id),
    payload,
  ).catch(() => {
    // Audit logging should never crash UI interactions
  });
}

export async function fetchWorkspaceAiUsage(
  workspaceId: string,
  month: string,
  database?: Firestore,
): Promise<AiUsageMonth | null> {
  const snap = await getDoc(
    doc(db(database), "workspaces", workspaceId, "aiUsage", month),
  );
  return snap.exists() ? (snap.data() as AiUsageMonth) : null;
}

export async function updateWorkspaceNotificationPrefs(
  workspaceId: string,
  prefs: WorkspaceNotificationPrefs,
  billingEmail?: string,
  database?: Firestore,
): Promise<void> {
  await updateDoc(doc(db(database), "workspaces", workspaceId), {
    notificationPrefs: prefs,
    ...(billingEmail !== undefined ? { "billing.billingEmail": billingEmail.trim() } : {}),
    updatedAt: Date.now(),
  });
}

// =========================================================================
// Platform Owner Backoffice Queries & Controls
// =========================================================================

export async function fetchAllWorkspaces(
  database?: Firestore,
): Promise<WorkspaceDocument[]> {
  const snap = await getDocs(
    query(collection(db(database), "workspaces"), orderBy("updatedAt", "desc"), limit(200)),
  );
  return snap.docs.map((d) => d.data() as WorkspaceDocument);
}

export async function updateWorkspaceAdminControl(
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
  database?: Firestore,
): Promise<void> {
  const firestore = db(database);
  const now = Date.now();
  const updates: Record<string, unknown> = { updatedAt: now };
  if (patch.mode !== undefined) {
    updates.mode = patch.mode;
  }
  if (patch.businessSize !== undefined) {
    updates.businessSize = patch.businessSize;
  }
  if (patch.lifecycleStatus !== undefined) {
    updates.lifecycleStatus = patch.lifecycleStatus;
  }
  if (patch.blockReason !== undefined) {
    updates.blockReason = patch.blockReason;
  }
  if (patch.blockClientMessage !== undefined) {
    updates.blockClientMessage = patch.blockClientMessage;
  }
  if (patch.allowExportWhileBlocked !== undefined) {
    updates.allowExportWhileBlocked = patch.allowExportWhileBlocked;
  }
  if (patch.supportBanner !== undefined) {
    updates.supportBanner = patch.supportBanner;
  }
  if (patch.featureFlags) {
    for (const [key, value] of Object.entries(patch.featureFlags)) {
      if (value !== undefined) {
        updates[`featureFlags.${key}`] = value;
      }
    }
  }
  if (patch.billing) {
    for (const [key, value] of Object.entries(patch.billing)) {
      if (value !== undefined) {
        updates[`billing.${key}`] = value;
      }
    }
  }
  if (patch.quotas) {
    for (const [key, value] of Object.entries(patch.quotas)) {
      if (value !== undefined) {
        updates[`quotas.${key}`] = value;
      }
    }
  }
  if (patch.managedAi) {
    for (const [key, value] of Object.entries(patch.managedAi)) {
      if (value !== undefined) {
        updates[`managedAi.${key}`] = value;
      }
    }
  }
  await updateDoc(doc(firestore, "workspaces", workspaceId), updates);

  if (patch.mode !== undefined || patch.businessSize !== undefined) {
    const metaUpdates: Record<string, unknown> = { updatedAt: now };
    if (patch.mode !== undefined) metaUpdates["profile.mode"] = patch.mode;
    if (patch.businessSize !== undefined) metaUpdates["profile.businessSize"] = patch.businessSize;
    await updateDoc(doc(firestore, "workspaces", workspaceId, "meta", "settings"), metaUpdates).catch(() => {});
  }

  if (patch.ownerUid && (patch.mode !== undefined || patch.lifecycleStatus !== undefined)) {
    const memberUpdates: Record<string, unknown> = {};
    if (patch.mode !== undefined) {
      memberUpdates[`memberships.${workspaceId}.mode`] = patch.mode;
    }
    if (patch.lifecycleStatus !== undefined) {
      memberUpdates[`memberships.${workspaceId}.lifecycleStatus`] = patch.lifecycleStatus;
    }
    await updateDoc(doc(firestore, "users", patch.ownerUid), memberUpdates).catch(() => {});
  }
}

export async function fetchWorkspaceAdminNote(
  workspaceId: string,
  database?: Firestore,
): Promise<WorkspaceAdminNote | null> {
  const snap = await getDoc(
    doc(db(database), "platform", "workspaceNotes", "entries", workspaceId),
  );
  return snap.exists() ? (snap.data() as WorkspaceAdminNote) : null;
}

export async function saveWorkspaceAdminNote(
  note: WorkspaceAdminNote,
  database?: Firestore,
): Promise<void> {
  await setDoc(
    doc(db(database), "platform", "workspaceNotes", "entries", note.workspaceId),
    {
      ...note,
      updatedAt: Date.now(),
    },
    { merge: true },
  );
}

export async function fetchPlatformEmailLogs(
  database?: Firestore,
): Promise<EmailLogEntry[]> {
  const snap = await getDocs(
    query(
      collection(db(database), "platform", "emailLogs", "entries"),
      orderBy("createdAt", "desc"),
      limit(100),
    ),
  );
  return snap.docs.map((d) => d.data() as EmailLogEntry);
}

export async function fetchPlatformSupportTickets(
  database?: Firestore,
): Promise<SupportTicket[]> {
  const snap = await getDocs(
    query(
      collection(db(database), "platform", "supportTickets", "entries"),
      orderBy("createdAt", "desc"),
      limit(100),
    ),
  );
  return snap.docs.map((d) => d.data() as SupportTicket);
}

export async function updateSupportTicketStatus(
  ticketId: string,
  status: SupportTicket["status"],
  database?: Firestore,
): Promise<void> {
  await updateDoc(
    doc(db(database), "platform", "supportTickets", "entries", ticketId),
    { status, updatedAt: Date.now() },
  );
}

export async function createInvoiceDocument(
  invoice: StoreInvoice,
  database?: Firestore,
): Promise<void> {
  await setDoc(
    doc(db(database), "workspaces", invoice.workspaceId, "invoices", invoice.id),
    invoice,
  );
}

export async function markInvoicePaidLocally(
  params: {
    workspaceId: string;
    invoiceId: string;
    paymentMethod: NonNullable<StoreInvoice["paymentMethod"]>;
    paymentReference?: string;
    notes?: string;
  },
  database?: Firestore,
): Promise<void> {
  const firestore = db(database);
  const now = Date.now();
  const batch = writeBatch(firestore);
  batch.update(
    doc(firestore, "workspaces", params.workspaceId, "invoices", params.invoiceId),
    {
      status: "paid",
      paidAt: now,
      paymentMethod: params.paymentMethod,
      ...(params.paymentReference ? { paymentReference: params.paymentReference } : {}),
      ...(params.notes ? { notes: params.notes } : {}),
      updatedAt: now,
    },
  );
  batch.update(doc(firestore, "workspaces", params.workspaceId), {
    lifecycleStatus: "active",
    blockReason: null,
    blockClientMessage: null,
    "billing.overdueDays": 0,
    "billing.lastPaidAt": now,
    updatedAt: now,
  });
  await batch.commit();
}

export async function createSupportTicketDirect(
  ticket: Omit<SupportTicket, "id" | "status" | "createdAt" | "updatedAt">,
  database?: Firestore,
): Promise<SupportTicket> {
  const now = Date.now();
  // Strip undefined optional fields (`workspaceId`, `workspaceName`) because Firestore rejects `undefined`.
  const record: SupportTicket = {
    ...(ticket.workspaceId !== undefined ? { workspaceId: ticket.workspaceId } : {}),
    ...(ticket.workspaceName !== undefined ? { workspaceName: ticket.workspaceName } : {}),
    userUid: ticket.userUid,
    userEmail: ticket.userEmail,
    subject: ticket.subject,
    category: ticket.category,
    message: ticket.message,
    id: crypto.randomUUID(),
    status: "open",
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(
    doc(db(database), "platform", "supportTickets", "entries", record.id),
    record,
  );
  return record;
}

export async function findPendingInvitesForEmail(
  email: string,
  database?: Firestore,
): Promise<WorkspaceInvite[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];
  const { collectionGroup } = await import("firebase/firestore");
  const snap = await getDocs(
    query(
      collectionGroup(db(database), "invites"),
      where("email", "==", normalized),
      where("status", "==", "pending"),
      limit(20),
    ),
  );
  return snap.docs.map((d) => d.data() as WorkspaceInvite);
}

export async function acceptWorkspaceInvite(
  params: {
    invite: WorkspaceInvite;
    uid: string;
    email: string;
    displayName: string;
  },
  database?: Firestore,
): Promise<void> {
  const firestore = db(database);
  const now = Date.now();
  const batch = writeBatch(firestore);

  batch.set(
    doc(firestore, "workspaces", params.invite.workspaceId, "members", params.uid),
    {
      uid: params.uid,
      email: params.email.trim().toLowerCase(),
      displayName: params.displayName || params.email.split("@")[0],
      role: params.invite.role,
      status: "active",
      inviteId: params.invite.id,
      invitedBy: params.invite.invitedByUid,
      joinedAt: now,
      updatedAt: now,
    },
  );
  batch.update(
    doc(firestore, "workspaces", params.invite.workspaceId, "invites", params.invite.id),
    { status: "accepted" },
  );
  batch.set(
    doc(firestore, "users", params.uid),
    {
      memberships: {
        [params.invite.workspaceId]: {
          workspaceId: params.invite.workspaceId,
          workspaceName: params.invite.workspaceName,
          mode: "business",
          role: params.invite.role,
          lifecycleStatus: "active",
        },
      },
      lastLoginAt: now,
    },
    { merge: true },
  );
  await batch.commit();
}
