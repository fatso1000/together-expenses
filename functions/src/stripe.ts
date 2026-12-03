/**
 * Stripe Checkout, Customer Portal, admin payment-link/subscription controls, and
 * the Stripe Webhook receiver (`stripeWebhook`).
 * Triggered by client callables in `src/stores/workspace.ts` and Stripe HTTP POSTs.
 * Reads/writes `workspaces`, `invoices`, `auditLogs`, `platform/config`, and
 * `platform/stripeEvents/entries`; calls Stripe REST API and Resend (`email.ts`).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { getFirestore } from "firebase-admin/firestore";
import { onCall, onRequest, HttpsError } from "firebase-functions/v2/https";
import { dispatchResendEmail, RESEND_API_KEY } from "./email.js";

const STRIPE_API_BASE = "https://api.stripe.com/v1";
const DEFAULT_APP_ORIGIN = "https://expenses-tracker-fec08.web.app";
const ALLOWED_REDIRECT_ORIGINS = new Set([
  "https://expenses-tracker-fec08.web.app",
  "https://expenses-tracker-fec08.firebaseapp.com",
]);

function isAllowedOrigin(origin: string): boolean {
  if (ALLOWED_REDIRECT_ORIGINS.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

/**
 * Validates client-supplied Stripe redirect URLs against allowlisted app origins
 * so checkout/portal calls cannot be abused as open redirects.
 */
function resolveSafeRedirectUrl(candidate: string | undefined, fallbackPath: string): string {
  const fallback = `${DEFAULT_APP_ORIGIN}${fallbackPath}`;
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (!isAllowedOrigin(parsed.origin)) return fallback;
    return parsed.toString();
  } catch {
    return fallback;
  }
}

function resolveSafeOrigin(candidate: string | undefined): string {
  if (!candidate) return DEFAULT_APP_ORIGIN;
  const trimmed = candidate.replace(/\/+$/, "");
  return isAllowedOrigin(trimmed) ? trimmed : DEFAULT_APP_ORIGIN;
}

interface StripePlanConfig {
  id: string;
  name: string;
  businessSize?: string;
  monthlyPriceCents: number;
  annualPriceCents?: number;
  maxUsers: number;
  maxProducts: number;
  includedAiRequests?: number;
  trialDays: number;
  stripeMonthlyPriceId?: string;
  stripeAnnualPriceId?: string;
}

function getStripeSecretKey(): string {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new HttpsError(
      "failed-precondition",
      "Stripe is not configured yet on the server. Set STRIPE_SECRET_KEY in Cloud Functions environment to enable online payments.",
    );
  }
  return key;
}

function assertPlatformOwner(auth?: { token: Record<string, unknown> }): void {
  if (
    !auth ||
    (auth.token.platformOwner !== true && auth.token.platformRole !== "platform_owner")
  ) {
    throw new HttpsError("permission-denied", "Platform Owner authorization required.");
  }
}

function encodeStripeForm(params: Record<string, string | number | boolean | undefined>): URLSearchParams {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    body.append(key, String(value));
  }
  return body;
}

async function stripeRequest<T>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  params?: Record<string, string | number | boolean | undefined>,
): Promise<T> {
  const secretKey = getStripeSecretKey();
  const url = `${STRIPE_API_BASE}${path}`;
    const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(method === "POST" && params ? { body: encodeStripeForm(params) } : {}),
    signal: AbortSignal.timeout(25_000),
  });

  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string };
  };

  if (!res.ok) {
    const msg = data.error?.message || `Stripe HTTP ${res.status}`;
    throw new HttpsError("internal", `Stripe error: ${msg}`);
  }
  return data;
}

function verifyStripeWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  webhookSecret: string,
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const parts = signatureHeader.split(",").map((part) => part.trim());
  let timestamp = "";
  const signatures: string[] = [];

  for (const part of parts) {
    const [k, v] = part.split("=");
    if (k === "t" && v) timestamp = v;
    if (k === "v1" && v) signatures.push(v);
  }
  if (!timestamp || !signatures.length) return false;

  // Reject signatures older than 5 minutes to protect against replay attacks
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(ageSeconds) || ageSeconds > 300) return false;

  const signedPayload = `${timestamp}.${rawBody.toString("utf8")}`;
  const expected = createHmac("sha256", webhookSecret)
    .update(signedPayload, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");

  return signatures.some((sig) => {
    try {
      const candidateBuf = Buffer.from(sig, "hex");
      return (
        candidateBuf.length === expectedBuf.length &&
        timingSafeEqual(candidateBuf, expectedBuf)
      );
    } catch {
      return false;
    }
  });
}

async function assertStoreBillingAdmin(
  workspaceId: string,
  uid: string,
  isOwner: boolean,
): Promise<void> {
  if (isOwner) return;
  const memberSnap = await getFirestore()
    .collection("workspaces")
    .doc(workspaceId)
    .collection("members")
    .doc(uid)
    .get();
  const role = String(memberSnap.data()?.role ?? "");
  if (!memberSnap.exists || memberSnap.data()?.status !== "active" || role !== "store_owner") {
    throw new HttpsError("permission-denied", "Store Owner role is required to manage billing.");
  }
}

async function resolveOrCreateStripeCustomer(params: {
  workspaceId: string;
  workspaceName: string;
  email: string;
  existingCustomerId?: string;
}): Promise<string> {
  if (params.existingCustomerId) {
    return params.existingCustomerId;
  }
  const customer = await stripeRequest<{ id: string }>("POST", "/customers", {
    email: params.email || undefined,
    name: params.workspaceName,
    "metadata[workspaceId]": params.workspaceId,
  });
  await getFirestore()
    .collection("workspaces")
    .doc(params.workspaceId)
    .update({
      "billing.stripeCustomerId": customer.id,
      updatedAt: Date.now(),
    });
  return customer.id;
}

async function buildCheckoutSessionUrl(params: {
  workspaceId: string;
  planId?: string;
  interval: "month" | "year";
  successUrl: string;
  cancelUrl: string;
}): Promise<{ url: string; sessionId: string }> {
  const db = getFirestore();
  const [wsSnap, cfgSnap] = await Promise.all([
    db.collection("workspaces").doc(params.workspaceId).get(),
    db.collection("platform").doc("config").get(),
  ]);

  if (!wsSnap.exists) {
    throw new HttpsError("not-found", "Workspace not found.");
  }

  const ws = wsSnap.data() as Record<string, unknown>;
  const billing = (ws.billing ?? {}) as Record<string, unknown>;
  const managedAi = (ws.managedAi ?? {}) as Record<string, unknown>;
  const cfgPlans = (cfgSnap.data()?.pricingPlans ?? []) as StripePlanConfig[];

  const targetPlanId = params.planId || String(billing.planId || "small-shop");
  const matchedPlan = cfgPlans.find((p) => p.id === targetPlanId);
  const planName = matchedPlan?.name || String(billing.planName || "Small Shop");
  const monthlyCents = matchedPlan?.monthlyPriceCents ?? Number(billing.monthlyBaseCents ?? 3300);
  const annualCents = matchedPlan?.annualPriceCents ?? monthlyCents * 10;
  const aiExtraCents =
    managedAi.enabled && Number(managedAi.extraMonthlyFeeCents ?? 0) > 0
      ? Number(managedAi.extraMonthlyFeeCents)
      : 0;

  const customerId = await resolveOrCreateStripeCustomer({
    workspaceId: params.workspaceId,
    workspaceName: String(ws.name ?? "Business Store"),
    email: String(billing.billingEmail || ws.ownerEmail || ""),
    existingCustomerId: billing.stripeCustomerId ? String(billing.stripeCustomerId) : undefined,
  });

  const configuredPriceId =
    params.interval === "year"
      ? matchedPlan?.stripeAnnualPriceId
      : matchedPlan?.stripeMonthlyPriceId;

  const payload: Record<string, string | number | boolean | undefined> = {
    mode: "subscription",
    customer: customerId,
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    allow_promotion_codes: true,
    client_reference_id: params.workspaceId,
    "metadata[workspaceId]": params.workspaceId,
    "metadata[planId]": targetPlanId,
    "metadata[billingInterval]": params.interval,
    "subscription_data[metadata][workspaceId]": params.workspaceId,
    "subscription_data[metadata][planId]": targetPlanId,
    "subscription_data[metadata][billingInterval]": params.interval,
  };

  if (configuredPriceId) {
    payload["line_items[0][price]"] = configuredPriceId;
    payload["line_items[0][quantity]"] = 1;
  } else {
    const unitAmount = params.interval === "year" ? annualCents : monthlyCents;
    payload["line_items[0][price_data][currency]"] = String(billing.currency || "nzd").toLowerCase();
    payload["line_items[0][price_data][unit_amount]"] = Math.max(100, unitAmount);
    payload["line_items[0][price_data][recurring][interval]"] = params.interval;
    payload["line_items[0][price_data][product_data][name]"] = `Together Business — ${planName}`;
    payload["line_items[0][price_data][product_data][description]"] =
      "NZD subscription (incl. 15% GST)";
    payload["line_items[0][quantity]"] = 1;
  }

  if (aiExtraCents > 0) {
    const aiAmount = params.interval === "year" ? aiExtraCents * 10 : aiExtraCents;
    payload["line_items[1][price_data][currency]"] = String(billing.currency || "nzd").toLowerCase();
    payload["line_items[1][price_data][unit_amount]"] = aiAmount;
    payload["line_items[1][price_data][recurring][interval]"] = params.interval;
    payload["line_items[1][price_data][product_data][name]"] = "Managed AI Advisor Add-On";
    payload["line_items[1][quantity]"] = 1;
  }

  // Carry over remaining free trial days if the client subscribes before their 30-day trial ends
  const trialEndsAt = Number(billing.trialEndsAt ?? 0);
  const now = Date.now();
  if (
    ws.lifecycleStatus === "trial" &&
    trialEndsAt > now + 48 * 60 * 60 * 1000
  ) {
    payload["subscription_data[trial_end]"] = Math.floor(trialEndsAt / 1000);
  }

  const session = await stripeRequest<{ id: string; url: string }>(
    "POST",
    "/checkout/sessions",
    payload,
  );
  return { url: session.url, sessionId: session.id };
}

/**
 * Trigger: Client callable (`src/stores/workspace.ts` -> Billing settings).
 * Auth: Signed-in active `store_owner` of `workspaceId` or Platform Owner (`assertStoreBillingAdmin`).
 * Collections: Reads `workspaces/{id}`, `members/{uid}`, `platform/config`; may store `billing.stripeCustomerId` and creates a Stripe Checkout Session.
 */
export const createStripeCheckoutSession = onCall(
  { region: "australia-southeast1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in required.");
    }
    const { workspaceId, planId, interval, successUrl, cancelUrl } = request.data as {
      workspaceId: string;
      planId?: string;
      interval?: "month" | "year";
      successUrl?: string;
      cancelUrl?: string;
    };
    if (!workspaceId) {
      throw new HttpsError("invalid-argument", "workspaceId is required.");
    }

    const isOwner =
      request.auth.token.platformOwner === true ||
      request.auth.token.platformRole === "platform_owner";
    await assertStoreBillingAdmin(workspaceId, request.auth.uid, isOwner);

    return buildCheckoutSessionUrl({
      workspaceId,
      planId,
      interval: interval === "year" ? "year" : "month",
      successUrl: resolveSafeRedirectUrl(successUrl, "/#/settings/billing?checkout=success"),
      cancelUrl: resolveSafeRedirectUrl(cancelUrl, "/#/settings/billing?checkout=cancelled"),
    });
  },
);

/**
 * Trigger: Client callable (`src/stores/workspace.ts` -> Billing settings).
 * Auth: Signed-in active `store_owner` of `workspaceId` or Platform Owner (`assertStoreBillingAdmin`).
 * Collections: Reads `workspaces/{id}`, `members/{uid}`; may store `billing.stripeCustomerId` and creates a Stripe Customer Portal Session.
 */
export const createStripePortalSession = onCall(
  { region: "australia-southeast1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in required.");
    }
    const { workspaceId, returnUrl } = request.data as {
      workspaceId: string;
      returnUrl?: string;
    };
    if (!workspaceId) {
      throw new HttpsError("invalid-argument", "workspaceId is required.");
    }

    const isOwner =
      request.auth.token.platformOwner === true ||
      request.auth.token.platformRole === "platform_owner";
    await assertStoreBillingAdmin(workspaceId, request.auth.uid, isOwner);

    const wsSnap = await getFirestore().collection("workspaces").doc(workspaceId).get();
    if (!wsSnap.exists) {
      throw new HttpsError("not-found", "Workspace not found.");
    }
    const ws = wsSnap.data() as Record<string, unknown>;
    const billing = (ws.billing ?? {}) as Record<string, unknown>;
    const customerId = await resolveOrCreateStripeCustomer({
      workspaceId,
      workspaceName: String(ws.name ?? "Business Store"),
      email: String(billing.billingEmail || ws.ownerEmail || ""),
      existingCustomerId: billing.stripeCustomerId ? String(billing.stripeCustomerId) : undefined,
    });

    const portal = await stripeRequest<{ url: string }>(
      "POST",
      "/billing_portal/sessions",
      {
        customer: customerId,
        return_url: resolveSafeRedirectUrl(returnUrl, "/#/settings/billing"),
      },
    );
    return { url: portal.url };
  },
);

/**
 * Trigger: Client callable (`src/stores/workspace.ts` -> `StoreControlDrawer.vue`).
 * Auth: Platform Owner (`assertPlatformOwner`).
 * Collections: Reads `workspaces/{id}`, `platform/config`; may store `billing.stripeCustomerId` and returns a shareable Stripe Checkout URL.
 */
export const adminGeneratePaymentLink = onCall(
  { region: "australia-southeast1" },
  async (request) => {
    assertPlatformOwner(request.auth);
    const { workspaceId, planId, interval, returnOrigin } = request.data as {
      workspaceId: string;
      planId?: string;
      interval?: "month" | "year";
      returnOrigin?: string;
    };
    if (!workspaceId) {
      throw new HttpsError("invalid-argument", "workspaceId is required.");
    }
    const origin = resolveSafeOrigin(returnOrigin);
    return buildCheckoutSessionUrl({
      workspaceId,
      planId,
      interval: interval === "year" ? "year" : "month",
      successUrl: `${origin}/#/settings/billing?checkout=success`,
      cancelUrl: `${origin}/#/settings/billing?checkout=cancelled`,
    });
  },
);

/**
 * Trigger: Client callable (`src/stores/workspace.ts` -> `StoreControlDrawer.vue`).
 * Auth: Platform Owner (`assertPlatformOwner`).
 * Collections: Reads `workspaces/{id}`; calls Stripe `/subscriptions` API (`pause`, `resume`, `extend_trial`, `cancel`).
 */
export const adminManageStripeSubscription = onCall(
  { region: "australia-southeast1" },
  async (request) => {
    assertPlatformOwner(request.auth);
    const { workspaceId, action, trialEndTimestamp } = request.data as {
      workspaceId: string;
      action: "pause" | "resume" | "extend_trial" | "cancel";
      trialEndTimestamp?: number;
    };
    if (!workspaceId || !action) {
      throw new HttpsError("invalid-argument", "workspaceId and action are required.");
    }

    const db = getFirestore();
    const wsRef = db.collection("workspaces").doc(workspaceId);
    const wsSnap = await wsRef.get();
    if (!wsSnap.exists) {
      throw new HttpsError("not-found", "Workspace not found.");
    }
    const ws = wsSnap.data() as Record<string, unknown>;
    const billing = (ws.billing ?? {}) as Record<string, unknown>;
    const subId = billing.stripeSubscriptionId ? String(billing.stripeSubscriptionId) : "";

    if (subId && process.env.STRIPE_SECRET_KEY?.trim()) {
      if (action === "pause") {
        await stripeRequest("POST", `/subscriptions/${encodeURIComponent(subId)}`, {
          "pause_collection[behavior]": "void",
        });
      } else if (action === "resume") {
        await stripeRequest("POST", `/subscriptions/${encodeURIComponent(subId)}`, {
          pause_collection: "",
        });
      } else if (action === "extend_trial" && trialEndTimestamp) {
        await stripeRequest("POST", `/subscriptions/${encodeURIComponent(subId)}`, {
          trial_end: Math.floor(trialEndTimestamp / 1000),
        });
      } else if (action === "cancel") {
        await stripeRequest("DELETE", `/subscriptions/${encodeURIComponent(subId)}`);
      }
    }

    return { ok: true, syncedStripe: Boolean(subId && process.env.STRIPE_SECRET_KEY?.trim()) };
  },
);

async function findWorkspaceIdByStripeRefs(
  workspaceIdHint: string | undefined,
  customerId: string | undefined,
  subscriptionId: string | undefined,
): Promise<string | null> {
  const db = getFirestore();
  if (workspaceIdHint) {
    const direct = await db.collection("workspaces").doc(workspaceIdHint).get();
    if (direct.exists) return direct.id;
  }
  if (subscriptionId) {
    const bySub = await db
      .collection("workspaces")
      .where("billing.stripeSubscriptionId", "==", subscriptionId)
      .limit(1)
      .get();
    if (!bySub.empty) return bySub.docs[0].id;
  }
  if (customerId) {
    const byCust = await db
      .collection("workspaces")
      .where("billing.stripeCustomerId", "==", customerId)
      .limit(1)
      .get();
    if (!byCust.empty) return byCust.docs[0].id;
  }
  return null;
}

/**
 * Trigger: HTTP POST `onRequest` from Stripe Webhook delivery.
 * Auth: HMAC-SHA256 `stripe-signature` verification (`verifyStripeWebhookSignature`) with 5-minute replay window.
 * Collections: Claims idempotency in `platform/stripeEvents/entries`; reads `platform/config`; updates `workspaces/{id}`, `invoices`, `auditLogs`, and sends Resend receipts/alerts.
 */
export const stripeWebhook = onRequest(
  {
    region: "australia-southeast1",
    secrets: [RESEND_API_KEY],
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).send("Method Not Allowed");
      return;
    }

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || "";
    const sigHeader = req.headers["stripe-signature"];
    const sigStr = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;

    if (!req.rawBody || !verifyStripeWebhookSignature(req.rawBody, sigStr, webhookSecret)) {
      res.status(400).send("Invalid Stripe webhook signature.");
      return;
    }

    let event: {
      id: string;
      type: string;
      data: { object: Record<string, unknown> };
    };
    try {
      event = JSON.parse(req.rawBody.toString("utf8")) as typeof event;
    } catch {
      res.status(400).send("Invalid Stripe webhook JSON payload.");
      return;
    }

    const formatNzDate = (ts: number): string =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Pacific/Auckland",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(ts));

    const db = getFirestore();

    // Void superseded open/overdue manual invoices once Stripe takes over billing
    // so `dailyBillingAutomation` (`functions/src/billing.ts`) never escalates old manual bills.
    const voidSupersededManualInvoices = async (
      workspaceRef: FirebaseFirestore.DocumentReference,
      timestamp: number,
    ): Promise<void> => {
      const openManualSnap = await workspaceRef
        .collection("invoices")
        .where("status", "in", ["open", "overdue"])
        .get();
      if (openManualSnap.empty) return;
      const voidBatch = db.batch();
      let hasUpdates = false;
      for (const invDoc of openManualSnap.docs) {
        const data = invDoc.data() as { source?: string };
        if (data.source === "stripe") continue;
        voidBatch.update(invDoc.ref, {
          status: "void",
          notes: "Superseded by active Stripe subscription.",
          updatedAt: timestamp,
        });
        hasUpdates = true;
      }
      if (hasUpdates) {
        await voidBatch.commit();
      }
    };

    const eventRef = db
      .collection("platform")
      .doc("stripeEvents")
      .collection("entries")
      .doc(event.id);

    // Atomically claim the webhook event inside a transaction so concurrent retries do not
    // double-process; if processing throws below, we delete the claim so Stripe retries cleanly.
    const claimed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(eventRef);
      if (snap.exists) {
        return false;
      }
      tx.set(eventRef, {
        id: event.id,
        type: event.type,
        status: "processing",
        startedAt: Date.now(),
      });
      return true;
    });

    if (!claimed) {
      res.status(200).json({ received: true, duplicate: true });
      return;
    }

    try {
      const obj = event.data.object;
      const metadata = (obj.metadata ?? {}) as Record<string, string | undefined>;
      const workspaceId = await findWorkspaceIdByStripeRefs(
        metadata.workspaceId ||
          (typeof obj.client_reference_id === "string" ? obj.client_reference_id : undefined),
        typeof obj.customer === "string" ? obj.customer : undefined,
        typeof obj.subscription === "string"
          ? obj.subscription
          : event.type.startsWith("customer.subscription.") && typeof obj.id === "string"
            ? obj.id
            : undefined,
      );

      if (!workspaceId) {
        await eventRef.update({ status: "ignored", processedAt: Date.now() });
        res.status(200).json({ received: true, ignored: "workspace_not_found" });
        return;
      }

      const wsRef = db.collection("workspaces").doc(workspaceId);
      const wsSnap = await wsRef.get();
      if (!wsSnap.exists) {
        await eventRef.update({ status: "ignored", processedAt: Date.now() });
        res.status(200).json({ received: true });
        return;
      }
      const ws = wsSnap.data() as Record<string, unknown>;
      const billing = (ws.billing ?? {}) as Record<string, unknown>;
      const billingEmail = String(billing.billingEmail || ws.ownerEmail || "");
      const now = Date.now();

      if (event.type === "checkout.session.completed") {
        const subId = typeof obj.subscription === "string" ? obj.subscription : undefined;
        const custId = typeof obj.customer === "string" ? obj.customer : undefined;
        const planId = metadata.planId || String(billing.planId || "small-shop");
        const interval = metadata.billingInterval === "year" ? "year" : "month";

        const cfgSnap = await db.collection("platform").doc("config").get();
        const cfgPlans = (cfgSnap.data()?.pricingPlans ?? []) as StripePlanConfig[];
        const matchedPlan = cfgPlans.find((p) => p.id === planId);

        // Keep `trial` when a store checks out early with remaining trial days (0 charged today)
        // so `checkout.session.completed` does not flap against `customer.subscription.updated (trialing)`.
        const existingTrialEndsAt = Number(billing.trialEndsAt ?? 0);
        const isDeferredTrialCheckout =
          String(ws.lifecycleStatus ?? "") === "trial" &&
          existingTrialEndsAt > now + 48 * 60 * 60 * 1000 &&
          Number(obj.amount_total ?? 0) === 0;

        const updates: Record<string, unknown> = {
          lifecycleStatus: isDeferredTrialCheckout ? "trial" : "active",
          blockReason: null,
          blockClientMessage: null,
          "billing.billingProvider": "stripe",
          "billing.billingInterval": interval,
          "billing.planId": planId,
          "billing.overdueDays": 0,
          "billing.paymentFailureReason": null,
          "billing.lastPaidAt": now,
          updatedAt: now,
        };
        if (custId) updates["billing.stripeCustomerId"] = custId;
        if (subId) updates["billing.stripeSubscriptionId"] = subId;
        if (matchedPlan) {
          const includedAi = Math.max(0, Number(matchedPlan.includedAiRequests ?? 0));
          const annualBaseCents =
            matchedPlan.annualPriceCents ?? matchedPlan.monthlyPriceCents * 10;
          updates["billing.planName"] = matchedPlan.name;
          updates["billing.monthlyBaseCents"] = matchedPlan.monthlyPriceCents;
          updates["billing.annualBaseCents"] = annualBaseCents;
          updates["quotas.maxUsers"] = matchedPlan.maxUsers;
          updates["quotas.maxProducts"] = matchedPlan.maxProducts;
          updates["quotas.maxMonthlyAiRequests"] = includedAi;
          updates["managedAi.enabled"] = includedAi > 0;
          updates["managedAi.monthlyRequestLimit"] = includedAi;
          updates["managedAi.monthlyTokenLimit"] = includedAi * 2000;
        }

        await wsRef.update(updates);
        await voidSupersededManualInvoices(wsRef, now);

        const checkoutAuditId = crypto.randomUUID();
        await wsRef.collection("auditLogs").doc(checkoutAuditId).set({
          id: checkoutAuditId,
          workspaceId,
          actorUid: "stripe_webhook",
          actorEmail: "stripe@togetherapp.co.nz",
          action: "stripe_checkout_completed",
          targetType: "billing",
          summary: `Stripe subscription activated (${matchedPlan?.name || planId} · ${interval}ly)`,
          createdAt: now,
        });
      } else if (event.type === "invoice.paid") {
        const totalCents = Number(obj.amount_paid ?? obj.total ?? 0);
        const gstCents = Math.round((totalCents * 15) / 115);
        const subtotalCents = totalCents - gstCents;
        const stripeInvoiceId = String(obj.id ?? crypto.randomUUID());
        const invoiceNumber = String(obj.number || `STR-${stripeInvoiceId.slice(-8).toUpperCase()}`);
        // Stripe's top-level `period_end` on subscription invoices often equals `period_start`;
        // prefer the subscription line item's `period.end` for the next billing date.
        const linesObj = obj.lines as
          | { data?: Array<{ period?: { end?: number } }> }
          | undefined;
        const linePeriodEndSec = Number(linesObj?.data?.[0]?.period?.end ?? 0);
        const periodEndSec = Math.max(linePeriodEndSec, Number(obj.period_end ?? 0));
        const issuedDate = formatNzDate(Number(obj.created ?? now / 1000) * 1000);
        const isZeroDollarTrialInvoice =
          totalCents === 0 &&
          (String(ws.lifecycleStatus ?? "") === "trial" ||
            String(obj.billing_reason ?? "") === "subscription_create");

        if (!isZeroDollarTrialInvoice) {
          await wsRef.collection("invoices").doc(stripeInvoiceId).set(
            {
              id: stripeInvoiceId,
              workspaceId,
              workspaceName: String(ws.name ?? "Business"),
              invoiceNumber,
              period: issuedDate.slice(0, 7),
              issuedDate,
              dueDate: issuedDate,
              currency: String(obj.currency || "NZD").toUpperCase(),
              lineItems: [
                {
                  description: `${String(billing.planName || "Business")} Subscription`,
                  quantity: 1,
                  unitPriceCents: totalCents,
                  totalCents,
                },
              ],
              subtotalCents,
              gstCents,
              totalCents,
              status: "paid",
              source: "stripe",
              stripeInvoiceId,
              ...(typeof obj.hosted_invoice_url === "string"
                ? { hostedInvoiceUrl: obj.hosted_invoice_url }
                : {}),
              ...(typeof obj.invoice_pdf === "string"
                ? { invoicePdfUrl: obj.invoice_pdf }
                : {}),
              paidAt: now,
              paymentMethod: "card",
              createdAt: now,
              updatedAt: now,
            },
            { merge: true },
          );
        }

        await wsRef.update({
          ...(isZeroDollarTrialInvoice ? {} : { lifecycleStatus: "active" }),
          blockReason: null,
          blockClientMessage: null,
          "billing.billingProvider": "stripe",
          "billing.overdueDays": 0,
          ...(isZeroDollarTrialInvoice ? {} : { "billing.lastPaidAt": now }),
          "billing.paymentFailureReason": null,
          ...(periodEndSec > 0
            ? {
                "billing.currentPeriodEnd": periodEndSec * 1000,
                "billing.nextInvoiceDate": formatNzDate(periodEndSec * 1000),
              }
            : {}),
          updatedAt: now,
        });
        await voidSupersededManualInvoices(wsRef, now);

        if (billingEmail && !isZeroDollarTrialInvoice) {
          await dispatchResendEmail({
            workspaceId,
            workspaceName: String(ws.name ?? "Business"),
            to: [billingEmail],
            subject: `Payment Received — ${invoiceNumber}`,
            template: "payment_receipt",
            data: {
              workspaceName: String(ws.name ?? "Business"),
              invoiceNumber,
              amountCents: totalCents,
              paymentMethod: "Stripe Card",
            },
          });
        }
      } else if (event.type === "invoice.payment_failed") {
        const reason =
          typeof obj.last_finalization_error === "object" && obj.last_finalization_error
            ? String((obj.last_finalization_error as { message?: string }).message || "Card payment failed")
            : "Your scheduled card payment could not be processed.";
        const hostedUrl = typeof obj.hosted_invoice_url === "string" ? obj.hosted_invoice_url : "";

        await wsRef.update({
          lifecycleStatus: "past_due",
          "billing.lastPaymentFailedAt": now,
          "billing.paymentFailureReason": reason,
          "billing.overdueDays": Math.max(1, Number(billing.overdueDays ?? 0)),
          updatedAt: now,
        });

        if (billingEmail) {
          await dispatchResendEmail({
            workspaceId,
            workspaceName: String(ws.name ?? "Business"),
            to: [billingEmail],
            subject: `Payment failed — Action needed for ${String(ws.name ?? "your store")}`,
            template: "overdue_warning",
            data: {
              message: `${reason} Please update your card details within ${Number(billing.graceDays ?? 7)} days to keep uninterrupted access.`,
              payUrl: hostedUrl || "https://expenses-tracker-fec08.web.app/#/settings/billing",
            },
          });
        }
      } else if (event.type === "customer.subscription.trial_will_end") {
        if (billingEmail) {
          await dispatchResendEmail({
            workspaceId,
            workspaceName: String(ws.name ?? "Business"),
            to: [billingEmail],
            subject: `3 days left in your free trial — ${String(ws.name ?? "Store")}`,
            template: "trial_reminder",
            data: {
              workspaceName: String(ws.name ?? "Business"),
              daysRemaining: 3,
              planName: String(billing.planName || "Small Shop"),
              monthlyBaseCents: Number(billing.monthlyBaseCents ?? 3300),
            },
          });
        }
      } else if (event.type === "customer.subscription.updated") {
        const status = String(obj.status ?? "");
        const cancelAtPeriodEnd = Boolean(obj.cancel_at_period_end);
        const currentPeriodEnd = Number(obj.current_period_end ?? 0) * 1000;
        const pauseCollection = obj.pause_collection;

        let nextLifecycle = String(ws.lifecycleStatus ?? "active");
        if (pauseCollection) {
          nextLifecycle = "paused";
        } else if (status === "active") {
          nextLifecycle = "active";
        } else if (status === "trialing") {
          nextLifecycle = "trial";
        } else if (status === "past_due" || status === "unpaid") {
          nextLifecycle = "past_due";
        } else if (status === "canceled" || status === "incomplete_expired") {
          nextLifecycle = "read_only";
        }

        const subUpdates: Record<string, unknown> = {
          lifecycleStatus: nextLifecycle,
          "billing.cancelAtPeriodEnd": cancelAtPeriodEnd,
          ...(currentPeriodEnd > 0
            ? {
                "billing.currentPeriodEnd": currentPeriodEnd,
                "billing.nextInvoiceDate": formatNzDate(currentPeriodEnd),
              }
            : {}),
          updatedAt: now,
        };

        if (nextLifecycle === "active") {
          subUpdates["billing.overdueDays"] = 0;
          subUpdates["billing.paymentFailureReason"] = null;
          subUpdates.blockReason = null;
          subUpdates.blockClientMessage = null;
        }

        // Sync plan, pricing, quotas, and Managed AI if the customer switched plans in Stripe Portal.
        const itemsObj = obj.items as
          | { data?: Array<{ price?: { id?: string; recurring?: { interval?: string } } }> }
          | undefined;
        const activePriceId = itemsObj?.data?.[0]?.price?.id;
        if (activePriceId) {
          const cfgSnap = await db.collection("platform").doc("config").get();
          const cfgPlans = (cfgSnap.data()?.pricingPlans ?? []) as StripePlanConfig[];
          const matchedPlan = cfgPlans.find(
            (p) => p.stripeMonthlyPriceId === activePriceId || p.stripeAnnualPriceId === activePriceId,
          );
          if (matchedPlan) {
            const matchedInterval =
              matchedPlan.stripeAnnualPriceId === activePriceId ? "year" : "month";
            const includedAi = Math.max(0, Number(matchedPlan.includedAiRequests ?? 0));
            const annualBaseCents =
              matchedPlan.annualPriceCents ?? matchedPlan.monthlyPriceCents * 10;
            subUpdates["billing.planId"] = matchedPlan.id;
            subUpdates["billing.planName"] = matchedPlan.name;
            subUpdates["billing.billingInterval"] = matchedInterval;
            subUpdates["billing.monthlyBaseCents"] = matchedPlan.monthlyPriceCents;
            subUpdates["billing.annualBaseCents"] = annualBaseCents;
            subUpdates["quotas.maxUsers"] = matchedPlan.maxUsers;
            subUpdates["quotas.maxProducts"] = matchedPlan.maxProducts;
            subUpdates["quotas.maxMonthlyAiRequests"] = includedAi;
            subUpdates["managedAi.enabled"] = includedAi > 0;
            subUpdates["managedAi.monthlyRequestLimit"] = includedAi;
            subUpdates["managedAi.monthlyTokenLimit"] = includedAi * 2000;
          }
        }

        await wsRef.update(subUpdates);
      } else if (event.type === "customer.subscription.deleted") {
        await wsRef.update({
          lifecycleStatus: "read_only",
          "billing.cancelAtPeriodEnd": false,
          "billing.overdueDays": Math.max(1, Number(billing.overdueDays ?? 1)),
          updatedAt: now,
        });
      }

      await eventRef.update({ status: "processed", processedAt: Date.now() });
      res.status(200).json({ received: true });
    } catch (err) {
      // Release the idempotency claim so Stripe's automatic retry can succeed after transient errors.
      await eventRef.delete().catch(() => {});
      const message = err instanceof Error ? err.message : "Webhook processing failed";
      res.status(500).json({ error: message });
    }
  },
);
