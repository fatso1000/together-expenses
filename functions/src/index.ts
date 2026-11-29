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
export { onWorkspaceUpdated } from "./workspace-triggers.js";
