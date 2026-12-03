/**
 * First-run onboarding visibility rules and setup payload application onto `AppData`.
 *
 * Connected to:
 * - Driven by `src/composables/useOnboardingSetup.ts` and committed via `src/stores/expenses.ts`.
 * - Uses `createNzBusinessDemoData` (`src/lib/demo-data.ts`), `defaultProfile` /
 *   `defaultAccountsForMode` (`src/lib/storage.ts`), and `tests/onboarding.test.ts`.
 */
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
import { createNzBusinessDemoData } from "@/lib/demo-data";
import { productId } from "@/lib/products";
import { defaultAccountsForMode, defaultProfile } from "@/lib/storage";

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
  createNewWorkspace?: boolean;
  enableCloudSync: boolean;
}

/**
 * Applies onboarding setup fields onto a target AppData record in place.
 * Used both for first-time local setup and for building a clean new cloud project
 * without mutating an existing active workspace.
 */
export function applyOnboardingSetupToAppData(
  current: AppData,
  payload: OnboardingSetupPayload,
  now = Date.now(),
): AppData {
  const targetMode: AppMode = payload.mode ?? payload.profile?.mode ?? "personal";

  if (targetMode === "business" && payload.loadBusinessDemo) {
    const demo = createNzBusinessDemoData(
      payload.profile?.name?.trim() || "Kauri Corner Café",
    );
    Object.assign(current, demo);
    return current;
  }

  current.profile = payload.profile
    ? {
        ...payload.profile,
        mode: targetMode,
        createdAt: payload.profile.createdAt ?? now,
        updatedAt: now,
      }
    : {
        ...defaultProfile(targetMode),
        createdAt: now,
        updatedAt: now,
      };

  if (payload.accountsList && payload.accountsList.length > 0) {
    current.accountsList = payload.accountsList.map((acc) => ({
      ...acc,
      createdAt: acc.createdAt || now,
      updatedAt: now,
    }));
  } else {
    current.accountsList = defaultAccountsForMode(
      targetMode,
      payload.accounts,
    );
  }

  if (targetMode === "personal") {
    current.accounts = {
      globalInitialNZD: payload.accounts.globalInitialNZD,
      nzInitialNZD: payload.accounts.nzInitialNZD,
      ...(payload.accounts.globalInitialUSD !== undefined
        ? { globalInitialUSD: payload.accounts.globalInitialUSD }
        : {}),
      ...(payload.accounts.globalManualNZD !== undefined
        ? { globalManualNZD: payload.accounts.globalManualNZD }
        : {}),
      updatedAt: now,
    };
    current.salary = {
      weeklyAverageNZD: payload.weeklySalaryNZD,
      payDayOfWeek: payload.payDayOfWeek,
      ...(payload.payDate ? { payDate: payload.payDate } : {}),
      updatedAt: now,
    };
    current.weeklyLimit = payload.weeklyLimit;
    current.categoryLimits = payload.categoryLimits.map((limit) => ({
      category: limit.category.trim(),
      amount: limit.amount,
    }));
    if (payload.allocationPlan) {
      current.allocationPlan = {
        ...payload.allocationPlan,
        updatedAt: now,
      };
    }
    if (payload.initialGoal) {
      current.goals = [
        ...(current.goals ?? []),
        {
          ...payload.initialGoal,
          id: payload.initialGoal.id || crypto.randomUUID(),
          createdAt: payload.initialGoal.createdAt || now,
          updatedAt: now,
        },
      ];
    }
  } else if (payload.starterProducts && payload.starterProducts.length > 0) {
    const existingIds = new Set(current.products.map((p) => p.id));
    for (const product of payload.starterProducts) {
      const id = product.id || productId(product.title);
      if (!product.title.trim() || existingIds.has(id)) continue;
      existingIds.add(id);
      current.products.push({
        ...product,
        id,
        title: product.title.trim(),
        aliases: product.aliases ?? [],
      });
    }
  }

  if (payload.customCategories.length > 0) {
    const existingCustom = current.customCategories ?? [];
    const seenNames = new Set(
      existingCustom.map((cat) => cat.name.toLowerCase()),
    );
    const mergedCustom = [...existingCustom];
    for (const cat of payload.customCategories) {
      const trimmedName = cat.name.trim();
      if (!trimmedName || seenNames.has(trimmedName.toLowerCase())) continue;
      seenNames.add(trimmedName.toLowerCase());
      mergedCustom.push({
        id: cat.id || crypto.randomUUID(),
        name: trimmedName,
        icon: cat.icon,
        color: cat.color,
      });
    }
    current.customCategories = mergedCustom;
  }

  if (payload.frequentPayments.length > 0) {
    const existingPayments = current.frequentPayments ?? [];
    const newPayments = payload.frequentPayments.map((payment) => ({
      ...payment,
      id: payment.id || crypto.randomUUID(),
      name: payment.name.trim(),
      createdAt: payment.createdAt || now,
      updatedAt: now,
    }));
    current.frequentPayments = [...existingPayments, ...newPayments];
  }

  return current;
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
