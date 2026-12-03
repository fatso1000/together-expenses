/**
 * Multi-step onboarding wizard composable: owns draft form state, mode switching
 * (`personal` vs `business`), live NZD/USD & weekly budget previews, step validation,
 * and final `OnboardingSetupPayload` assembly.
 *
 * Persistence: Ephemeral UI draft state only; `submitSetup()` delegates persistence to
 * `src/stores/expenses.ts` (`completeOnboardingSetup`), which writes `localStorage` or
 * provisions a cloud workspace via `src/stores/workspace.ts` (`functions/src/provisioning.ts`).
 * Connected to: `OnboardingFlow.vue` and all `src/components/onboarding/Onboarding*Step.vue` steps.
 */
import { computed, reactive, ref, shallowRef, watch } from "vue";
import { useExpenses, friendlyError } from "@/stores/expenses";
import {
  parseOptionalMoney,
  totalFrequentMonthly,
  totalFrequentWeekly,
} from "@/lib/finance";
import {
  ALLOCATION_PRESETS,
  DEFAULT_ALLOCATION_PLAN,
} from "@/lib/finance-personal";
import {
  getOllamaHost,
  getOllamaModel,
  isLocalDesktopApp,
} from "@/lib/ollama";
import {
  categories as defaultCategories,
  businessDefaultCategories,
  type AllocationPlan,
  type AppMode,
  type BusinessSize,
  type BusinessType,
  type CategoryDefinition,
  type CategoryLimit,
  type DayOfWeek,
  type FrequentPayment,
  type GoalBucket,
  type Product,
  type WorkspaceAccount,
} from "@/lib/types";
import {
  getPlanForBusinessSize,
  type BillingInterval,
} from "@/lib/saas-types";
import { useAuth } from "@/stores/auth";
import { useWorkspace } from "@/stores/workspace";
import { DEFAULT_REGION_CODE, type RegionCode } from "@/lib/regions";
import { getBusinessTypePreset } from "@/lib/modes";
import { productId } from "@/lib/products";
import type { OnboardingSetupPayload } from "@/lib/onboarding";

export type OnboardingStepId =
  | "accounts"
  | "budget"
  | "categories"
  | "frequent"
  | "business_profile"
  | "business_accounts"
  | "business_catalog"
  | "business_overhead"
  | "business_billing"
  | "review";

export interface OnboardingBudgetRow {
  id: string;
  category: string;
  amountText: string;
}

export const ONBOARDING_STEPS: OnboardingStepId[] = [
  "accounts",
  "budget",
  "categories",
  "frequent",
  "review",
];

export const BUSINESS_ONBOARDING_STEPS: OnboardingStepId[] = [
  "business_profile",
  "business_accounts",
  "business_catalog",
  "business_overhead",
  "business_billing",
  "review",
];

// Return 0 while the user is typing incomplete decimals so live previews never throw.
function safeParseCents(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  try {
    return parseOptionalMoney(trimmed);
  } catch {
    return 0;
  }
}

export function useOnboardingSetup() {
  const store = useExpenses();
  const workspace = useWorkspace();
  const auth = useAuth();

  // --- Wizard Navigation & Shared Draft State ---
  const selectedMode = shallowRef<AppMode>("personal");
  const currentStepIndex = shallowRef(0);
  const submitting = shallowRef(false);
  const submitError = shallowRef("");
  const stepError = shallowRef("");

  const steps = computed<OnboardingStepId[]>(() =>
    selectedMode.value === "business"
      ? BUSINESS_ONBOARDING_STEPS
      : ONBOARDING_STEPS,
  );

  // --- Personal Mode: Accounts, Salary & Weekly Budget Form ---
  // Region template (New Zealand / NZD active today, extensible)
  const regionCode = shallowRef<RegionCode>(DEFAULT_REGION_CODE);

  // Personal Step 1: Accounts & Salary
  const accountsForm = reactive({
    usdInitial: "",
    nzdInitial: "",
    nzSavingsInitial: "",
    weeklySalary: "",
    payDayOfWeek: 1 as DayOfWeek,
    payDate: "",
  });

  // Personal Step 2: Weekly Spending Limit & Money Plan
  const budgetMode = shallowRef<"structured" | "quick">("structured");
  const singleWeeklyLimit = shallowRef("");
  const categoryLimitRows = ref<OnboardingBudgetRow[]>([
    { id: "starter-rent", category: "Rent", amountText: "" },
    { id: "starter-groceries", category: "Groceries", amountText: "" },
    { id: "starter-bills", category: "Bills", amountText: "" },
    { id: "starter-shopping", category: "Shopping", amountText: "" },
  ]);
  const allocationPresetId = shallowRef<string>(ALLOCATION_PRESETS[0].id);
  const initialGoalName = shallowRef("");
  const initialGoalTarget = shallowRef("");

  // --- Business Mode: Shop Profile, Accounts, Catalog & Trial Billing ---
  // Business Steps 1-3: Profile, Business Size, Cash & Bank Accounts, Catalog, Billing
  const businessForm = reactive({
    name: "",
    businessType: "cafe" as BusinessType,
    businessSize: "small" as BusinessSize,
    gstRegistered: true,
    gstRatePercent: 15,
    gstInclusive: true,
    gstFilingMonths: 2 as 2 | 6,
    cashTillFloat: "300.00",
    bankInitial: "",
    eftposInitial: "",
    includeStarterCatalog: true,
    loadBusinessDemo: false,
    billingPlanId: "small-shop",
    billingInterval: "month" as BillingInterval,
    billingEmail: auth.user.email ?? "",
    trialTermsAccepted: false,
  });

  // Backfill billingEmail if the user signs in mid-onboarding without overwriting manual edits.
  watch(
    () => auth.user.email,
    (nextEmail) => {
      if (nextEmail && !businessForm.billingEmail.trim()) {
        businessForm.billingEmail = nextEmail;
      }
    },
  );

  function selectBusinessSize(size: BusinessSize) {
    businessForm.businessSize = size;
    const matched = getPlanForBusinessSize(
      size,
      workspace.platformConfig.pricingPlans,
    );
    if (matched) {
      businessForm.billingPlanId = matched.id;
    }
  }

  function selectBillingPlan(planId: string) {
    businessForm.billingPlanId = planId;
    const match = workspace.platformConfig.pricingPlans.find((p) => p.id === planId);
    if (match?.businessSize) {
      businessForm.businessSize = match.businessSize;
    }
  }

  // Custom Categories (shared)
  const customCategories = ref<CategoryDefinition[]>([]);

  // Frequent Payments / Fixed Overhead (shared)
  const frequentPayments = ref<FrequentPayment[]>([]);

  // Review: Local AI (desktop only) & Cloud Sync
  const isDesktop = isLocalDesktopApp();
  const ollamaHost = shallowRef(getOllamaHost());
  const ollamaModel = shallowRef(getOllamaModel());
  const enableCloudSync = shallowRef(false);

  const currentStepId = computed<OnboardingStepId>(
    () => steps.value[currentStepIndex.value] ?? steps.value[0],
  );

  const isFirstStep = computed(() => currentStepIndex.value === 0);
  const isLastStep = computed(
    () => currentStepIndex.value === steps.value.length - 1,
  );

  const selectedAllocationPlan = computed<AllocationPlan>(() => {
    const match = ALLOCATION_PRESETS.find((p) => p.id === allocationPresetId.value);
    return match ? { ...match.plan } : { ...DEFAULT_ALLOCATION_PLAN };
  });

  const starterBusinessProducts = computed<Product[]>(() => {
    const preset = getBusinessTypePreset(businessForm.businessType);
    return preset.starterProducts.map((item) => ({
      ...item,
      id: productId(item.title),
      aliases: [],
    }));
  });

  // --- Live Cents Previews & Budget Commitments ---
  // Combined categories for the active onboarding mode
  const availableCategories = computed<string[]>(() => {
    const base =
      selectedMode.value === "business"
        ? businessDefaultCategories
        : defaultCategories;
    return [...base, ...customCategories.value.map((cat) => cat.name)];
  });

  // Derived numeric cents for live previews
  const globalInitialNzdCents = computed(() =>
    safeParseCents(accountsForm.nzdInitial),
  );
  const globalInitialUsdCents = computed(() =>
    accountsForm.usdInitial.trim()
      ? safeParseCents(accountsForm.usdInitial)
      : undefined,
  );
  const nzInitialNzdCents = computed(() =>
    safeParseCents(accountsForm.nzSavingsInitial),
  );
  const weeklySalaryCents = computed(() =>
    safeParseCents(accountsForm.weeklySalary),
  );

  const validCategoryLimits = computed<CategoryLimit[]>(() => {
    const seen = new Set<string>();
    const limits: CategoryLimit[] = [];
    for (const row of categoryLimitRows.value) {
      const name = row.category.trim();
      const amount = safeParseCents(row.amountText);
      if (!name || amount <= 0) continue;
      const lower = name.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      limits.push({ category: name, amount });
    }
    return limits;
  });

  const structuredWeeklyTotalCents = computed(() =>
    validCategoryLimits.value.reduce((sum, item) => sum + item.amount, 0),
  );

  const effectiveWeeklyLimitCents = computed(() =>
    budgetMode.value === "structured"
      ? structuredWeeklyTotalCents.value
      : safeParseCents(singleWeeklyLimit.value),
  );

  const dailyAllowanceCents = computed(() =>
    effectiveWeeklyLimitCents.value > 0
      ? Math.round(effectiveWeeklyLimitCents.value / 7)
      : 0,
  );

  const targetWeeklySavingsCents = computed(() =>
    weeklySalaryCents.value > effectiveWeeklyLimitCents.value
      ? weeklySalaryCents.value - effectiveWeeklyLimitCents.value
      : 0,
  );

  const savingsRatePercent = computed(() => {
    if (weeklySalaryCents.value <= 0 || effectiveWeeklyLimitCents.value <= 0) {
      return 0;
    }
    return Math.round(
      (targetWeeklySavingsCents.value / weeklySalaryCents.value) * 100,
    );
  });

  const frequentWeeklyCommitmentCents = computed(() =>
    totalFrequentWeekly(frequentPayments.value),
  );
  const frequentMonthlyCommitmentCents = computed(() =>
    totalFrequentMonthly(frequentPayments.value),
  );

  // --- Step Draft Mutators & Currency Conversion ---
  function selectMode(mode: AppMode) {
    selectedMode.value = mode;
    currentStepIndex.value = 0;
    submitError.value = "";
  }

  function convertUsdToNzd() {
    if (!accountsForm.usdInitial.trim() || !store.rates.rate) return;
    try {
      const usdCents = parseOptionalMoney(accountsForm.usdInitial);
      if (!usdCents) return;
      const nzdCents = Math.round(usdCents / store.rates.rate);
      accountsForm.nzdInitial = (nzdCents / 100).toFixed(2);
    } catch {
      // Wait for complete decimal input
    }
  }

  async function refreshRatesAndConvert() {
    await store.rates.refresh();
    convertUsdToNzd();
  }

  function addBudgetCategoryRow(preferredCategory?: string) {
    const used = new Set(
      categoryLimitRows.value.map((row) => row.category.toLowerCase()),
    );
    const nextUnusedCategory =
      availableCategories.value.find((cat) => !used.has(cat.toLowerCase())) ??
      "Other";
    const chosen =
      preferredCategory && !used.has(preferredCategory.toLowerCase())
        ? preferredCategory
        : nextUnusedCategory;

    categoryLimitRows.value.push({
      id: crypto.randomUUID(),
      category: chosen,
      amountText: "",
    });
  }

  function removeBudgetCategoryRow(id: string) {
    categoryLimitRows.value = categoryLimitRows.value.filter(
      (row) => row.id !== id,
    );
  }

  function saveCustomCategory(category: CategoryDefinition) {
    const trimmed = category.name.trim();
    const existingIndex = customCategories.value.findIndex(
      (item) => item.id === category.id,
    );
    const next: CategoryDefinition = {
      id: category.id || crypto.randomUUID(),
      name: trimmed,
      icon: category.icon,
      color: category.color,
    };
    if (existingIndex >= 0) {
      customCategories.value[existingIndex] = next;
    } else {
      customCategories.value.push(next);
    }
  }

  function removeCustomCategory(id: string) {
    customCategories.value = customCategories.value.filter(
      (item) => item.id !== id,
    );
  }

  function saveFrequentPayment(payment: FrequentPayment) {
    const existingIndex = frequentPayments.value.findIndex(
      (item) => item.id === payment.id,
    );
    if (existingIndex >= 0) {
      frequentPayments.value[existingIndex] = payment;
    } else {
      frequentPayments.value.push(payment);
    }
  }

  function removeFrequentPayment(id: string) {
    frequentPayments.value = frequentPayments.value.filter(
      (item) => item.id !== id,
    );
  }

  // --- Step Validation & Navigation ---
  const isCurrentStepSkippable = computed(
    () => currentStepId.value !== "business_billing" && !isLastStep.value,
  );

  function validateCurrentStep(): boolean {
    stepError.value = "";
    if (
      selectedMode.value === "business" &&
      currentStepId.value === "business_billing" &&
      !workspace.isPlatformOwner &&
      !businessForm.trialTermsAccepted
    ) {
      stepError.value = "Please acknowledge the 30-day free trial terms before continuing.";
      return false;
    }
    return true;
  }

  function nextStep() {
    if (!validateCurrentStep()) return;
    if (currentStepIndex.value < steps.value.length - 1) {
      currentStepIndex.value += 1;
    }
  }

  function prevStep() {
    stepError.value = "";
    if (currentStepIndex.value > 0) {
      currentStepIndex.value -= 1;
    }
  }

  function goToStep(stepId: OnboardingStepId) {
    const index = steps.value.indexOf(stepId);
    if (index < 0) return;
    // Prevent jumping past business_billing to review without accepting the 30-day trial disclaimer
    if (
      selectedMode.value === "business" &&
      stepId === "review" &&
      !workspace.isPlatformOwner &&
      !businessForm.trialTermsAccepted
    ) {
      const billingIdx = steps.value.indexOf("business_billing");
      if (billingIdx >= 0) currentStepIndex.value = billingIdx;
      stepError.value = "Please acknowledge the 30-day free trial terms before continuing.";
      return;
    }
    stepError.value = "";
    currentStepIndex.value = index;
  }

  // --- Final Onboarding Submission ---
  // Builds `OnboardingSetupPayload` (`src/lib/onboarding.ts`) and delegates persistence to
  // `useExpenses().completeOnboardingSetup()`, which routes business setups through `functions/src/provisioning.ts`.
  async function submitSetup(options?: {
    createNewWorkspace?: boolean;
  }): Promise<{
    syncEnabled: boolean;
    syncKey: string;
  } | null> {
    submitting.value = true;
    submitError.value = "";
    try {
      const now = Date.now();
      const createNewWorkspace = Boolean(options?.createNewWorkspace);

      if (selectedMode.value === "business") {
        if (!workspace.isPlatformOwner && !businessForm.trialTermsAccepted) {
          throw new Error(
            "Please acknowledge the 30-day free trial terms on the Plan & Billing step before completing setup.",
          );
        }
        const cashFloat = parseOptionalMoney(businessForm.cashTillFloat);
        const bankInitial = parseOptionalMoney(businessForm.bankInitial);
        const eftposInitial = parseOptionalMoney(businessForm.eftposInitial);

        const accountsList: WorkspaceAccount[] = [
          {
            id: "cash-till",
            name: "Cash Till",
            kind: "cash",
            currency: "NZD",
            initialBalance: cashFloat,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "biz-bank",
            name: "Business Bank",
            kind: "bank",
            currency: "NZD",
            initialBalance: bankInitial,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: "eftpos",
            name: "EFTPOS / Online",
            kind: "digital",
            currency: "NZD",
            initialBalance: eftposInitial,
            createdAt: now,
            updatedAt: now,
          },
        ];

        // Remap any overhead items pointing to personal account IDs (`global`/`nz`) onto `"biz-bank"`.
        const validBizAccountIds = new Set(accountsList.map((acc) => acc.id));
        const normalizedOverhead = frequentPayments.value.map((fp) => ({
          ...fp,
          accountId: validBizAccountIds.has(fp.accountId)
            ? fp.accountId
            : "biz-bank",
        }));

        const payload: OnboardingSetupPayload = {
          mode: "business",
          profile: {
            mode: "business",
            name: businessForm.name.trim() || "My NZ Business",
            regionCode: regionCode.value,
            baseCurrency: "NZD",
            businessType: businessForm.businessType,
            businessSize: businessForm.businessSize,
            gstRegistered: businessForm.gstRegistered,
            gstRatePercent: businessForm.gstRegistered ? businessForm.gstRatePercent : 0,
            gstInclusive: businessForm.gstInclusive,
            gstFilingMonths: businessForm.gstFilingMonths,
            createdAt: now,
            updatedAt: now,
          },
          accountsList,
          accounts: {
            globalInitialNZD: 0,
            nzInitialNZD: 0,
          },
          weeklySalaryNZD: 0,
          payDayOfWeek: 1,
          weeklyLimit: 0,
          categoryLimits: [],
          customCategories: [...customCategories.value],
          frequentPayments: normalizedOverhead,
          starterProducts: businessForm.includeStarterCatalog
            ? starterBusinessProducts.value
            : [],
          loadBusinessDemo: businessForm.loadBusinessDemo,
          businessSize: businessForm.businessSize,
          billingPlanId: businessForm.billingPlanId,
          billingInterval: businessForm.billingInterval,
          billingEmail: businessForm.billingEmail.trim() || undefined,
          trialTermsAccepted: businessForm.trialTermsAccepted,
          createNewWorkspace,
          ...(isDesktop
            ? {
                ollama: {
                  host: ollamaHost.value,
                  model: ollamaModel.value,
                },
              }
            : {}),
          enableCloudSync: false,
        };

        return await store.completeOnboardingSetup(payload);
      }

      // Personal mode submission
      const globalNZD = parseOptionalMoney(accountsForm.nzdInitial);
      const globalUSD = accountsForm.usdInitial.trim()
        ? parseOptionalMoney(accountsForm.usdInitial)
        : undefined;
      const nzNZD = parseOptionalMoney(accountsForm.nzSavingsInitial);
      const salaryNZD = parseOptionalMoney(accountsForm.weeklySalary);

      const categoryLimitsToSave =
        budgetMode.value === "structured" ? validCategoryLimits.value : [];
      const weeklyLimitCents =
        budgetMode.value === "structured"
          ? structuredWeeklyTotalCents.value
          : parseOptionalMoney(singleWeeklyLimit.value);

      const goalTargetCents = safeParseCents(initialGoalTarget.value);
      const initialGoal: GoalBucket | undefined =
        initialGoalName.value.trim() && goalTargetCents > 0
          ? {
              id: crypto.randomUUID(),
              name: initialGoalName.value.trim(),
              targetAmount: goalTargetCents,
              currentAmount: 0,
              color: "#38e2ab",
              icon: "Target",
              createdAt: now,
              updatedAt: now,
            }
          : undefined;

      const payload: OnboardingSetupPayload = {
        mode: "personal",
        profile: {
          mode: "personal",
          name: "Personal Finance",
          regionCode: regionCode.value,
          baseCurrency: "NZD",
          displayCurrency: "NZD",
          createdAt: now,
          updatedAt: now,
        },
        accounts: {
          globalInitialNZD: globalNZD,
          ...(globalUSD !== undefined ? { globalInitialUSD: globalUSD } : {}),
          nzInitialNZD: nzNZD,
          globalManualNZD: true,
        },
        weeklySalaryNZD: salaryNZD,
        payDayOfWeek: accountsForm.payDayOfWeek,
        ...(accountsForm.payDate.trim()
          ? { payDate: accountsForm.payDate.trim() }
          : {}),
        weeklyLimit: weeklyLimitCents,
        categoryLimits: categoryLimitsToSave,
        customCategories: [...customCategories.value],
        frequentPayments: [...frequentPayments.value],
        allocationPlan: selectedAllocationPlan.value,
        ...(initialGoal ? { initialGoal } : {}),
        createNewWorkspace,
        ...(isDesktop
          ? {
              ollama: {
                host: ollamaHost.value,
                model: ollamaModel.value,
              },
            }
          : {}),
        enableCloudSync: enableCloudSync.value,
      };

      return await store.completeOnboardingSetup(payload);
    } catch (reason) {
      submitError.value = friendlyError(reason);
      return null;
    } finally {
      submitting.value = false;
    }
  }

  return {
    selectedMode,
    selectMode,
    regionCode,
    steps,
    currentStepIndex,
    currentStepId,
    isFirstStep,
    isLastStep,
    isCurrentStepSkippable,
    submitting,
    submitError,
    stepError,
    accountsForm,
    businessForm,
    selectBusinessSize,
    selectBillingPlan,
    starterBusinessProducts,
    budgetMode,
    singleWeeklyLimit,
    categoryLimitRows,
    allocationPresetId,
    selectedAllocationPlan,
    initialGoalName,
    initialGoalTarget,
    customCategories,
    frequentPayments,
    availableCategories,
    isDesktop,
    ollamaHost,
    ollamaModel,
    enableCloudSync,
    globalInitialNzdCents,
    globalInitialUsdCents,
    nzInitialNzdCents,
    weeklySalaryCents,
    validCategoryLimits,
    structuredWeeklyTotalCents,
    effectiveWeeklyLimitCents,
    dailyAllowanceCents,
    targetWeeklySavingsCents,
    savingsRatePercent,
    frequentWeeklyCommitmentCents,
    frequentMonthlyCommitmentCents,
    convertUsdToNzd,
    refreshRatesAndConvert,
    addBudgetCategoryRow,
    removeBudgetCategoryRow,
    saveCustomCategory,
    removeCustomCategory,
    saveFrequentPayment,
    removeFrequentPayment,
    nextStep,
    prevStep,
    goToStep,
    submitSetup,
  };
}

export type OnboardingSetupContext = ReturnType<typeof useOnboardingSetup>;
