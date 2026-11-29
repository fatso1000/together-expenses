import type {
  AllocationPlan,
  AppData,
  AppMode,
  BusinessSize,
  CategoryDefinition,
  CategoryLimit,
  DayOfWeek,
  FinancialAccounts,
  FrequentPayment,
  GoalBucket,
  Product,
  WorkspaceAccount,
  WorkspaceProfile,
} from "@/lib/types";
import type { BillingInterval } from "@/lib/saas-types";

export const onboardingCompletedKey = "expenses-onboarding-completed";

export interface OnboardingVisibilityInput {
  data: AppData;
  syncKey: string;
  syncConnected: boolean;
  completedFlag: boolean;
}

export interface OnboardingSetupPayload {
  mode?: AppMode;
  profile?: WorkspaceProfile;
  accountsList?: WorkspaceAccount[];
  accounts: FinancialAccounts;
  weeklySalaryNZD: number;
  payDayOfWeek: DayOfWeek;
  payDate?: string;
  weeklyLimit: number;
  categoryLimits: CategoryLimit[];
  customCategories: CategoryDefinition[];
  frequentPayments: FrequentPayment[];
  allocationPlan?: AllocationPlan;
  initialGoal?: GoalBucket;
  starterProducts?: Product[];
  loadBusinessDemo?: boolean;
  ollama?: {
    host: string;
    model: string;
  };
  businessSize?: BusinessSize;
  billingPlanId?: string;
  billingInterval?: BillingInterval;
  billingEmail?: string;
  trialTermsAccepted?: boolean;
  enableCloudSync: boolean;
}

/**
 * Returns true if the local AppData contains any user records or non-default configuration.
 */
export function hasAppData(data: AppData): boolean {
  if (data.expenses.length > 0) return true;
  if ((data.sales?.length ?? 0) > 0) return true;
  if ((data.incomes?.length ?? 0) > 0) return true;
  if ((data.goals?.length ?? 0) > 0) return true;
  if ((data.dailyCloses?.length ?? 0) > 0) return true;
  if (data.shops.length > 0) return true;
  if (data.products.length > 0) return true;
  if (data.limits.length > 0) return true;
  if (data.weeklyLimit > 0) return true;
  if ((data.categoryLimits?.length ?? 0) > 0) return true;
  if ((data.customCategories?.length ?? 0) > 0) return true;
  if ((data.frequentPayments?.length ?? 0) > 0) return true;
  if ((data.savingsRecords?.length ?? 0) > 0) return true;

  if (data.profile?.mode === "business") return true;

  const accounts = data.accounts;
  if (accounts) {
    if ((accounts.globalInitialNZD ?? 0) > 0) return true;
    if ((accounts.globalInitialUSD ?? 0) > 0) return true;
    if ((accounts.nzInitialNZD ?? 0) > 0) return true;
  }

  if (data.accountsList?.some((acc) => acc.initialBalance !== 0)) {
    return true;
  }

  const salary = data.salary;
  if (salary && (salary.weeklyAverageNZD ?? 0) > 0) {
    return true;
  }

  return false;
}

/**
 * Determines whether the first-run onboarding screen should be displayed on startup.
 * Never shows if the user is already connected to an existing database or has existing data.
 */
export function shouldShowInitialOnboarding(
  input: OnboardingVisibilityInput,
): boolean {
  if (input.syncConnected || input.syncKey.trim().length > 0) {
    return false;
  }

  if (hasAppData(input.data)) {
    return false;
  }

  if (input.completedFlag) {
    return false;
  }

  return true;
}
