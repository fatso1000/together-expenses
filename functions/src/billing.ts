import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { dispatchResendEmail, RESEND_API_KEY, type EmailTemplate } from "./email.js";

function assertPlatformOwner(auth?: { token: Record<string, unknown> }): void {
  if (
    !auth ||
    (auth.token.platformOwner !== true && auth.token.platformRole !== "platform_owner")
  ) {
    throw new HttpsError("permission-denied", "Platform Owner authorization required.");
  }
}

export const sendStoreEmail = onCall(
  {
    region: "australia-southeast1",
    secrets: [RESEND_API_KEY],
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in required.");
    }
    const { workspaceId, to, subject, template, data } = request.data as {
      workspaceId?: string;
      to: string[];
      subject: string;
      template: EmailTemplate;
      data?: Record<string, unknown>;
    };

    const isOwner =
      request.auth.token.platformOwner === true ||
      request.auth.token.platformRole === "platform_owner";

    if (!isOwner) {
      // Non-owners may only dispatch team_invite emails for a store they administer
      if (template !== "team_invite" || !workspaceId) {
        throw new HttpsError("permission-denied", "Only Platform Owner can send this email template.");
      }
      const memberSnap = await getFirestore()
        .collection("workspaces")
        .doc(workspaceId)
        .collection("members")
        .doc(request.auth.uid)
        .get();
      const role = memberSnap.data()?.role;
      if (!memberSnap.exists || !["store_owner", "store_admin"].includes(String(role))) {
        throw new HttpsError("permission-denied", "Store Admin or Owner role required.");
      }
    }

    return dispatchResendEmail({
      workspaceId,
      to,
      subject,
      template,
      data,
      sentByUid: request.auth.uid,
    });
  },
);

export const submitSupportTicket = onCall(
  {
    region: "australia-southeast1",
    secrets: [RESEND_API_KEY],
  },
  async (request) => {
    const db = getFirestore();
    const { workspaceId, workspaceName, userEmail, subject, category, message } =
      request.data as {
        workspaceId?: string;
        workspaceName?: string;
        userEmail: string;
        subject: string;
        category: string;
        message: string;
      };

    if (!subject?.trim() || !message?.trim()) {
      throw new HttpsError("invalid-argument", "Subject and message are required.");
    }

    const now = Date.now();
    const id = crypto.randomUUID();
    const ticket = {
      id,
      workspaceId: workspaceId ?? null,
      workspaceName: workspaceName ?? null,
      userUid: request.auth?.uid ?? "guest",
      userEmail: (userEmail || request.auth?.token.email || "guest@local").trim(),
      subject: subject.trim(),
      category: category || "other",
      message: message.trim(),
      status: "open",
      createdAt: now,
      updatedAt: now,
    };

    await db.collection("platform").doc("supportTickets").collection("entries").doc(id).set(ticket);

    const cfgSnap = await db.collection("platform").doc("config").get();
    const supportEmail =
      String(cfgSnap.data()?.supportEmail ?? "") || "support@togetherapp.co.nz";

    await dispatchResendEmail({
      workspaceId,
      workspaceName,
      to: [supportEmail],
      subject: `[Support · ${ticket.category}] ${ticket.subject}`,
      template: "support_ticket",
      data: {
        message: `From: ${ticket.userEmail} | Store: ${workspaceName ?? "N/A"} (${workspaceId ?? "N/A"})\n\n${ticket.message}`,
      },
      sentByUid: request.auth?.uid,
    });

    return { ok: true, id };
  },
);

export const adminAssignUserToStore = onCall(
  {
    region: "australia-southeast1",
    secrets: [RESEND_API_KEY],
  },
  async (request) => {
    assertPlatformOwner(request.auth);
    const { workspaceId, email, role } = request.data as {
      workspaceId: string;
      email: string;
      role: string;
    };

    if (!workspaceId || !email?.trim() || !role) {
      throw new HttpsError("invalid-argument", "workspaceId, email, and role are required.");
    }

    const db = getFirestore();
    const normalizedEmail = email.trim().toLowerCase();
    const wsRef = db.collection("workspaces").doc(workspaceId);
    const wsSnap = await wsRef.get();
    if (!wsSnap.exists) {
      throw new HttpsError("not-found", "Workspace not found.");
    }
    const ws = wsSnap.data() as Record<string, unknown>;
    const now = Date.now();

    try {
      const fbUser = await getAuth().getUserByEmail(normalizedEmail);
      const batch = db.batch();
      batch.set(wsRef.collection("members").doc(fbUser.uid), {
        uid: fbUser.uid,
        email: normalizedEmail,
        displayName: fbUser.displayName || normalizedEmail.split("@")[0],
        role,
        status: "active",
        invitedBy: request.auth?.uid,
        joinedAt: now,
        updatedAt: now,
      });
      batch.set(
        db.collection("users").doc(fbUser.uid),
        {
          memberships: {
            [workspaceId]: {
              workspaceId,
              workspaceName: String(ws.name ?? "Store"),
              mode: String(ws.mode ?? "business"),
              role,
              lifecycleStatus: String(ws.lifecycleStatus ?? "active"),
            },
          },
          lastLoginAt: now,
        },
        { merge: true },
      );
      await batch.commit();
      return { assigned: true, uid: fbUser.uid };
    } catch {
      // User has not registered yet: create pending invite & send invite email
      const inviteId = crypto.randomUUID();
      await wsRef.collection("invites").doc(inviteId).set({
        id: inviteId,
        workspaceId,
        workspaceName: String(ws.name ?? "Store"),
        email: normalizedEmail,
        role,
        status: "pending",
        invitedByUid: request.auth?.uid ?? "platform_owner",
        invitedByEmail: String(request.auth?.token.email ?? "owner"),
        createdAt: now,
        expiresAt: now + 7 * 24 * 60 * 60 * 1000,
      });
      await dispatchResendEmail({
        workspaceId,
        workspaceName: String(ws.name ?? "Store"),
        to: [normalizedEmail],
        subject: `You've been assigned to ${String(ws.name ?? "Store")}`,
        template: "team_invite",
        data: {
          workspaceName: String(ws.name ?? "Store"),
          role,
          invitedBy: "Platform Administrator",
        },
        sentByUid: request.auth?.uid,
      });
      return { assigned: false, invited: true, inviteId };
    }
  },
);

/**
 * Returns YYYY-MM-DD in Pacific/Auckland timezone so NZ billing & reminders
 * fire on the exact local NZ business date rather than UTC.
 */
function nzTodayDateString(nowMs = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Pacific/Auckland",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(nowMs));
}

/**
 * Daily billing, 30-day trial expiry & grace-period automation (08:00 NZST).
 * - Sends 30-day trial reminders at 7 days, 3 days, and 1 day remaining
 * - Transitions expired trials without active Stripe subscription into `read_only` (7-day grace)
 * - Escalates unpaid `read_only` workspaces past grace period into `suspended` hard-block
 * - Generates monthly invoices for manual-billing workspaces whose nextInvoiceDate <= today
 * - Marks open invoices past dueDate as overdue & increments workspace overdueDays
 */
export const dailyBillingAutomation = onSchedule(
  {
    schedule: "0 8 * * *",
    timeZone: "Pacific/Auckland",
    region: "australia-southeast1",
    secrets: [RESEND_API_KEY],
  },
  async () => {
    const db = getFirestore();
    const now = Date.now();
    const todayStr = nzTodayDateString(now);
    const currentPeriod = todayStr.slice(0, 7);

    const cfgSnap = await db.collection("platform").doc("config").get();
    const platformConfig = cfgSnap.data() ?? {};

    const wsSnap = await db
      .collection("workspaces")
      .where("mode", "==", "business")
      .get();

    for (const wsDoc of wsSnap.docs) {
      const ws = wsDoc.data() as Record<string, unknown>;
      const status = String(ws.lifecycleStatus ?? "active");
      if (
        status === "pending_payment" ||
        status === "archived" ||
        status === "suspended" ||
        status === "paused" ||
        status === "complimentary"
      ) {
        continue;
      }

      const billing = (ws.billing ?? {}) as Record<string, unknown>;
      const managedAi = (ws.managedAi ?? {}) as Record<string, unknown>;
      const prefs = (ws.notificationPrefs ?? {}) as Record<string, unknown>;
      const billingEmail = String(billing.billingEmail || ws.ownerEmail || "");
      const billingProvider = String(billing.billingProvider || "manual");
      const nextInvoiceDate = String(billing.nextInvoiceDate || "");
      const graceDays = Number(billing.graceDays ?? platformConfig.defaultGraceDays ?? 7);

      // 0. Handle 30-day free trial countdown & automatic expiry enforcement
      if (status === "trial") {
        const trialEndsAt = Number(billing.trialEndsAt ?? 0);
        if (trialEndsAt > 0) {
          const daysRemaining = Math.ceil((trialEndsAt - now) / (1000 * 60 * 60 * 24));
          if (daysRemaining <= 0) {
            if (billingProvider === "stripe" && billing.stripeSubscriptionId) {
              // Stripe subscription handles automatic renewal via webhook
              continue;
            }
            await wsDoc.ref.update({
              lifecycleStatus: "read_only",
              "billing.overdueDays": 1,
              updatedAt: now,
            });
            if (billingEmail && prefs.billingEmails !== false) {
              await dispatchResendEmail({
                workspaceId: wsDoc.id,
                workspaceName: String(ws.name ?? "Business"),
                to: [billingEmail],
                subject: `Your 30-day free trial has ended — ${String(ws.name ?? "Store")}`,
                template: "trial_reminder",
                data: {
                  workspaceName: String(ws.name ?? "Business"),
                  daysRemaining: 0,
                  planName: String(billing.planName || "Small Shop"),
                  monthlyBaseCents: Number(billing.monthlyBaseCents ?? 3300),
                },
              });
            }
            continue;
          }

          if (
            billingEmail &&
            prefs.billingEmails !== false &&
            [7, 3, 1].includes(daysRemaining)
          ) {
            await dispatchResendEmail({
              workspaceId: wsDoc.id,
              workspaceName: String(ws.name ?? "Business"),
              to: [billingEmail],
              subject: `${daysRemaining} day(s) left in your 30-day free trial — ${String(ws.name ?? "Store")}`,
              template: "trial_reminder",
              data: {
                workspaceName: String(ws.name ?? "Business"),
                daysRemaining,
                planName: String(billing.planName || "Small Shop"),
                monthlyBaseCents: Number(billing.monthlyBaseCents ?? 3300),
              },
            });
          }
        }
        continue;
      }

      // 1. Issue due monthly invoice (only for manual-billing workspaces; Stripe issues its own)
      if (
        billingProvider !== "stripe" &&
        nextInvoiceDate &&
        nextInvoiceDate <= todayStr
      ) {
        const baseCents = Number(billing.monthlyBaseCents ?? 3300);
        const aiCents = managedAi.enabled ? Number(managedAi.extraMonthlyFeeCents ?? 0) : 0;
        const totalCents = baseCents + aiCents;
        const gstCents = Math.round((totalCents * 15) / 115);
        const subtotalCents = totalCents - gstCents;
        const dueDate = nzTodayDateString(now + 7 * 24 * 60 * 60 * 1000);
        const nextMonth = new Date(now);
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        const nextCycleDate = nzTodayDateString(nextMonth.getTime());

        const invoice = {
          id: crypto.randomUUID(),
          workspaceId: wsDoc.id,
          workspaceName: String(ws.name ?? "Business"),
          invoiceNumber: `INV-${currentPeriod.replace("-", "")}-${Math.floor(1000 + Math.random() * 9000)}`,
          period: currentPeriod,
          issuedDate: todayStr,
          dueDate,
          currency: String(billing.currency || "NZD"),
          lineItems: [
            {
              description: `${String(billing.planName || "Small Shop")} Monthly Subscription (${currentPeriod})`,
              quantity: 1,
              unitPriceCents: baseCents,
              totalCents: baseCents,
            },
            ...(aiCents > 0
              ? [
                  {
                    description: `Managed AI Add-On (${String(managedAi.model || "AI")})`,
                    quantity: 1,
                    unitPriceCents: aiCents,
                    totalCents: aiCents,
                  },
                ]
              : []),
          ],
          subtotalCents,
          gstCents,
          totalCents,
          status: "open",
          source: "manual",
          createdAt: now,
          updatedAt: now,
        };

        await wsDoc.ref.collection("invoices").doc(invoice.id).set(invoice);
        await wsDoc.ref.update({
          "billing.nextInvoiceDate": nextCycleDate,
          updatedAt: now,
        });

        if (billingEmail && prefs.billingEmails !== false) {
          await dispatchResendEmail({
            workspaceId: wsDoc.id,
            workspaceName: invoice.workspaceName,
            to: [billingEmail],
            subject: `Invoice ${invoice.invoiceNumber} — ${invoice.workspaceName}`,
            template: "monthly_invoice",
            data: { invoice, bank: platformConfig },
          });
        }
      }

      // 2. Check open/overdue invoices & grace period escalation (past_due -> read_only -> suspended)
      const openSnap = await wsDoc.ref
        .collection("invoices")
        .where("status", "in", ["open", "overdue"])
        .get();

      let maxOverdueDays = Number(billing.overdueDays ?? 0);
      let foundOverdueInvoice = false;
      for (const invDoc of openSnap.docs) {
        const inv = invDoc.data() as { dueDate?: string; status?: string };
        if (inv.dueDate && inv.dueDate < todayStr) {
          foundOverdueInvoice = true;
          const days = Math.max(
            1,
            Math.floor(
              (Date.parse(`${todayStr}T00:00:00Z`) - Date.parse(`${inv.dueDate}T00:00:00Z`)) /
                (1000 * 60 * 60 * 24),
            ),
          );
          if (days > maxOverdueDays) maxOverdueDays = days;
          if (inv.status !== "overdue") {
            await invDoc.ref.update({ status: "overdue", updatedAt: now });
          }
        }
      }

      // Increment overdueDays for workspaces already in read_only grace after trial expiry
      if (!foundOverdueInvoice && status === "read_only" && maxOverdueDays > 0) {
        maxOverdueDays += 1;
      }

      if (maxOverdueDays > 0 && (foundOverdueInvoice || status === "read_only" || status === "past_due")) {
        let nextStatus: string = "past_due";
        if (maxOverdueDays > graceDays * 2) {
          nextStatus = "suspended";
        } else if (maxOverdueDays > graceDays || status === "read_only") {
          nextStatus = "read_only";
        }

        await wsDoc.ref.update({
          lifecycleStatus: nextStatus,
          "billing.overdueDays": maxOverdueDays,
          ...(nextStatus === "suspended"
            ? {
                blockReason: "Unpaid subscription past grace period",
                blockClientMessage:
                  "Your account was paused after the grace period ended. Activate your subscription online to unlock immediately—all your records remain safe.",
              }
            : {}),
          updatedAt: now,
        });

        if (
          billingEmail &&
          prefs.overdueAlerts !== false &&
          [3, 7, 14].includes(maxOverdueDays)
        ) {
          await dispatchResendEmail({
            workspaceId: wsDoc.id,
            workspaceName: String(ws.name ?? "Business"),
            to: [billingEmail],
            subject: `Action Required: Account ${maxOverdueDays} days overdue — ${String(ws.name ?? "Store")}`,
            template: "overdue_warning",
            data: {
              message:
                nextStatus === "suspended"
                  ? `Your account is ${maxOverdueDays} days overdue and has been paused. Activate your plan online to unlock instantly.`
                  : nextStatus === "read_only"
                    ? `Your account is ${maxOverdueDays} days overdue and has entered temporary Read-Only mode. All data is safe; settle your balance to restore full editing.`
                    : `Your monthly balance is ${maxOverdueDays} days overdue. Please pay within ${Math.max(0, graceDays - maxOverdueDays)} day(s) to avoid Read-Only mode.`,
              payUrl: "https://expenses-tracker-fec08.web.app/#/settings/billing",
            },
          });
        }
      }
    }
  },
);

/**
 * Daily 20:00 NZST Owner Summary & Low-Stock Digest email for active business stores
 * that have opted into `notificationPrefs.lowStockDigest`.
 */
export const dailyLowStockAndOwnerDigest = onSchedule(
  {
    schedule: "0 20 * * *",
    timeZone: "Pacific/Auckland",
    region: "australia-southeast1",
    secrets: [RESEND_API_KEY],
  },
  async () => {
    const db = getFirestore();
    const todayStr = nzTodayDateString();
    const wsSnap = await db
      .collection("workspaces")
      .where("mode", "==", "business")
      .where("lifecycleStatus", "in", ["active", "trial", "complimentary"])
      .get();

    for (const wsDoc of wsSnap.docs) {
      const ws = wsDoc.data() as Record<string, unknown>;
      const prefs = (ws.notificationPrefs ?? {}) as Record<string, unknown>;
      const features = (ws.featureFlags ?? {}) as Record<string, unknown>;
      if (prefs.lowStockDigest === false && !features.dailyOwnerDigest) continue;

      const recipients = [
        String(ws.ownerEmail || ""),
        ...(Array.isArray(prefs.alertEmails) ? prefs.alertEmails.map(String) : []),
      ].filter(Boolean);
      if (!recipients.length) continue;

      const [salesSnap, expensesSnap, productsSnap] = await Promise.all([
        wsDoc.ref.collection("sales").where("date", "==", todayStr).get(),
        wsDoc.ref.collection("expenses").where("date", "==", todayStr).get(),
        wsDoc.ref.collection("products").where("trackStock", "==", true).get(),
      ]);

      const todaySalesCents = salesSnap.docs.reduce(
        (sum, d) => sum + Number(d.data().amount ?? 0),
        0,
      );
      const todayExpensesCents = expensesSnap.docs.reduce(
        (sum, d) => sum + Number(d.data().amount ?? 0),
        0,
      );
      const lowStockItems = productsSnap.docs
        .map((d) => d.data() as { title?: string; stockQuantity?: number; reorderLevel?: number; unit?: string })
        .filter((p) => Number(p.stockQuantity ?? 0) <= Number(p.reorderLevel ?? 0))
        .slice(0, 15)
        .map((p) => `${p.title || "Item"} — ${p.stockQuantity ?? 0} ${p.unit || "each"} left (reorder at ${p.reorderLevel ?? 0})`);

      // Only send if there was sales/expense activity or low stock alerts
      if (!salesSnap.size && !expensesSnap.size && !lowStockItems.length) continue;

      await dispatchResendEmail({
        workspaceId: wsDoc.id,
        workspaceName: String(ws.name ?? "Store"),
        to: [...new Set(recipients)],
        subject: `Daily Summary (${todayStr}) — ${String(ws.name ?? "Store")}`,
        template: "daily_digest",
        data: {
          workspaceName: String(ws.name ?? "Store"),
          date: todayStr,
          todaySalesCents,
          todayExpensesCents,
          saleCount: salesSnap.size,
          lowStockItems,
        },
      });
    }
  },
);
