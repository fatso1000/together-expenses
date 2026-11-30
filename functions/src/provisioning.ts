import { createHash } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { dispatchResendEmail, RESEND_API_KEY } from "./email.js";

const DEFAULT_TRIAL_DAYS = 30;
const DEFAULT_GRACE_DAYS = 7;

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
 * Authoritative server-side provisioning for Business workspaces.
 * - Requires verified email and explicit acceptance of the 30-day trial terms.
 * - Enforces single free 30-day trial per normalized email / user account.
 * - Computes server-authoritative trialEndsAt, quotas, and pricing.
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

    const [userSnap, trialRegSnap] = await Promise.all([
      db.collection("users").doc(request.auth.uid).get(),
      db.collection("platform").doc("trialRegistry").collection("entries").doc(emailHash).get(),
    ]);

    const alreadyUsedTrial =
      !isOwner &&
      (Boolean(userSnap.data()?.hasUsedBusinessTrial) || trialRegSnap.exists);

    const now = Date.now();
    const trialDays = Math.max(0, Number(plan.trialDays ?? cfg.defaultTrialDays ?? DEFAULT_TRIAL_DAYS));
    const graceDays = Math.max(0, Number(cfg.defaultGraceDays ?? DEFAULT_GRACE_DAYS));

    let lifecycleStatus: string;
    if (isOwner) {
      lifecycleStatus = "active";
    } else if (policy === "require_payment" || alreadyUsedTrial) {
      lifecycleStatus = "pending_payment";
    } else {
      lifecycleStatus = trialDays > 0 ? "trial" : "active";
    }

    const trialEndsAt = lifecycleStatus === "trial" ? now + trialDays * 24 * 60 * 60 * 1000 : undefined;
    const nextInvoiceDate = new Date(trialEndsAt ?? now + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const workspaceId = crypto.randomUUID();
    const workspaceName = (input.name || "").trim() || "My NZ Business";
    const interval = input.billingInterval === "year" ? "year" : "month";
    const annualBaseCents = plan.annualPriceCents ?? plan.monthlyPriceCents * 10;

    const workspace = {
      id: workspaceId,
      name: workspaceName,
      mode: "business",
      regionCode: input.regionCode || "NZ",
      baseCurrency: input.baseCurrency || "NZD",
      businessType: input.businessType || "retail",
      businessSize: input.businessSize || plan.businessSize || "small",
      ownerUid: request.auth.uid,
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
        billingCycleDay: Math.min(28, new Date(now).getDate()),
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
        model: "gemini-3.5-flash-lite",
        monthlyRequestLimit: Math.max(300, plan.includedAiRequests ?? 300),
        monthlyTokenLimit: Math.max(300, plan.includedAiRequests ?? 300) * 2000,
        extraMonthlyFeeCents: 0,
      },
      quotas: {
        maxUsers: plan.maxUsers,
        maxProducts: plan.maxProducts,
        maxMonthlyAiRequests: Math.max(300, plan.includedAiRequests ?? 300),
      },
      stats: {
        memberCount: 1,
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
        alertEmails: ownerEmail ? [ownerEmail] : [],
      },
      supportBanner: null,
      createdAt: now,
      updatedAt: now,
    };

    const batch = db.batch();
    const wsRef = db.collection("workspaces").doc(workspaceId);
    batch.set(wsRef, workspace);
    batch.set(wsRef.collection("members").doc(request.auth.uid), {
      uid: request.auth.uid,
      email: ownerEmail,
      displayName: String(request.auth.token.name || ownerEmail.split("@")[0] || "Owner"),
      role: "store_owner",
      status: "active",
      joinedAt: now,
      updatedAt: now,
    });
    batch.set(
      db.collection("users").doc(request.auth.uid),
      {
        defaultWorkspaceId: workspaceId,
        ...(lifecycleStatus === "trial" ? { hasUsedBusinessTrial: true, firstTrialWorkspaceId: workspaceId } : {}),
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
      batch.set(
        db.collection("platform").doc("trialRegistry").collection("entries").doc(emailHash),
        {
          workspaceId,
          ownerUid: request.auth.uid,
          createdAt: now,
        },
        { merge: true },
      );
    }
    await batch.commit();

    return { workspace, alreadyUsedTrial };
  },
);

/**
 * Platform Owner white-glove store provisioning for walk-in / local clients.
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
    const nextInvoiceDate = new Date(trialEndsAt ?? now + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    let ownerUid = "";
    let ownerDisplayName = normalizedEmail.split("@")[0] || "Owner";
    try {
      const fbUser = await getAuth().getUserByEmail(normalizedEmail);
      ownerUid = fbUser.uid;
      ownerDisplayName = fbUser.displayName || ownerDisplayName;
    } catch {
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
        billingCycleDay: Math.min(28, new Date(now).getDate()),
        ...(trialEndsAt ? { trialEndsAt } : {}),
        nextInvoiceDate,
        overdueDays: 0,
        graceDays: Number(cfg.defaultGraceDays ?? DEFAULT_GRACE_DAYS),
      },
      managedAi: {
        enabled: false,
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        monthlyRequestLimit: Math.max(300, plan.includedAiRequests ?? 300),
        monthlyTokenLimit: Math.max(300, plan.includedAiRequests ?? 300) * 2000,
        extraMonthlyFeeCents: 0,
      },
      quotas: {
        maxUsers: plan.maxUsers,
        maxProducts: plan.maxProducts,
        maxMonthlyAiRequests: Math.max(300, plan.includedAiRequests ?? 300),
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
 * Platform Owner: atomically transfer store ownership to another user by email.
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
      batch.set(
        wsRef.collection("members").doc(oldOwnerUid),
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
    batch.set(wsRef.collection("auditLogs").doc(crypto.randomUUID()), {
      id: crypto.randomUUID(),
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
