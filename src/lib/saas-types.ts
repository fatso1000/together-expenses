/**
 * Multi-tenant SaaS types, store RBAC permissions, workspace lifecycle rules,
 * NZD pricing plans, and support/billing helpers.
 *
 * Connected to:
 * - Used by `src/stores/workspace.ts`, `src/lib/workspace-cloud.ts`, and `src/router/index.ts`.
 * - Lifecycle & permission invariants must stay aligned with `firestore.rules`
 *   and `functions/src/{provisioning,billing,stripe}.ts`.
 */
import type { AppMode, BusinessSize, BusinessType } from "@/lib/types";
import type { RegionCode } from "@/lib/regions";

export const TRIAL_TERMS_VERSION = "2026-11-v1";
export const DEFAULT_TRIAL_DAYS = 30;
export const DEFAULT_GRACE_DAYS = 7;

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
  | "paused"
  | "complimentary"
  | "suspended"
  | "archived";

export type BillingProvider = "stripe" | "manual" | "complimentary";
export type BillingInterval = "month" | "year";

export type BusinessModePolicy = "open" | "require_payment" | "disabled";

export type InvoiceStatus = "open" | "paid" | "overdue" | "void";

export interface WorkspaceFeatureFlags {
  quickPos: boolean;
  customerInvoicing: boolean;
  inventoryTracking: boolean;
  staffPinMode: boolean;
  receiptOcr: boolean;
  dailyOwnerDigest: boolean;
}

export const DEFAULT_WORKSPACE_FEATURES: WorkspaceFeatureFlags = {
  quickPos: true,
  customerInvoicing: true,
  inventoryTracking: true,
  staffPinMode: false,
  receiptOcr: true,
  dailyOwnerDigest: false,
};

export interface BusinessSizeOption {
  id: BusinessSize;
  planId: string;
  labelKey: string;
  teamRangeKey: string;
  descKey: string;
  recommended?: boolean;
}

export const BUSINESS_SIZE_OPTIONS: readonly BusinessSizeOption[] = [
  {
    id: "solo",
    planId: "solo",
    labelKey: "business.sizes.solo.label",
    teamRangeKey: "business.sizes.solo.team",
    descKey: "business.sizes.solo.desc",
  },
  {
    id: "small",
    planId: "small-shop",
    labelKey: "business.sizes.small.label",
    teamRangeKey: "business.sizes.small.team",
    descKey: "business.sizes.small.desc",
    recommended: true,
  },
  {
    id: "medium",
    planId: "growth-shop",
    labelKey: "business.sizes.medium.label",
    teamRangeKey: "business.sizes.medium.team",
    descKey: "business.sizes.medium.desc",
  },
  {
    id: "multi_site",
    planId: "multi-site",
    labelKey: "business.sizes.multi_site.label",
    teamRangeKey: "business.sizes.multi_site.team",
    descKey: "business.sizes.multi_site.desc",
  },
];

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

// Role capability matrix enforced in UI/router; mirrored server-side by `firestore.rules`.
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
  // Strip query strings and trailing slashes so `/settings/billing/` cannot bypass RBAC.
  const cleanPath = path.split("?")[0].replace(/\/+$/, "") || "/";
  if (cleanPath === "/admin") return false;
  if (cleanPath === "/settings/billing") {
    return hasStorePermission(role, "manage_billing");
  }
  if (cleanPath === "/settings/team") {
    return hasStorePermission(role, "manage_team");
  }
  if (cleanPath === "/reports") {
    return hasStorePermission(role, "view_reports");
  }
  if (cleanPath === "/chat" || cleanPath === "/settings/ai") {
    return hasStorePermission(role, "use_ai");
  }
  if (
    cleanPath.startsWith("/settings/") &&
    cleanPath !== "/settings/data"
  ) {
    return hasStorePermission(role, "manage_settings");
  }
  return true;
}

export interface BillingPlan {
  id: string;
  name: string;
  tagline: string;
  businessSize?: BusinessSize;
  monthlyPriceCents: number; // NZD incl. GST
  annualPriceCents?: number; // NZD incl. GST (typically 10x monthly = 2 months free)
  gstIncluded: boolean;
  maxUsers: number;
  maxProducts: number;
  includedAiRequests?: number;
  trialDays: number;
  stripeMonthlyPriceId?: string;
  stripeAnnualPriceId?: string;
  defaultFeatures?: Partial<WorkspaceFeatureFlags>;
  features: string[];
  recommended?: boolean;
  enabled?: boolean;
}

export interface WorkspaceBilling {
  planId: string;
  planName: string;
  billingProvider?: BillingProvider;
  billingInterval?: BillingInterval;
  monthlyBaseCents: number;
  annualBaseCents?: number;
  aiAddonCents: number;
  currency: string;
  billingEmail: string;
  billingCycleDay: number; // 1..28
  trialEndsAt?: number;
  trialExtendedCount?: number;
  trialTermsAcceptedAt?: number;
  trialTermsVersion?: string;
  nextInvoiceDate: string; // YYYY-MM-DD
  currentPeriodEnd?: number;
  cancelAtPeriodEnd?: boolean;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripePriceId?: string;
  lastPaymentFailedAt?: number;
  paymentFailureReason?: string;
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
  businessSize?: BusinessSize;
  ownerUid: string;
  ownerEmail: string;
  lifecycleStatus: WorkspaceLifecycleStatus;
  blockReason?: string | null;
  blockClientMessage?: string | null;
  allowExportWhileBlocked?: boolean;
  featureFlags?: Partial<WorkspaceFeatureFlags>;
  billing: WorkspaceBilling;
  managedAi: ManagedAiConfig;
  quotas: WorkspaceQuotas;
  stats: WorkspaceStats;
  notificationPrefs: WorkspaceNotificationPrefs;
  supportBanner?: WorkspaceBanner | null;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceAdminNote {
  workspaceId: string;
  notes: string;
  leadSource?: string;
  onboardingChecklist?: string;
  updatedAt: number;
  updatedByUid?: string;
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
  source?: "stripe" | "manual";
  stripeInvoiceId?: string;
  hostedInvoiceUrl?: string;
  invoicePdfUrl?: string;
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
    | "support_ticket"
    | "trial_reminder"
    | "daily_digest";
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
    id: "solo",
    name: "Solo",
    tagline: "Sole traders, barbers, mobile trades, food trucks & market stalls",
    businessSize: "solo",
    monthlyPriceCents: 1900, // NZD $19.00/mo incl. GST
    annualPriceCents: 19000, // NZD $190.00/yr (2 months free)
    gstIncluded: true,
    maxUsers: 2,
    maxProducts: 250,
    includedAiRequests: 0,
    trialDays: DEFAULT_TRIAL_DAYS,
    defaultFeatures: {
      quickPos: true,
      customerInvoicing: true,
      inventoryTracking: true,
      staffPinMode: false,
      receiptOcr: true,
      dailyOwnerDigest: false,
    },
    features: [
      "Up to 2 team members & 250 catalog items",
      "Quick Sales, Cash-Up Till & NZ 15% GST reports",
      "Cloud sync across devices + offline PWA support",
      "30-day free trial · Cancel or export anytime",
    ],
  },
  {
    id: "small-shop",
    name: "Small Shop",
    tagline: "Cafés, bakeries, salons, retail boutiques & local dairies",
    businessSize: "small",
    monthlyPriceCents: 3300, // NZD $33.00/mo incl. GST
    annualPriceCents: 33000, // NZD $330.00/yr (2 months free)
    gstIncluded: true,
    maxUsers: 5,
    maxProducts: 1000,
    includedAiRequests: 300,
    trialDays: DEFAULT_TRIAL_DAYS,
    recommended: true,
    defaultFeatures: {
      quickPos: true,
      customerInvoicing: true,
      inventoryTracking: true,
      staffPinMode: true,
      receiptOcr: true,
      dailyOwnerDigest: false,
    },
    features: [
      "Up to 5 team members with role permissions",
      "Up to 1,000 products with automatic stock ledger",
      "Managed AI Advisor included (300 requests/mo)",
      "Daily Cash-Up Till, NZ GST & WhatsApp receipts",
      "Priority WhatsApp & email support",
    ],
  },
  {
    id: "growth-shop",
    name: "Growth Shop",
    tagline: "Busy hospitality, larger retail, workshops & multi-staff teams",
    businessSize: "medium",
    monthlyPriceCents: 5900, // NZD $59.00/mo incl. GST
    annualPriceCents: 59000, // NZD $590.00/yr (2 months free)
    gstIncluded: true,
    maxUsers: 15,
    maxProducts: 3500,
    includedAiRequests: 1000,
    trialDays: DEFAULT_TRIAL_DAYS,
    defaultFeatures: {
      quickPos: true,
      customerInvoicing: true,
      inventoryTracking: true,
      staffPinMode: true,
      receiptOcr: true,
      dailyOwnerDigest: true,
    },
    features: [
      "Up to 15 team members & full audit logs",
      "Up to 3,500 tracked products & CSV bulk import",
      "Managed AI Advisor included (1,000 requests/mo)",
      "Daily owner digest & automatic low-stock alerts",
      "Priority WhatsApp & onboarding support",
    ],
  },
  {
    id: "multi-site",
    name: "Multi-Site Pro",
    tagline: "Multi-branch shops, franchises & high-volume local retail",
    businessSize: "multi_site",
    monthlyPriceCents: 9900, // NZD $99.00/mo incl. GST
    annualPriceCents: 99000, // NZD $990.00/yr (2 months free)
    gstIncluded: true,
    maxUsers: 30,
    maxProducts: 15000,
    includedAiRequests: 2500,
    trialDays: DEFAULT_TRIAL_DAYS,
    defaultFeatures: {
      quickPos: true,
      customerInvoicing: true,
      inventoryTracking: true,
      staffPinMode: true,
      receiptOcr: true,
      dailyOwnerDigest: true,
    },
    features: [
      "Up to 30 team members & multi-branch switching",
      "Up to 15,000 products & high-volume monthly rollups",
      "Managed AI Pro included (2,500 requests/mo)",
      "Dedicated WhatsApp support & custom data migration",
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
  defaultTrialDays: DEFAULT_TRIAL_DAYS,
  defaultGraceDays: DEFAULT_GRACE_DAYS,
  businessModePolicy: "open",
  globalAnnouncement: null,
  pricingPlans: [...DEFAULT_PRICING_PLANS],
  updatedAt: 0,
};

export function getPlanForBusinessSize(
  size: BusinessSize | undefined,
  plans: readonly BillingPlan[] = DEFAULT_PRICING_PLANS,
): BillingPlan {
  const activePlans = plans.filter((p) => p.enabled !== false);
  const pool = activePlans.length ? activePlans : [...DEFAULT_PRICING_PLANS];
  if (size) {
    const bySize = pool.find((p) => p.businessSize === size);
    if (bySize) return bySize;
    const sizeOption = BUSINESS_SIZE_OPTIONS.find((opt) => opt.id === size);
    if (sizeOption) {
      const byId = pool.find((p) => p.id === sizeOption.planId);
      if (byId) return byId;
    }
  }
  return pool.find((p) => p.recommended) ?? pool[0];
}

export function getPlanAnnualPriceCents(plan: BillingPlan): number {
  if (typeof plan.annualPriceCents === "number" && plan.annualPriceCents > 0) {
    return plan.annualPriceCents;
  }
  return plan.monthlyPriceCents * 10; // 2 months free
}

export function getPlanEffectivePriceCents(
  plan: BillingPlan,
  interval: BillingInterval,
): number {
  return interval === "year" ? getPlanAnnualPriceCents(plan) : plan.monthlyPriceCents;
}

export function getTrialDaysRemaining(
  trialEndsAt: number | undefined,
  now = Date.now(),
): number | null {
  if (!trialEndsAt || !Number.isFinite(trialEndsAt)) return null;
  const diffMs = trialEndsAt - now;
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function isTrialExpired(
  ws: Pick<WorkspaceDocument, "lifecycleStatus" | "billing"> | null | undefined,
  now = Date.now(),
): boolean {
  if (!ws || ws.lifecycleStatus !== "trial") return false;
  if (!ws.billing.trialEndsAt) return false;
  return now >= ws.billing.trialEndsAt;
}

export function resolveWorkspaceFeatures(
  ws: Pick<WorkspaceDocument, "featureFlags"> | null | undefined,
): WorkspaceFeatureFlags {
  return {
    ...DEFAULT_WORKSPACE_FEATURES,
    ...(ws?.featureFlags ?? {}),
  };
}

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

// Must stay aligned with `firestore.rules` (`canWriteLedger`), which rejects ledger
// writes when `lifecycleStatus` is pending_payment, read_only, paused, suspended, or archived.
export function isWorkspaceWriteBlocked(
  status: WorkspaceLifecycleStatus | undefined,
): boolean {
  return (
    status === "pending_payment" ||
    status === "read_only" ||
    status === "paused" ||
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
