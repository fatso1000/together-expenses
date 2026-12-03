/**
 * Firebase Cloud Functions v2 entrypoint (`australia-southeast1`).
 * Initializes the Admin SDK and re-exports all callables, webhooks, Firestore
 * triggers, and NZT cron jobs invoked by `src/stores/workspace.ts`,
 * `src/lib/ai-provider.ts`, Stripe, Firestore, and Cloud Scheduler.
 */
import { initializeApp } from "firebase-admin/app";

initializeApp();

export { managedAiGenerate } from "./managed-ai.js";
export {
  sendStoreEmail,
  submitSupportTicket,
  adminAssignUserToStore,
  dailyBillingAutomation,
  dailyLowStockAndOwnerDigest,
} from "./billing.js";
export { onSaleWrite, onExpenseWrite } from "./rollups.js";
export {
  createStripeCheckoutSession,
  createStripePortalSession,
  stripeWebhook,
  adminGeneratePaymentLink,
  adminManageStripeSubscription,
} from "./stripe.js";
export {
  provisionBusinessWorkspace,
  adminCreateClientWorkspace,
  adminTransferOwnership,
} from "./provisioning.js";
export { onWorkspaceUpdated, onMemberWritten } from "./workspace-triggers.js";
