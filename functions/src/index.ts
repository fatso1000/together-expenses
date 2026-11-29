import { initializeApp } from "firebase-admin/app";

initializeApp();

export { managedAiGenerate } from "./managed-ai.js";
export {
  sendStoreEmail,
  submitSupportTicket,
  adminAssignUserToStore,
  dailyBillingAutomation,
} from "./billing.js";
export { onSaleWrite, onExpenseWrite } from "./rollups.js";
