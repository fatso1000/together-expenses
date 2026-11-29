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
          [`memberships.${workspaceId}`]: {
            workspaceId,
            workspaceName: String(ws.name ?? "Store"),
            mode: String(ws.mode ?? "business"),
            role,
            lifecycleStatus: String(ws.lifecycleStatus ?? "active"),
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
 * Daily billing & grace-period automation (08:00 NZST).
 * - Generates monthly invoices for business workspaces whose nextInvoiceDate <= today
 * - Marks open invoices past dueDate as overdue & increments workspace overdueDays
 * - Sends reminder emails on overdue Days 3, 7, and 14
 * - Transitions stores exceeding graceDays into `read_only` soft-lock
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
    const todayStr = new Date().toISOString().slice(0, 10);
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
        status === "suspended"
      ) {
        continue;
      }

      const billing = (ws.billing ?? {}) as Record<string, unknown>;
      const managedAi = (ws.managedAi ?? {}) as Record<string, unknown>;
      const prefs = (ws.notificationPrefs ?? {}) as Record<string, unknown>;
      const billingEmail = String(billing.billingEmail || ws.ownerEmail || "");
      const nextInvoiceDate = String(billing.nextInvoiceDate || "");

      // 1. Issue due monthly invoice
      if (nextInvoiceDate && nextInvoiceDate <= todayStr) {
        const baseCents = Number(billing.monthlyBaseCents ?? 2900);
        const aiCents = managedAi.enabled ? Number(managedAi.extraMonthlyFeeCents ?? 0) : 0;
        const totalCents = baseCents + aiCents;
        const gstCents = Math.round((totalCents * 15) / 115);
        const subtotalCents = totalCents - gstCents;
        const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);
        const nextMonth = new Date();
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        const nextCycleDate = nextMonth.toISOString().slice(0, 10);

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
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        await wsDoc.ref.collection("invoices").doc(invoice.id).set(invoice);
        await wsDoc.ref.update({
          lifecycleStatus: status === "trial" ? "active" : status,
          "billing.nextInvoiceDate": nextCycleDate,
          updatedAt: Date.now(),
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

      // 2. Check open/overdue invoices & grace period enforcement
      const openSnap = await wsDoc.ref
        .collection("invoices")
        .where("status", "in", ["open", "overdue"])
        .get();

      let maxOverdueDays = 0;
      for (const invDoc of openSnap.docs) {
        const inv = invDoc.data() as { dueDate?: string; status?: string };
        if (inv.dueDate && inv.dueDate < todayStr) {
          const days = Math.max(
            1,
            Math.floor(
              (Date.parse(`${todayStr}T00:00:00Z`) - Date.parse(`${inv.dueDate}T00:00:00Z`)) /
                (1000 * 60 * 60 * 24),
            ),
          );
          if (days > maxOverdueDays) maxOverdueDays = days;
          if (inv.status !== "overdue") {
            await invDoc.ref.update({ status: "overdue", updatedAt: Date.now() });
          }
        }
      }

      if (maxOverdueDays > 0) {
        const graceDays = Number(billing.graceDays ?? 7);
        const nextStatus = maxOverdueDays > graceDays ? "read_only" : "past_due";
        await wsDoc.ref.update({
          lifecycleStatus: nextStatus,
          "billing.overdueDays": maxOverdueDays,
          updatedAt: Date.now(),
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
            subject: `Action Required: Invoice ${maxOverdueDays} days overdue — ${String(ws.name ?? "Store")}`,
            template: "overdue_warning",
            data: {
              message:
                nextStatus === "read_only"
                  ? `Your account is ${maxOverdueDays} days overdue and has entered temporary Read-Only mode. All data is safe; settle your open invoice to restore full editing.`
                  : `Your monthly invoice is ${maxOverdueDays} days overdue. Please pay within ${Math.max(0, graceDays - maxOverdueDays)} day(s) to avoid Read-Only mode.`,
            },
          });
        }
      }
    }
  },
);
