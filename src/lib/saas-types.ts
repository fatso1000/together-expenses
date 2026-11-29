import type { AppMode, BusinessType } from "@/lib/types";
import type { RegionCode } from "@/lib/regions";

export type PlatformRole = "user" | "platform_owner";

export type StoreRole =
  | "store_owner"
  | "store_admin"
  | "manager"
  | "staff"
  | "viewer";

export type WorkspaceLifecycleStatus =
  | "pending_payment"
  | "trial"
  | "active"
  | "past_due"
  | "read_only"
  | "suspended"
  | "archived";

export type BusinessModePolicy = "open" | "require_payment" | "disabled";

export type InvoiceStatus = "open" | "paid" | "overdue" | "void";

export type StorePermission =
  | "read_ledger"
  | "write_sales"
  | "write_expenses"
  | "write_inventory"
  | "delete_records"
  | "view_reports"
  | "manage_settings"
  | "manage_team"
  | "manage_billing"
  | "use_ai";

export const ROLE_PERMISSIONS: Record<StoreRole, readonly StorePermission[]> = {
  store_owner: [
    "read_ledger",
    "write_sales",
    "write_expenses",
    "write_inventory",
    "delete_records",
    "view_reports",
    "manage_settings",
    "manage_team",
    "manage_billing",
    "use_ai",
  ],
  store_admin: [
    "read_ledger",
    "write_sales",
    "write_expenses",
    "write_inventory",
    "delete_records",
    "view_reports",
    "manage_settings",
    "manage_team",
    "use_ai",
  ],
  manager: [
    "read_ledger",
    "write_sales",
    "write_expenses",
    "write_inventory",
    "view_reports",
    "use_ai",
  ],
  staff: ["read_ledger", "write_sales", "write_expenses", "write_inventory"],
  viewer: ["read_ledger", "view_reports"],
};

export function hasStorePermission(
  role: StoreRole | null | undefined,
  permission: StorePermission,
  isPlatformOwner = false,
): boolean {
  if (isPlatformOwner) return true;
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canAccessRouteForRole(
  path: string,
  role: StoreRole | null | undefined,
  isPlatformOwner = false,
): boolean {
  if (isPlatformOwner) return true;
  if (!role) return true; // Local guest mode without RBAC
  if (path === "/admin") return false;
  if (path === "/settings/billing") {
    return hasStorePermission(role, "manage_billing");
  }
  if (path === "/settings/team") {
    return hasStorePermission(role, "manage_team");
  }
  if (path === "/reports") {
    return hasStorePermission(role, "view_reports");
  }
  if (path === "/chat" || path === "/settings/ai") {
    return hasStorePermission(role, "use_ai");
  }
  if (
    path.startsWith("/settings/") &&
    path !== "/settings/data"
  ) {
    return hasStorePermission(role, "manage_settings");
  }
  return true;
}

export interface BillingPlan {
  id: string;
  name: string;
  tagline: string;
  monthlyPriceCents: number; // NZD ex-GST or inc-GST clearly labeled
  gstIncluded: boolean;
  maxUsers: number;
  maxProducts: number;
  trialDays: number;
  features: string[];
  recommended?: boolean;
  enabled?: boolean;
}

export interface WorkspaceBilling {
  planId: string;
  planName: string;
  monthlyBaseCents: number;
  aiAddonCents: number;
  currency: string;
  billingEmail: string;
  billingCycleDay: number; // 1..28
  trialEndsAt?: number;
  nextInvoiceDate: string; // YYYY-MM-DD
  overdueDays: number;
  graceDays: number;
  lastPaidAt?: number;
}

export interface ManagedAiConfig {
  enabled: boolean;
  provider: "gemini" | "openai" | "claude";
  model: string;
  monthlyRequestLimit: number;
  monthlyTokenLimit: number;
  extraMonthlyFeeCents: number;
  updatedAt?: number;
  updatedBy?: string;
}

export interface AiUsageMonth {
  month: string; // YYYY-MM
  requests: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostCents: number;
  updatedAt: number;
}

export interface WorkspaceQuotas {
  maxUsers: number;
  maxProducts: number;
  maxMonthlyAiRequests: number;
}

export interface WorkspaceStats {
  memberCount: number;
  productCount: number;
  expenseCount: number;
  saleCount: number;
  lastActivityAt: number;
}

export interface WorkspaceNotificationPrefs {
  billingEmails: boolean;
  overdueAlerts: boolean;
  lowStockDigest: boolean;
  systemAlerts: boolean;
  alertEmails: string[];
}

export interface WorkspaceBanner {
  severity: "info" | "warn" | "error";
  message: string;
  expiresAt?: number;
}

export interface WorkspaceDocument {
  id: string;
  name: string;
  mode: AppMode;
  regionCode: RegionCode;
  baseCurrency: string;
  businessType?: BusinessType;
  ownerUid: string;
  ownerEmail: string;
  lifecycleStatus: WorkspaceLifecycleStatus;
  billing: WorkspaceBilling;
  managedAi: ManagedAiConfig;
  quotas: WorkspaceQuotas;
  stats: WorkspaceStats;
  notificationPrefs: WorkspaceNotificationPrefs;
  supportBanner?: WorkspaceBanner | null;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceMember {
  uid: string;
  email: string;
  displayName: string;
  role: StoreRole;
  status: "active" | "disabled";
  invitedBy?: string;
  joinedAt: number;
  updatedAt: number;
}

export interface WorkspaceInvite {
  id: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  role: StoreRole;
  status: "pending" | "accepted" | "revoked" | "expired";
  invitedByUid: string;
  invitedByEmail: string;
  createdAt: number;
  expiresAt: number;
}

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
}

export interface StoreInvoice {
  id: string;
  workspaceId: string;
  workspaceName: string;
  invoiceNumber: string;
  period: string; // YYYY-MM
  issuedDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  currency: string;
  lineItems: InvoiceLineItem[];
  subtotalCents: number;
  gstCents: number;
  totalCents: number;
  status: InvoiceStatus;
  paidAt?: number;
  paymentMethod?: "bank_transfer" | "cash" | "card" | "waived";
  paymentReference?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AuditLogEntry {
  id: string;
  workspaceId: string;
  actorUid: string;
  actorEmail: string;
  impersonatedByUid?: string;
  impersonatedByEmail?: string;
  action: string;
  targetType: string;
  targetId?: string;
  summary: string;
  createdAt: number;
}

export interface EmailLogEntry {
  id: string;
  workspaceId?: string;
  workspaceName?: string;
  to: string[];
  subject: string;
  template:
    | "monthly_invoice"
    | "overdue_warning"
    | "store_alert"
    | "team_invite"
    | "payment_receipt"
    | "support_ticket";
  status: "sent" | "failed" | "queued";
  providerId?: string;
  error?: string;
  sentByUid?: string;
  createdAt: number;
}

export interface SupportTicket {
  id: string;
  workspaceId?: string;
  workspaceName?: string;
  userUid: string;
  userEmail: string;
  subject: string;
  category: "billing" | "technical" | "account" | "feature" | "other";
  message: string;
  status: "open" | "in_progress" | "resolved";
  createdAt: number;
  updatedAt: number;
}

export interface PlatformConfig {
  supportWhatsappNumber: string; // digits only e.g. 64210000000
  supportEmail: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankReferencePrefix: string;
  defaultTrialDays: number;
  defaultGraceDays: number;
  businessModePolicy?: BusinessModePolicy;
  globalAnnouncement?: WorkspaceBanner | null;
  pricingPlans: BillingPlan[];
  updatedAt: number;
}

export interface UserMembershipSummary {
  workspaceId: string;
  workspaceName: string;
  mode: AppMode;
  role: StoreRole;
  lifecycleStatus: WorkspaceLifecycleStatus;
}

export interface UserProfileDocument {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  platformRole: PlatformRole;
  defaultWorkspaceId?: string;
  memberships: Record<string, UserMembershipSummary>;
  createdAt: number;
  lastLoginAt: number;
}

export const DEFAULT_PRICING_PLANS: readonly BillingPlan[] = [
  {
    id: "small-shop",
    name: "Small Shop",
    tagline: "Built for sole traders, cafés, salons & local retail",
    monthlyPriceCents: 2900, // NZD $29.00/mo
    gstIncluded: true,
    maxUsers: 5,
    maxProducts: 500,
    trialDays: 14,
    recommended: true,
    features: [
      "Up to 5 team members with role permissions",
      "Daily Sales, Cash-Up Till & NZ GST reports",
      "Inventory & automatic stock ledger",
      "Cloud sync across devices + offline support",
      "Monthly email alerts & WhatsApp support",
    ],
  },
  {
    id: "medium-business",
    name: "Medium Business",
    tagline: "Higher capacity for busy multi-staff stores & higher volume",
    monthlyPriceCents: 5900, // NZD $59.00/mo
    gstIncluded: true,
    maxUsers: 20,
    maxProducts: 5000,
    trialDays: 14,
    features: [
      "Up to 20 team members & branch switching",
      "High-volume monthly rollups & audit logs",
      "Up to 5,000 tracked products & suppliers",
      "Priority WhatsApp & email support",
      "Custom onboarding & data migration help",
    ],
  },
];

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  supportWhatsappNumber:
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_SUPPORT_WHATSAPP ?? "64210000000",
  supportEmail:
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_SUPPORT_EMAIL ?? "support@togetherapp.co.nz",
  bankAccountName: "Together Business NZ Ltd",
  bankAccountNumber: "06-0000-0000000-00",
  bankReferencePrefix: "TGB",
  defaultTrialDays: 14,
  defaultGraceDays: 7,
  businessModePolicy: "open",
  globalAnnouncement: null,
  pricingPlans: [...DEFAULT_PRICING_PLANS],
  updatedAt: 0,
};

export function buildWhatsappSupportUrl(params: {
  phoneDigits: string;
  workspaceName?: string;
  workspaceId?: string;
  userEmail?: string | null;
  topic?: string;
}): string {
  const digits = params.phoneDigits.replace(/[^\d]/g, "");
  if (!digits) return "";
  const lines = [
    `Hi Together Support${params.topic ? ` (${params.topic})` : ""},`,
    params.workspaceName ? `Store: ${params.workspaceName}` : "",
    params.workspaceId ? `ID: ${params.workspaceId}` : "",
    params.userEmail ? `Account: ${params.userEmail}` : "",
    "I need help with:",
  ].filter(Boolean);
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function isWorkspaceHardBlocked(
  status: WorkspaceLifecycleStatus | undefined,
): boolean {
  return (
    status === "pending_payment" ||
    status === "suspended" ||
    status === "archived"
  );
}

export function isWorkspaceWriteBlocked(
  status: WorkspaceLifecycleStatus | undefined,
): boolean {
  return (
    status === "pending_payment" ||
    status === "read_only" ||
    status === "suspended" ||
    status === "archived"
  );
}

export function resolveInitialBusinessLifecycle(
  policy: BusinessModePolicy | undefined,
  trialDays: number,
): WorkspaceLifecycleStatus {
  if (policy === "require_payment") {
    return "pending_payment";
  }
  return trialDays > 0 ? "trial" : "active";
}
