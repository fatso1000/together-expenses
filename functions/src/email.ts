/**
 * Transactional email rendering and Resend API delivery with audit logging.
 * Called internally by `functions/src/billing.ts`, `functions/src/stripe.ts`,
 * and `functions/src/provisioning.ts` (not exposed directly to clients).
 * Reads `RESEND_API_KEY`, calls `https://api.resend.com/emails`, and logs to
 * `platform/emailLogs/entries`.
 */
import { getFirestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";

export const RESEND_API_KEY = defineSecret("RESEND_API_KEY");
export const EMAIL_FROM_ADDRESS =
  process.env.EMAIL_FROM_ADDRESS || "Together App <billing@togetherapp.co.nz>";

export type EmailTemplate =
  | "monthly_invoice"
  | "overdue_warning"
  | "store_alert"
  | "team_invite"
  | "payment_receipt"
  | "support_ticket"
  | "trial_reminder"
  | "daily_digest";

export interface DispatchEmailInput {
  workspaceId?: string;
  workspaceName?: string;
  to: string[];
  subject: string;
  template: EmailTemplate;
  data?: Record<string, unknown>;
  sentByUid?: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeEmailUrl(candidate: unknown, fallback: string): string {
  if (typeof candidate !== "string" || !candidate.trim()) return fallback;
  try {
    const parsed = new URL(candidate.trim());
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function formatNzd(cents: unknown): string {
  const num = typeof cents === "number" ? cents : 0;
  return `$${(num / 100).toFixed(2)} NZD`;
}

/**
 * Renders HTML email body for supported billing, invite, alert, and digest templates.
 * Escapes all interpolated dynamic values before embedding them into the email shell.
 */
export function renderEmailHtml(
  template: EmailTemplate,
  subject: string,
  data: Record<string, unknown> = {},
): string {
  let body = "";

  if (template === "monthly_invoice") {
    const inv = (data.invoice ?? {}) as Record<string, unknown>;
    const bank = (data.bank ?? {}) as Record<string, unknown>;
    const lines = Array.isArray(inv.lineItems) ? inv.lineItems : [];
    const rows = lines
      .map((line: Record<string, unknown>) => {
        return `<tr><td style="padding:8px 0;border-bottom:1px solid #e5e7eb;">${escapeHtml(line.description)}</td><td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:600;">${formatNzd(line.totalCents)}</td></tr>`;
      })
      .join("");
    body = `
      <p>Hi ${escapeHtml(inv.workspaceName || "Team")},</p>
      <p>Here is your monthly usage invoice <strong>${escapeHtml(inv.invoiceNumber)}</strong> for period <strong>${escapeHtml(inv.period)}</strong>.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">${rows}</table>
      <p style="font-size:16px;font-weight:700;">Total Due: ${formatNzd(inv.totalCents)} (incl. 15% GST) — Due by ${escapeHtml(inv.dueDate)}</p>
      <div style="background:#f3f4f6;padding:12px 16px;border-radius:8px;margin-top:16px;font-size:13px;">
        <strong>Bank Transfer Details:</strong><br/>
        Account: ${escapeHtml(bank.bankAccountName || "Together Business NZ")}<br/>
        Number: <code>${escapeHtml(bank.bankAccountNumber || "")}</code><br/>
        Reference: <code>${escapeHtml(inv.invoiceNumber || "")}</code>
      </div>
    `;
  } else if (template === "payment_receipt") {
    body = `
      <p>Thank you! We have recorded your payment for <strong>${escapeHtml(data.workspaceName)}</strong>.</p>
      <ul>
        <li><strong>Invoice:</strong> ${escapeHtml(data.invoiceNumber)}</li>
        <li><strong>Amount:</strong> ${formatNzd(data.amountCents)}</li>
        <li><strong>Method:</strong> ${escapeHtml(data.paymentMethod)}</li>
        ${data.paymentReference ? `<li><strong>Reference:</strong> ${escapeHtml(data.paymentReference)}</li>` : ""}
      </ul>
      <p>Your store account is active and up to date.</p>
    `;
  } else if (template === "team_invite") {
    const inviteAppUrl = escapeHtml(
      sanitizeEmailUrl(data.appUrl, "https://expenses-tracker-fec08.web.app"),
    );
    body = `
      <p>You have been invited by <strong>${escapeHtml(data.invitedBy)}</strong> to join <strong>${escapeHtml(data.workspaceName)}</strong> as <strong>${escapeHtml(data.role)}</strong>.</p>
      <p><a href="${inviteAppUrl}" style="display:inline-block;padding:10px 18px;background:#10b981;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Open Together App</a></p>
      <p style="font-size:12px;color:#6b7280;">Sign in or register using this email address to accept your invite.</p>
    `;
  } else if (template === "overdue_warning") {
    const ctaUrl =
      typeof data.payUrl === "string" && data.payUrl.trim()
        ? sanitizeEmailUrl(data.payUrl, "")
        : "";
    body = `
      <p style="color:#b91c1c;font-weight:700;">Payment Overdue Notice</p>
      <p>${escapeHtml(data.message || "Your monthly app usage invoice is overdue. Please arrange payment to avoid temporary read-only mode.")}</p>
      ${ctaUrl ? `<p><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:10px 18px;background:#10b981;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Pay Now Online</a></p>` : ""}
    `;
  } else if (template === "trial_reminder") {
    const daysLeft = typeof data.daysRemaining === "number" ? data.daysRemaining : 0;
    const planName = escapeHtml(data.planName || "Business");
    const priceLabel = formatNzd(data.monthlyBaseCents);
    const appUrl = escapeHtml(
      sanitizeEmailUrl(data.appUrl, "https://expenses-tracker-fec08.web.app/#/settings/billing"),
    );
    body = `
      <p>Hi ${escapeHtml(data.workspaceName || "Team")},</p>
      <p>${
        daysLeft > 0
          ? `Your 30-day free trial has <strong>${daysLeft} day(s)</strong> remaining.`
          : "Your 30-day free trial has ended and your workspace has entered temporary Read-Only grace mode."
      }</p>
      <p>Your selected plan is <strong>${planName}</strong> (${priceLabel}/month incl. GST). Activate your subscription anytime to keep recording sales, expenses, and inventory without interruption.</p>
      <p><a href="${appUrl}" style="display:inline-block;padding:10px 18px;background:#10b981;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Activate Subscription</a></p>
      <p style="font-size:12px;color:#6b7280;">Your records remain safe and exportable at all times.</p>
    `;
  } else if (template === "daily_digest") {
    const lowStock = Array.isArray(data.lowStockItems) ? data.lowStockItems : [];
    const lowStockHtml = lowStock.length
      ? `<ul>${lowStock.map((item: unknown) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
      : "<p>All tracked inventory items are above reorder levels.</p>";
    body = `
      <p>Daily summary for <strong>${escapeHtml(data.workspaceName || "Your Store")}</strong> (${escapeHtml(data.date || "")}):</p>
      <ul>
        <li><strong>Today's Sales:</strong> ${formatNzd(data.todaySalesCents)} (${escapeHtml(data.saleCount ?? 0)} transactions)</li>
        <li><strong>Today's Expenses:</strong> ${formatNzd(data.todayExpensesCents)}</li>
      </ul>
      <p style="font-weight:700;margin-top:16px;">Low-Stock Watchlist</p>
      ${lowStockHtml}
    `;
  } else {
    body = `<p>${escapeHtml(data.message || subject)}</p>`;
  }

  return `<!doctype html>
  <html>
    <body style="font-family:system-ui,-apple-system,sans-serif;color:#111827;line-height:1.5;max-width:600px;margin:0 auto;padding:24px;">
      <h2 style="margin:0 0 16px;color:#065f46;">${escapeHtml(subject)}</h2>
      ${body}
      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;"/>
      <p style="font-size:12px;color:#6b7280;">Sent by Together Business Platform</p>
    </body>
  </html>`;
}

/**
 * Sends an email via the Resend REST API and records the delivery outcome in
 * `platform/emailLogs/entries/{logId}` (visible in Platform Admin email logs).
 */
export async function dispatchResendEmail(
  input: DispatchEmailInput,
): Promise<{ id?: string; status: "sent" | "failed"; error?: string }> {
  const db = getFirestore();
  const apiKey = RESEND_API_KEY.value()?.trim();
  const recipients = [...new Set(input.to.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (!recipients.length) {
    return { status: "failed", error: "No recipients provided." };
  }

  const html = renderEmailHtml(input.template, input.subject, input.data);
  let status: "sent" | "failed" = "sent";
  let providerId: string | undefined;
  let errorMsg: string | undefined;

  if (!apiKey) {
    status = "failed";
    errorMsg = "RESEND_API_KEY is not configured.";
  } else {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          from: EMAIL_FROM_ADDRESS,
          to: recipients,
          subject: input.subject,
          html,
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (!res.ok) {
        status = "failed";
        errorMsg = `Resend HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`;
      } else {
        const parsed = (await res.json()) as { id?: string };
        providerId = parsed.id;
      }
    } catch (err) {
      status = "failed";
      errorMsg = err instanceof Error ? err.message : "Network error sending email";
    }
  }

  const logId = crypto.randomUUID();
  await db.collection("platform").doc("emailLogs").collection("entries").doc(logId).set({
    id: logId,
    workspaceId: input.workspaceId ?? null,
    workspaceName: input.workspaceName ?? null,
    to: recipients,
    subject: input.subject,
    template: input.template,
    status,
    ...(providerId ? { providerId } : {}),
    ...(errorMsg ? { error: errorMsg } : {}),
    ...(input.sentByUid ? { sentByUid: input.sentByUid } : {}),
    createdAt: Date.now(),
  });

  return { id: providerId, status, error: errorMsg };
}
