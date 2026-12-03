/**
 * Server-authoritative Business workspace provisioning, white-glove admin store
 * creation, and store ownership transfer.
 * Triggered by client callables in `src/stores/workspace.ts` (onboarding and
 * admin drawers). Reads/writes `platform/config`, `platform/trialRegistry`,
 * `workspaces`, `users`, Firebase Auth, and sends invites via Resend (`email.ts`).
 */
import { createHash } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { dispatchResendEmail, RESEND_API_KEY } from "./email.js";

const DEFAULT_TRIAL_DAYS = 30;
const DEFAULT_GRACE_DAYS = 7;

/**
 * Formats a timestamp as `YYYY-MM-DD` in New Zealand local time (`Pacific/Auckland`)
 * so billing schedules never drift a day early due to UTC midnight offsets.
 */
function formatNzDate(ts: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Pacific/Auckland",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ts));
}

interface PlanDefinition {
  id: string;
  name: string;
  businessSize?: string;
  monthlyPriceCents: number;
  annualPriceCents?: number;
  maxUsers: number;
  maxProducts: number;
  includedAiRequests?: number;
  trialDays: number;
  defaultFeatures?: Record<string, boolean>;
}

const FALLBACK_PLANS: readonly PlanDefinition[] = [
  {
    id: "solo",
    name: "Solo",
    businessSize: "solo",
    monthlyPriceCents: 1900,
    annualPriceCents: 19000,
    maxUsers: 2,
    maxProducts: 250,
    includedAiRequests: 0,
    trialDays: 30,
    defaultFeatures: {
      quickPos: true,
      customerInvoicing: true,
      inventoryTracking: true,
      staffPinMode: false,
      receiptOcr: true,
      dailyOwnerDigest: false,
    },
  },
  {
    id: "small-shop",
    name: "Small Shop",
    businessSize: "small",
    monthlyPriceCents: 3300,
    annualPriceCents: 33000,
    maxUsers: 5,
    maxProducts: 1000,
    includedAiRequests: 300,
    trialDays: 30,
    defaultFeatures: {
      quickPos: true,
      customerInvoicing: true,
      inventoryTracking: true,
      staffPinMode: true,
      receiptOcr: true,
      dailyOwnerDigest: false,
    },
  },
  {
    id: "growth-shop",
    name: "Growth Shop",
    businessSize: "medium",
    monthlyPriceCents: 5900,
    annualPriceCents: 59000,
    maxUsers: 15,
    maxProducts: 3500,
    includedAiRequests: 1000,
    trialDays: 30,
    defaultFeatures: {
      quickPos: true,
      customerInvoicing: true,
      inventoryTracking: true,
      staffPinMode: true,
      receiptOcr: true,
      dailyOwnerDigest: true,
    },
  },
  {
    id: "multi-site",
    name: "Multi-Site Pro",
    businessSize: "multi_site",
    monthlyPriceCents: 9900,
    annualPriceCents: 99000,
    maxUsers: 30,
    maxProducts: 15000,
    includedAiRequests: 2500,
    trialDays: 30,
    defaultFeatures: {
      quickPos: true,
      customerInvoicing: true,
      inventoryTracking: true,
      staffPinMode: true,
      receiptOcr: true,
      dailyOwnerDigest: true,
    },
  },
];

function assertPlatformOwner(auth?: { token: Record<string, unknown> }): void {
  if (
    !auth ||
    (auth.token.platformOwner !== true && auth.token.platformRole !== "platform_owner")
  ) {
    throw new HttpsError("permission-denied", "Platform Owner authorization required.");
  }
}

function normalizeEmailForTrialCheck(email: string): string {
  const lower = email.trim().toLowerCase();
  const [local, domain] = lower.split("@");
  if (!local || !domain) return lower;
  const baseLocal = local.split("+")[0];
  return `${baseLocal}@${domain}`;
}

function resolvePlan(
  plans: readonly PlanDefinition[],
  planId?: string,
  businessSize?: string,
): PlanDefinition {
  const pool = plans.length ? plans : FALLBACK_PLANS;
  if (planId) {
    const match = pool.find((p) => p.id === planId);
    if (match) return match;
  }
  if (businessSize) {
    const bySize = pool.find((p) => p.businessSize === businessSize);
    if (bySize) return bySize;
  }
  return pool.find((p) => p.id === "small-shop") ?? pool[0];
}

/**
 * Trigger: Client callable (`src/stores/workspace.ts` -> onboarding wizard).
 * Auth: Signed-in user with verified email (or Platform Owner) and accepted 30-day trial terms.
 * Collections: Reads `platform/config`, `users/{uid}`, `platform/trialRegistry/entries`; writes `workspaces/{id}`, `members/{uid}`, `meta/settings`, `users/{uid}`, `platform/trialRegistry/entries`, starter `products`/`frequentPayments`.
 */
export const provisionBusinessWorkspace = onCall(
  { region: "australia-southeast1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in required.");
    }
    const isOwner =
      request.auth.token.platformOwner === true ||
      request.auth.token.platformRole === "platform_owner";
    if (!isOwner && request.auth.token.email_verified !== true) {
      throw new HttpsError(
        "failed-precondition",
        "Verify your email address before creating a business workspace.",
      );
    }

    const input = request.data as {
      name: string;
      businessType?: string;
      businessSize?: string;
      regionCode?: string;
      baseCurrency?: string;
      planId?: string;
      billingInterval?: "month" | "year";
      billingEmail?: string;
      trialTermsAccepted?: boolean;
      trialTermsVersion?: string;
      initialSettings?: {
        profile?: Record<string, unknown> | null;
        accountsList?: Array<Record<string, unknown>>;
        customCategories?: Array<Record<string, unknown>>;
      };
      initialProducts?: Array<Record<string, unknown>>;
      initialFrequentPayments?: Array<Record<string, unknown>>;
    };

    if (!isOwner && !input.trialTermsAccepted) {
      throw new HttpsError(
        "failed-precondition",
        "You must acknowledge the 30-day free trial terms before continuing.",
      );
    }

    const db = getFirestore();
    const cfgSnap = await db.collection("platform").doc("config").get();
    const cfg = cfgSnap.data() ?? {};
    const policy = String(cfg.businessModePolicy || "open");
    if (policy === "disabled" && !isOwner) {
      throw new HttpsError(
        "permission-denied",
        "Business signups are currently invite-only. Contact support to request access.",
      );
    }

    const plans = (Array.isArray(cfg.pricingPlans) ? cfg.pricingPlans : FALLBACK_PLANS) as PlanDefinition[];
    const plan = resolvePlan(plans, input.planId, input.businessSize);
    const ownerEmail = String(request.auth.token.email || input.billingEmail || "").trim().toLowerCase();
    const emailHash = createHash("sha256")
      .update(normalizeEmailForTrialCheck(ownerEmail || request.auth.uid))
      .digest("hex");

    const now = Date.now();
    const trialDays = Math.max(0, Number(plan.trialDays ?? cfg.defaultTrialDays ?? DEFAULT_TRIAL_DAYS));
    const graceDays = Math.max(0, Number(cfg.defaultGraceDays ?? DEFAULT_GRACE_DAYS));
    const workspaceId = crypto.randomUUID();
    const workspaceName = (input.name || "").trim() || "My NZ Business";
    const interval = input.billingInterval === "year" ? "year" : "month";
    const annualBaseCents = plan.annualPriceCents ?? plan.monthlyPriceCents * 10;
    const aiRequests = Math.max(0, Number(plan.includedAiRequests ?? 0));

    const userRef = db.collection("users").doc(request.auth.uid);
    const trialRegRef = db.collection("platform").doc("trialRegistry").collection("entries").doc(emailHash);
    const wsRef = db.collection("workspaces").doc(workspaceId);

    const starterProducts = Array.isArray(input.initialProducts)
      ? input.initialProducts.slice(0, Math.min(50, plan.maxProducts))
      : [];
    const starterFrequent = Array.isArray(input.initialFrequentPayments)
      ? input.initialFrequentPayments.slice(0, 30)
      : [];

    // Run trial eligibility check + workspace creation atomically inside a transaction
    // so concurrent requests from the same account/email cannot claim two free trials.
    const { workspace, alreadyUsedTrial } = await db.runTransaction(async (tx) => {
      const [userSnap, trialRegSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(trialRegRef),
      ]);

      const usedTrial =
        !isOwner &&
        (Boolean(userSnap.data()?.hasUsedBusinessTrial) || trialRegSnap.exists);

      let lifecycleStatus: string;
      if (isOwner) {
        lifecycleStatus = "active";
      } else if (policy === "require_payment" || usedTrial) {
        lifecycleStatus = "pending_payment";
      } else {
        lifecycleStatus = trialDays > 0 ? "trial" : "active";
      }

      const trialEndsAt =
        lifecycleStatus === "trial" ? now + trialDays * 24 * 60 * 60 * 1000 : undefined;
      const nextInvoiceDate = formatNzDate(trialEndsAt ?? now + 30 * 24 * 60 * 60 * 1000);

      const wsDoc = {
        id: workspaceId,
        name: workspaceName,
        mode: "business",
        regionCode: input.regionCode || "NZ",
        baseCurrency: input.baseCurrency || "NZD",
        businessType: input.businessType || "retail",
        businessSize: input.businessSize || plan.businessSize || "small",
        ownerUid: request.auth!.uid,
        ownerEmail,
        lifecycleStatus,
        allowExportWhileBlocked: true,
        featureFlags: {
          quickPos: true,
          customerInvoicing: true,
          inventoryTracking: true,
          staffPinMode: plan.businessSize !== "solo",
          receiptOcr: true,
          dailyOwnerDigest: plan.businessSize === "medium" || plan.businessSize === "multi_site",
          ...(plan.defaultFeatures ?? {}),
        },
        billing: {
          planId: plan.id,
          planName: plan.name,
          billingProvider: "manual",
          billingInterval: interval,
          monthlyBaseCents: plan.monthlyPriceCents,
          annualBaseCents,
          aiAddonCents: 0,
          currency: "NZD",
          billingEmail: (input.billingEmail || ownerEmail).trim().toLowerCase(),
          billingCycleDay: Math.min(28, Math.max(1, Number(formatNzDate(now).slice(8, 10)) || 1)),
          ...(trialEndsAt ? { trialEndsAt } : {}),
          trialTermsAcceptedAt: now,
          trialTermsVersion: input.trialTermsVersion || "2026-11-v1",
          nextInvoiceDate,
          overdueDays: 0,
          graceDays,
        },
        managedAi: {
          enabled: false,
          provider: "gemini",
          model: "gemini-2.5-flash",
          monthlyRequestLimit: aiRequests,
          monthlyTokenLimit: aiRequests * 2000,
          extraMonthlyFeeCents: 0,
        },
        quotas: {
          maxUsers: plan.maxUsers,
          maxProducts: plan.maxProducts,
          maxMonthlyAiRequests: aiRequests,
        },
        stats: {
          memberCount: 1,
          productCount: starterProducts.length,
          expenseCount: 0,
          saleCount: 0,
          lastActivityAt: now,
        },
        notificationPrefs: {
          billingEmails: true,
          overdueAlerts: true,
          lowStockDigest: true,
          systemAlerts: true,
          alertEmails: ownerEmail ? [ownerEmail] : [],
        },
        supportBanner: null,
        createdAt: now,
        updatedAt: now,
      };

      tx.set(wsRef, wsDoc);
      tx.set(wsRef.collection("members").doc(request.auth!.uid), {
        uid: request.auth!.uid,
        email: ownerEmail,
        displayName: String(request.auth!.token.name || ownerEmail.split("@")[0] || "Owner"),
        role: "store_owner",
        status: "active",
        joinedAt: now,
        updatedAt: now,
      });

      // Persist initial onboarding settings server-side so workspaces starting in `pending_payment`
      // do not lose accounts, GST preferences, or starter catalog before payment completes.
      const defaultProfile = {
        mode: "business",
        name: workspaceName,
        regionCode: wsDoc.regionCode,
        baseCurrency: wsDoc.baseCurrency,
        businessType: wsDoc.businessType,
        businessSize: wsDoc.businessSize,
        gstRegistered: true,
        gstRatePercent: 15,
        gstInclusive: true,
        gstFilingMonths: 2,
        createdAt: now,
        updatedAt: now,
      };
      tx.set(wsRef.collection("meta").doc("settings"), {
        profile: input.initialSettings?.profile
          ? { ...defaultProfile, ...input.initialSettings.profile, mode: "business", name: workspaceName }
          : defaultProfile,
        accountsList: Array.isArray(input.initialSettings?.accountsList)
          ? input.initialSettings.accountsList
          : [],
        customCategories: Array.isArray(input.initialSettings?.customCategories)
          ? input.initialSettings.customCategories
          : [],
        weeklyLimit: 0,
        limits: [],
        categoryLimits: [],
        accounts: { globalInitialNZD: 0, nzInitialNZD: 0 },
        salary: { weeklyAverageNZD: 0, payDayOfWeek: 1 },
        updatedAt: now,
      });

      tx.set(
        userRef,
        {
          defaultWorkspaceId: workspaceId,
          ...(lifecycleStatus === "trial"
            ? { hasUsedBusinessTrial: true, firstTrialWorkspaceId: workspaceId }
            : {}),
          memberships: {
            [workspaceId]: {
              workspaceId,
              workspaceName,
              mode: "business",
              role: "store_owner",
              lifecycleStatus,
            },
          },
          lastLoginAt: now,
        },
        { merge: true },
      );

      if (lifecycleStatus === "trial" && !isOwner) {
        tx.set(
          trialRegRef,
          {
            workspaceId,
            ownerUid: request.auth!.uid,
            createdAt: now,
          },
          { merge: true },
        );
      }

      return { workspace: wsDoc, alreadyUsedTrial: usedTrial };
    });

    // Write starter onboarding catalog & overheads outside the core transaction so large lists
    // never bloat the transaction footprint (also works when lifecycleStatus is `pending_payment`).
    if (starterProducts.length > 0 || starterFrequent.length > 0) {
      const starterBatch = db.batch();
      for (const product of starterProducts) {
        const productId = typeof product.id === "string" && product.id ? product.id : crypto.randomUUID();
        starterBatch.set(wsRef.collection("products").doc(productId), { ...product, id: productId });
      }
      for (const overhead of starterFrequent) {
        const overheadId = typeof overhead.id === "string" && overhead.id ? overhead.id : crypto.randomUUID();
        starterBatch.set(wsRef.collection("frequentPayments").doc(overheadId), { ...overhead, id: overheadId });
      }
      await starterBatch.commit();
    }

    return { workspace, alreadyUsedTrial };
  },
);

/**
 * Trigger: Client callable (`src/stores/workspace.ts` -> `NewClientStoreDrawer.vue`).
 * Auth: Platform Owner (`assertPlatformOwner`).
 * Collections: Reads `platform/config` & Firebase Auth; writes `workspaces/{id}`, `meta/settings`, `members/{uid}` + `users/{uid}` (or `invites/{id}`), and sends invite via Resend.
 */
export const adminCreateClientWorkspace = onCall(
  {
    region: "australia-southeast1",
    secrets: [RESEND_API_KEY],
  },
  async (request) => {
    assertPlatformOwner(request.auth);
    const input = request.data as {
      name: string;
      ownerEmail: string;
      businessType?: string;
      businessSize?: string;
      planId?: string;
      initialStatus?: "trial" | "active" | "pending_payment" | "complimentary";
      trialDays?: number;
      sendInviteEmail?: boolean;
    };

    const storeName = (input.name || "").trim();
    const normalizedEmail = (input.ownerEmail || "").trim().toLowerCase();
    if (!storeName || !normalizedEmail) {
      throw new HttpsError("invalid-argument", "Store name and owner email are required.");
    }

    const db = getFirestore();
    const cfgSnap = await db.collection("platform").doc("config").get();
    const cfg = cfgSnap.data() ?? {};
    const plans = (Array.isArray(cfg.pricingPlans) ? cfg.pricingPlans : FALLBACK_PLANS) as PlanDefinition[];
    const plan = resolvePlan(plans, input.planId, input.businessSize);

    const now = Date.now();
    const workspaceId = crypto.randomUUID();
    const lifecycleStatus = input.initialStatus || "trial";
    const trialDays = Math.max(0, Number(input.trialDays ?? plan.trialDays ?? DEFAULT_TRIAL_DAYS));
    const trialEndsAt = lifecycleStatus === "trial" ? now + trialDays * 24 * 60 * 60 * 1000 : undefined;
    const nextInvoiceDate = formatNzDate(trialEndsAt ?? now + 30 * 24 * 60 * 60 * 1000);
    const aiRequests = Math.max(0, Number(plan.includedAiRequests ?? 0));

    let ownerUid = "";
    let ownerDisplayName = normalizedEmail.split("@")[0] || "Owner";
    try {
      const fbUser = await getAuth().getUserByEmail(normalizedEmail);
      ownerUid = fbUser.uid;
      ownerDisplayName = fbUser.displayName || ownerDisplayName;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== "auth/user-not-found") {
        throw err;
      }
      ownerUid = "";
    }

    const workspace = {
      id: workspaceId,
      name: storeName,
      mode: "business",
      regionCode: "NZ",
      baseCurrency: "NZD",
      businessType: input.businessType || "retail",
      businessSize: input.businessSize || plan.businessSize || "small",
      ownerUid: ownerUid || request.auth!.uid,
      ownerEmail: normalizedEmail,
      lifecycleStatus,
      allowExportWhileBlocked: true,
      featureFlags: {
        quickPos: true,
        customerInvoicing: true,
        inventoryTracking: true,
        staffPinMode: plan.businessSize !== "solo",
        receiptOcr: true,
        dailyOwnerDigest: plan.businessSize === "medium" || plan.businessSize === "multi_site",
        ...(plan.defaultFeatures ?? {}),
      },
      billing: {
        planId: plan.id,
        planName: plan.name,
        billingProvider: lifecycleStatus === "complimentary" ? "complimentary" : "manual",
        billingInterval: "month",
        monthlyBaseCents: lifecycleStatus === "complimentary" ? 0 : plan.monthlyPriceCents,
        annualBaseCents: lifecycleStatus === "complimentary" ? 0 : (plan.annualPriceCents ?? plan.monthlyPriceCents * 10),
        aiAddonCents: 0,
        currency: "NZD",
        billingEmail: normalizedEmail,
        billingCycleDay: Math.min(28, Math.max(1, Number(formatNzDate(now).slice(8, 10)) || 1)),
        ...(trialEndsAt ? { trialEndsAt } : {}),
        nextInvoiceDate,
        overdueDays: 0,
        graceDays: Number(cfg.defaultGraceDays ?? DEFAULT_GRACE_DAYS),
      },
      managedAi: {
        enabled: false,
        provider: "gemini",
        model: "gemini-2.5-flash",
        monthlyRequestLimit: aiRequests,
        monthlyTokenLimit: aiRequests * 2000,
        extraMonthlyFeeCents: 0,
      },
      quotas: {
        maxUsers: plan.maxUsers,
        maxProducts: plan.maxProducts,
        maxMonthlyAiRequests: aiRequests,
      },
      stats: {
        memberCount: ownerUid ? 1 : 0,
        productCount: 0,
        expenseCount: 0,
        saleCount: 0,
        lastActivityAt: now,
      },
      notificationPrefs: {
        billingEmails: true,
        overdueAlerts: true,
        lowStockDigest: true,
        systemAlerts: true,
        alertEmails: [normalizedEmail],
      },
      supportBanner: null,
      createdAt: now,
      updatedAt: now,
    };

    const wsRef = db.collection("workspaces").doc(workspaceId);
    const batch = db.batch();
    batch.set(wsRef, workspace);
    batch.set(wsRef.collection("meta").doc("settings"), {
      profile: {
        mode: "business",
        name: storeName,
        regionCode: "NZ",
        baseCurrency: "NZD",
        businessType: workspace.businessType,
        businessSize: workspace.businessSize,
        gstRegistered: true,
        gstRatePercent: 15,
        gstInclusive: true,
        gstFilingMonths: 2,
        createdAt: now,
        updatedAt: now,
      },
      // Seed default Business accounts matching `src/lib/storage.ts` so `loadWorkspaceAppData`
      // never falls back to Personal `global`/`nz` accounts for admin-created stores.
      accountsList: [
        { id: "biz-bank", name: "Business Bank Account", kind: "bank", currency: "NZD", initialBalance: 0, archived: false },
        { id: "biz-cash", name: "Cash Register / Till", kind: "cash", currency: "NZD", initialBalance: 0, archived: false },
        { id: "biz-eftpos", name: "EFTPOS Settlement", kind: "digital", currency: "NZD", initialBalance: 0, archived: false },
      ],
      customCategories: [],
      weeklyLimit: 0,
      limits: [],
      categoryLimits: [],
      accounts: { globalInitialNZD: 0, nzInitialNZD: 0 },
      salary: { weeklyAverageNZD: 0, payDayOfWeek: 1 },
      updatedAt: now,
    });

    if (ownerUid) {
      batch.set(wsRef.collection("members").doc(ownerUid), {
        uid: ownerUid,
        email: normalizedEmail,
        displayName: ownerDisplayName,
        role: "store_owner",
        status: "active",
        invitedBy: request.auth!.uid,
        joinedAt: now,
        updatedAt: now,
      });
      batch.set(
        db.collection("users").doc(ownerUid),
        {
          memberships: {
            [workspaceId]: {
              workspaceId,
              workspaceName: storeName,
              mode: "business",
              role: "store_owner",
              lifecycleStatus,
            },
          },
          lastLoginAt: now,
        },
        { merge: true },
      );
    } else {
      const inviteId = crypto.randomUUID();
      batch.set(wsRef.collection("invites").doc(inviteId), {
        id: inviteId,
        workspaceId,
        workspaceName: storeName,
        email: normalizedEmail,
        role: "store_owner",
        status: "pending",
        invitedByUid: request.auth!.uid,
        invitedByEmail: String(request.auth!.token.email || "owner"),
        createdAt: now,
        expiresAt: now + 14 * 24 * 60 * 60 * 1000,
      });
    }

    await batch.commit();

    if (input.sendInviteEmail !== false) {
      await dispatchResendEmail({
        workspaceId,
        workspaceName: storeName,
        to: [normalizedEmail],
        subject: `Your ${storeName} workspace is ready on Together Business`,
        template: "team_invite",
        data: {
          workspaceName: storeName,
          role: "store_owner",
          invitedBy: "Together Business Platform",
        },
        sentByUid: request.auth!.uid,
      }).catch(() => {});
    }

    return { workspace, ownerAssigned: Boolean(ownerUid) };
  },
);

/**
 * Trigger: Client callable (`src/stores/workspace.ts` -> `StoreControlDrawer.vue`).
 * Auth: Platform Owner (`assertPlatformOwner`).
 * Collections: Reads `workspaces/{id}` & Firebase Auth; updates `workspaces/{id}`, `members`, `users`, and appends `workspaces/{id}/auditLogs`.
 */
export const adminTransferOwnership = onCall(
  { region: "australia-southeast1" },
  async (request) => {
    assertPlatformOwner(request.auth);
    const { workspaceId, newOwnerEmail } = request.data as {
      workspaceId: string;
      newOwnerEmail: string;
    };
    const email = (newOwnerEmail || "").trim().toLowerCase();
    if (!workspaceId || !email) {
      throw new HttpsError("invalid-argument", "workspaceId and newOwnerEmail are required.");
    }

    const db = getFirestore();
    const wsRef = db.collection("workspaces").doc(workspaceId);
    const wsSnap = await wsRef.get();
    if (!wsSnap.exists) {
      throw new HttpsError("not-found", "Workspace not found.");
    }
    const ws = wsSnap.data() as Record<string, unknown>;
    const oldOwnerUid = String(ws.ownerUid || "");

    let targetUser;
    try {
      targetUser = await getAuth().getUserByEmail(email);
    } catch {
      throw new HttpsError(
        "not-found",
        "No registered Firebase Auth user found with that email. Ask them to sign up first.",
      );
    }

    const now = Date.now();
    const batch = db.batch();
    batch.update(wsRef, {
      ownerUid: targetUser.uid,
      ownerEmail: email,
      updatedAt: now,
    });

    if (oldOwnerUid && oldOwnerUid !== targetUser.uid) {
      // Only downgrade `oldOwnerUid` if they actually have a membership doc in this store;
      // avoids synthesizing an incomplete member doc when replacing a Platform Owner placeholder.
      const oldMemberRef = wsRef.collection("members").doc(oldOwnerUid);
      const oldMemberSnap = await oldMemberRef.get();
      if (oldMemberSnap.exists) {
        batch.set(
          oldMemberRef,
          { role: "store_admin", updatedAt: now },
          { merge: true },
        );
        batch.set(
          db.collection("users").doc(oldOwnerUid),
          {
            memberships: {
              [workspaceId]: {
                role: "store_admin",
              },
            },
          },
          { merge: true },
        );
      }
    }

    batch.set(
      wsRef.collection("members").doc(targetUser.uid),
      {
        uid: targetUser.uid,
        email,
        displayName: targetUser.displayName || email.split("@")[0],
        role: "store_owner",
        status: "active",
        joinedAt: now,
        updatedAt: now,
      },
      { merge: true },
    );
    batch.set(
      db.collection("users").doc(targetUser.uid),
      {
        memberships: {
          [workspaceId]: {
            workspaceId,
            workspaceName: String(ws.name ?? "Store"),
            mode: String(ws.mode ?? "business"),
            role: "store_owner",
            lifecycleStatus: String(ws.lifecycleStatus ?? "active"),
          },
        },
      },
      { merge: true },
    );
    const transferAuditId = crypto.randomUUID();
    batch.set(wsRef.collection("auditLogs").doc(transferAuditId), {
      id: transferAuditId,
      workspaceId,
      actorUid: request.auth!.uid,
      actorEmail: String(request.auth!.token.email || "platform_owner"),
      action: "transfer_ownership",
      targetType: "workspace",
      targetId: targetUser.uid,
      summary: `Ownership transferred to ${email}`,
      createdAt: now,
    });

    await batch.commit();
    return { ok: true, newOwnerUid: targetUser.uid, newOwnerEmail: email };
  },
);
