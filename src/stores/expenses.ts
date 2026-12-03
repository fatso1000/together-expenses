/**
 * Primary financial ledger store (`AppData`): owns expenses, shops/suppliers, products,
 * custom categories, personal income/goals/budgets/savings, and business sales/stock/till closes.
 *
 * Persistence boundary: `change()` serializes every mutation and routes it to:
 * 1) Multi-tenant Firestore via `useWorkspace().persistAppDataToCloud()` (`src/lib/workspace-cloud.ts`),
 * 2) Legacy E2EE device sync via `CloudDatabase` (`src/lib/cloud.ts`), or
 * 3) Browser `localStorage` (`src/lib/storage.ts`, `daily-expenses-v1`) when offline/guest.
 *
 * Connected to: `App.vue`, `Dashboard.vue`, `OnboardingFlow.vue`, `useOnboardingSetup.ts`,
 * `src/stores/workspace.ts`, `src/stores/auth.ts`, `src/stores/rates.ts`, `src/stores/ui-preferences.ts`,
 * `src/lib/stock-ledger.ts`, and `src/lib/finance*.ts`.
 */
import { defineStore } from "pinia";
import { computed, ref, shallowRef, watch } from "vue";
import {
  type Expense,
  type ExpenseDraft,
  type Currency,
  type AppData,
  type AppMode,
  type Shop,
  type Product,
  type CategoryDefinition,
  type FinancialAccounts,
  type SalaryConfig,
  type DayOfWeek,
  type CategoryLimit,
  type FrequentPayment,
  type SavingsRecord,
  type WorkspaceProfile,
  type WorkspaceAccount,
  type IncomeEntry,
  type GoalBucket,
  type AllocationPlan,
  type SaleEntry,
  type SaleDraft,
  type StockMovement,
  type StockMovementReason,
  type DailyClose,
  categories,
  businessDefaultCategories,
} from "@/lib/types";
import {
  today,
  total,
  money,
  totalFrequentWeekly,
  totalFrequentMonthly,
  calculateAccountBalances,
  compareSpendWithInitial,
  calculateCategoryBudgetStatus,
  nextDateAfterFrequency,
  getWeekStart,
  getWeekEnd,
  formatWeekdayRange,
} from "@/lib/finance";
import {
  DEFAULT_ALLOCATION_PLAN,
  calculateSafeToSpend,
  calculateRunwayMonths,
  totalIncome,
  buildIncomeLog,
  combineCreditsForReports,
  type IncomeLogItem,
} from "@/lib/finance-personal";
import {
  calculateBusinessAccountBalances,
  calculateBusinessPnL,
  calculateDailyBreakEven,
  calculateGst,
  calculateStockValuation,
  getLowStockProducts,
} from "@/lib/finance-business";
import {
  applyStockForExpense,
  applyStockForSale,
  recordManualStockAdjustment,
  reverseStockMovementsForSource,
} from "@/lib/stock-ledger";
import {
  businessCategoryDefinitions,
  getModeConfig,
} from "@/lib/modes";
import { getRegionPreset } from "@/lib/regions";
import { createNzBusinessDemoData } from "@/lib/demo-data";
import {
  storageKey,
  readData,
  writeData,
  parseBackup,
  emptyData,
  defaultProfile,
  defaultAccountsForMode,
} from "@/lib/storage";
import type { CloudDatabase } from "@/lib/cloud";
import { newSyncKey, validSyncKey } from "@/lib/encryption";
import { useRates } from "@/stores/rates";
import { useUiPreferences } from "@/stores/ui-preferences";
import { useWorkspace } from "@/stores/workspace";
import { useAuth } from "@/stores/auth";
import { t } from "@/lib/i18n";
import { findProduct, productId } from "@/lib/products";
import { itemsTotal } from "@/lib/purchases";
import { rememberPurchase } from "@/lib/purchases";
import {
  applyOnboardingSetupToAppData,
  hasAppData,
  onboardingCompletedKey,
  shouldShowInitialOnboarding,
  type OnboardingSetupPayload,
} from "@/lib/onboarding";
import {
  isLocalDesktopApp,
  setOllamaHost,
  setOllamaModel,
} from "@/lib/ollama";

export const defaultCategoryDefinitions: CategoryDefinition[] = [
  { id: "groceries", name: "Groceries", icon: "ShoppingBasket", color: "#75974e", isDefault: true },
  { id: "petrol", name: "Petrol", icon: "Fuel", color: "#6b8caf", isDefault: true },
  { id: "shopping", name: "Shopping", icon: "ShoppingBag", color: "#b18b60", isDefault: true },
  { id: "rent", name: "Rent", icon: "House", color: "#547d61", isDefault: true },
  { id: "bills", name: "Bills", icon: "Zap", color: "#b49c4c", isDefault: true },
  { id: "taxes", name: "Taxes", icon: "Landmark", color: "#8b7ba9", isDefault: true },
  { id: "eating-out", name: "Eating out", icon: "Utensils", color: "#b6816b", isDefault: true },
  { id: "health", name: "Health", icon: "HeartPulse", color: "#c0392b", isDefault: true },
  { id: "travel", name: "Travel", icon: "Plane", color: "#298d85", isDefault: true },
  { id: "entertainment", name: "Entertainment", icon: "Film", color: "#8e44ad", isDefault: true },
  { id: "education", name: "Education", icon: "BookOpen", color: "#2980b9", isDefault: true },
  { id: "subscriptions", name: "Subscriptions", icon: "Tv", color: "#d35400", isDefault: true },
  { id: "personal-care", name: "Personal Care", icon: "Sparkles", color: "#e84393", isDefault: true },
  { id: "other", name: "Other", icon: "Ellipsis", color: "#718469", isDefault: true },
];

export const useExpenses = defineStore("expenses", () => {
  // --- Core Ledger State & Active Workspace Mode ---
  const data = ref<AppData>(emptyData());
  const rates = useRates();
  const uiPrefs = useUiPreferences();
  const workspace = useWorkspace();
  const auth = useAuth();
  const syncStatus = shallowRef("This device only");
  const syncBusy = shallowRef(false);
  const syncConnected = shallowRef(false);
  const syncKey = shallowRef(localStorage.getItem("expenses-sync-key") ?? "");
  const pendingConnection = shallowRef(
    new URLSearchParams(location.hash.split("?")[1] ?? "").get("connect") ?? "",
  );
  let cloud: CloudDatabase | null = null;
  const profile = computed<WorkspaceProfile>(
    () => data.value.profile ?? defaultProfile("personal"),
  );
  const mode = computed<AppMode>(() => profile.value.mode ?? "personal");
  const isBusinessMode = computed(() => mode.value === "business");
  const isPersonalMode = computed(() => mode.value === "personal");
  const modeConfig = computed(() => getModeConfig(mode.value));
  const regionPreset = computed(() => getRegionPreset(profile.value.regionCode));
  const accountsList = computed<WorkspaceAccount[]>(
    () =>
      data.value.accountsList ??
      defaultAccountsForMode(mode.value, data.value.accounts),
  );
  const activeAccountsList = computed<WorkspaceAccount[]>(() =>
    accountsList.value.filter((acc) => !acc.archived),
  );
  const products = computed(() => data.value.products);
  const expenses = computed(() => data.value.expenses);
  const shops = computed(() => data.value.shops);
  const limits = computed(() => data.value.limits);
  const incomes = computed<IncomeEntry[]>(() => data.value.incomes ?? []);
  const goals = computed<GoalBucket[]>(() => data.value.goals ?? []);
  const allocationPlan = computed<AllocationPlan>(
    () => data.value.allocationPlan ?? DEFAULT_ALLOCATION_PLAN,
  );
  const sales = computed<SaleEntry[]>(() => data.value.sales ?? []);
  const stockMovements = computed<StockMovement[]>(
    () => data.value.stockMovements ?? [],
  );
  const dailyCloses = computed<DailyClose[]>(
    () => data.value.dailyCloses ?? [],
  );
  const customCategories = computed(() => data.value.customCategories ?? []);
  const baseCategories = computed(() =>
    isBusinessMode.value ? businessDefaultCategories : categories,
  );
  const baseCategoryDefinitions = computed<CategoryDefinition[]>(() =>
    isBusinessMode.value
      ? businessCategoryDefinitions
      : defaultCategoryDefinitions,
  );
  const allCategories = computed(() => [
    ...baseCategories.value,
    ...customCategories.value.map((c) => c.name),
  ]);
  const categoryDefinitions = computed<CategoryDefinition[]>(() => [
    ...baseCategoryDefinitions.value,
    ...customCategories.value,
  ]);
  const message = shallowRef("");
  const removedExpenses = ref<Expense[]>([]);
  const error = shallowRef("");
  const month = shallowRef(today().slice(0, 7));
  const currency = shallowRef<Currency>("NZD");
  const editor = shallowRef<Expense | "new" | null>(null);
  const saleEditor = shallowRef<SaleEntry | "new" | null>(null);
  const incomeEditor = shallowRef<IncomeEntry | SavingsRecord | "new" | null>(
    null,
  );
  const incomeDefaultAccountId = shallowRef<string | null>(null);
  const dailyCloseOpen = shallowRef(false);
  const quickPaymentOpen = shallowRef(false);
  const quickPaymentDirection = shallowRef<"out" | "in">("out");
  const prefillShop = shallowRef("");
  const repeat = shallowRef<Expense | null>(null);
  const entryMode = shallowRef<"quick" | "items" | "receipt">("quick");

  watch(
    mode,
    (nextMode) => {
      uiPrefs.setMode(nextMode);
      if (nextMode === "business" && currency.value !== "NZD") {
        currency.value = "NZD";
      }
    },
    { immediate: true },
  );
  // --- Pay-Week & Monthly Spend Aggregations ---
  const currencyExpenses = computed(() =>
    expenses.value.filter((item) => item.currency === "NZD"),
  );
  const monthExpenses = computed(() =>
    currencyExpenses.value.filter((item) => item.date.startsWith(month.value)),
  );
  const monthTotal = computed(() => total(monthExpenses.value));
  const weeklyLimit = computed(() => data.value.weeklyLimit);
  const payDayOfWeek = computed<DayOfWeek>(() => data.value.salary?.payDayOfWeek ?? 1);
  const weekDate = shallowRef(today());
  const weekStart = computed(() => getWeekStart(weekDate.value, payDayOfWeek.value));
  const weekEnd = computed(() => getWeekEnd(weekStart.value));
  const weekWeekdayRange = computed(() =>
    formatWeekdayRange(weekStart.value, weekEnd.value, true),
  );
  const weekWeekdayRangeLong = computed(() =>
    formatWeekdayRange(weekStart.value, weekEnd.value, false),
  );
  const weekTotal = computed(() =>
    total(
      currencyExpenses.value.filter(
        (item) => item.date >= weekStart.value && item.date <= weekEnd.value,
      ),
    ),
  );
  const weekExpenses = computed(() =>
    currencyExpenses.value.filter(
      (item) => item.date >= weekStart.value && item.date <= weekEnd.value,
    ),
  );
  const weekGlobalExpenses = computed(() =>
    weekExpenses.value.filter((item) => item.accountId !== "nz"),
  );
  const weekNZExpenses = computed(() =>
    weekExpenses.value.filter((item) => item.accountId === "nz"),
  );
  const weekGlobalTotal = computed(() => total(weekGlobalExpenses.value));
  const weekNZTotal = computed(() => total(weekNZExpenses.value));
  const currencyOptions = ref([
    {
      label: "NZD",
      value: "NZD",
      disabled: false,
    },
    {
      label: "USD",
      value: "USD",
      disabled: !rates.rate,
    },
  ]);

  watch(
    () => rates.rate,
    (currentRate) => {
      currencyOptions.value = [
        {
          label: "NZD",
          value: "NZD",
          disabled: false,
        },
        {
          label: "USD",
          value: "USD",
          disabled: !currentRate,
        },
      ];
    },
  );

  function previousWeek() {
    const current = new Date(`${weekDate.value || today()}T12:00:00`);
    current.setDate(current.getDate() - 7);
    weekDate.value = localDate(current);
  }

  function nextWeek() {
    const current = new Date(`${weekDate.value || today()}T12:00:00`);
    current.setDate(current.getDate() + 7);
    weekDate.value = localDate(current);
  }

  function resetToCurrentWeek() {
    weekDate.value = today();
  }

  function isPaymentLoggedForWeek(
    payment: FrequentPayment,
    start = weekStart.value,
    end = weekEnd.value,
  ): boolean {
    if (
      payment.lastLoggedDate &&
      payment.lastLoggedDate >= start &&
      payment.lastLoggedDate <= end
    ) {
      return true;
    }
    return weekExpenses.value.some(
      (e) =>
        e.merchant.toLowerCase() === payment.name.toLowerCase() &&
        e.category === payment.category &&
        e.amount === payment.amount,
    );
  }

  function isPaymentSkippedForWeek(
    payment: FrequentPayment,
    start = weekStart.value,
    end = weekEnd.value,
  ): boolean {
    return Boolean(
      payment.lastSkippedDate &&
        payment.lastSkippedDate >= start &&
        payment.lastSkippedDate <= end,
    );
  }

  // --- Personal Mode: Accounts, Balances, Safe-to-Spend & Runway ---
  // Financial Accounts & Balances
  const accounts = computed<FinancialAccounts>(
    () =>
      data.value.accounts ?? {
        globalInitialNZD: 0,
        nzInitialNZD: 0,
      },
  );
  const salary = computed<SalaryConfig>(
    () =>
      data.value.salary ?? {
        weeklyAverageNZD: 0,
      },
  );
  const categoryLimits = computed<CategoryLimit[]>(
    () => data.value.categoryLimits ?? [],
  );
  const frequentPayments = computed<FrequentPayment[]>(
    () => data.value.frequentPayments ?? [],
  );
  const savingsRecords = computed<SavingsRecord[]>(
    () => data.value.savingsRecords ?? [],
  );

  const balances = computed(() =>
    calculateAccountBalances(
      accounts.value,
      currencyExpenses.value,
      savingsRecords.value,
      incomes.value,
    ),
  );
  const globalBalance = computed(() => balances.value.globalBalance);
  const nzBalance = computed(() => balances.value.nzBalance);
  const totalMoney = computed(() => balances.value.totalMoney);
  const allTimeTotal = computed(() => total(currencyExpenses.value));

  const frequentWeeklyCommitment = computed(() =>
    totalFrequentWeekly(frequentPayments.value),
  );
  const frequentMonthlyCommitment = computed(() =>
    totalFrequentMonthly(frequentPayments.value),
  );

  const categoryBudgetProgress = computed(() =>
    calculateCategoryBudgetStatus(categoryLimits.value, weekExpenses.value),
  );

  const initialGlobalNZD = computed(
    () => accounts.value.globalInitialNZD ?? 0,
  );
  const initialGlobalUSD = computed(
    () => accounts.value.globalInitialUSD ?? 0,
  );

  const allTimeBaselineComparison = computed(() =>
    compareSpendWithInitial(balances.value.globalSpent, initialGlobalNZD.value),
  );
  const monthBaselineComparison = computed(() =>
    compareSpendWithInitial(monthTotal.value, initialGlobalNZD.value),
  );

  // Personal Mode: Income, Safe-to-Spend & Runway
  const incomeLog = computed(() =>
    buildIncomeLog(incomes.value, savingsRecords.value),
  );
  const reportCredits = computed(() =>
    combineCreditsForReports(incomes.value, savingsRecords.value),
  );
  const monthIncomes = computed(() =>
    incomes.value.filter((item) => item.date.startsWith(month.value)),
  );
  const monthIncomeTotal = computed(() => totalIncome(monthIncomes.value));
  const daysLeftInWeek = computed(() => {
    const todayDate = new Date(`${today()}T12:00:00`);
    const endDate = new Date(`${weekEnd.value}T12:00:00`);
    const diff = Math.round((endDate.getTime() - todayDate.getTime()) / 86_400_000) + 1;
    return Math.max(1, Math.min(7, diff));
  });
  const safeToSpend = computed(() =>
    calculateSafeToSpend({
      weeklyIncomeCents: salary.value.weeklyAverageNZD ?? 0,
      weeklyLimitCents: weeklyLimit.value,
      weekSpentCents: weekTotal.value,
      frequentPayments: frequentPayments.value,
      allocationPlan: allocationPlan.value,
      daysLeftInWeek: daysLeftInWeek.value,
    }),
  );
  const runwayMonths = computed(() => {
    const monthlyBurn = monthTotal.value > 0 ? monthTotal.value : frequentMonthlyCommitment.value;
    return calculateRunwayMonths(totalMoney.value, monthlyBurn);
  });

  // --- Business Mode: Sales, P&L, Break-Even, Cash Accounts & Inventory ---
  // Reactive calendar date refreshed on focus/visibility and hourly so POS tabs open past midnight stay accurate.
  const todayIso = shallowRef(today());
  function refreshTodayIso() {
    const currentDay = today();
    if (todayIso.value !== currentDay) {
      todayIso.value = currentDay;
    }
  }
  if (typeof window !== "undefined") {
    window.addEventListener("focus", refreshTodayIso);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) refreshTodayIso();
      });
    }
  }
  const todaySales = computed(() =>
    sales.value.filter((s) => s.date === todayIso.value),
  );
  const todaySalesTotal = computed(() =>
    todaySales.value.reduce((sum, s) => sum + s.amount, 0),
  );
  const monthSales = computed(() =>
    sales.value.filter((s) => s.date.startsWith(month.value)),
  );
  const unpaidSales = computed(() =>
    sales.value
      .filter((s) => s.status === "pending")
      .sort((a, b) => (a.dueDate ?? a.date).localeCompare(b.dueDate ?? b.date)),
  );
  const monthBusinessPnL = computed(() =>
    calculateBusinessPnL({
      sales: monthSales.value,
      expenses: monthExpenses.value,
      gstRegistered: Boolean(profile.value.gstRegistered),
      gstRatePercent: profile.value.gstRatePercent ?? regionPreset.value.tax.defaultRatePercent,
      gstInclusive: profile.value.gstInclusive ?? regionPreset.value.tax.defaultInclusive,
    }),
  );
  const allTimeBusinessPnL = computed(() =>
    calculateBusinessPnL({
      sales: sales.value,
      expenses: currencyExpenses.value,
      gstRegistered: Boolean(profile.value.gstRegistered),
      gstRatePercent: profile.value.gstRatePercent ?? regionPreset.value.tax.defaultRatePercent,
      gstInclusive: profile.value.gstInclusive ?? regionPreset.value.tax.defaultInclusive,
    }),
  );
  const dailyBreakEven = computed(() =>
    calculateDailyBreakEven(
      frequentPayments.value,
      monthBusinessPnL.value.grossMarginPercent,
    ),
  );
  const businessAccountBalances = computed(() =>
    calculateBusinessAccountBalances(
      accountsList.value,
      sales.value,
      currencyExpenses.value,
    ),
  );
  const businessTotalCash = computed(() =>
    businessAccountBalances.value.reduce(
      (sum, row) => sum + row.currentBalanceCents,
      0,
    ),
  );
  const lowStockProducts = computed(() => getLowStockProducts(products.value));
  const stockValuation = computed(() => calculateStockValuation(products.value));

  // --- Formatting & Local Hydration ---
  function displayMoney(amount: number) {
    if (currency.value === "USD") {
      return rates.rate
        ? money(Math.round(amount * rates.rate), "USD")
        : "USD unavailable";
    }
    return money(amount, "NZD");
  }
  function monday(value: string) {
    return getWeekStart(value, payDayOfWeek.value);
  }
  function localDate(date: Date) {
    const year = date.getFullYear();
    const monthPart = String(date.getMonth() + 1).padStart(2, "0");
    const dayPart = String(date.getDate()).padStart(2, "0");
    return `${year}-${monthPart}-${dayPart}`;
  }

  function sortAppData(target: AppData): AppData {
    target.expenses.sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
    );
    target.sales?.sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
    );
    target.incomes?.sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
    );
    target.dailyCloses?.sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
    );
    return target;
  }

  function load() {
    try {
      const saved = sortAppData(readData(localStorage));
      data.value = saved;
      error.value = "";
    } catch {
      error.value =
        "Could not read saved data. Export a backup before clearing browser storage.";
    }
  }
  load();
  const hasLocalData = computed(() => hasAppData(data.value));
  const onboardingPending = shallowRef<boolean>(
    shouldShowInitialOnboarding({
      data: data.value,
      syncKey: syncKey.value,
      syncConnected: syncConnected.value,
      completedFlag: localStorage.getItem(onboardingCompletedKey) === "true",
    }),
  );
  // Allows logged-out visitors on `ProductIntroLanding.vue` to explore the live café sandbox demo
  // without signing in. Automatically cleared on sign-in / sign-out.
  const sandboxDemoActive = shallowRef<boolean>(false);

  // Require an authenticated user to access the app unless they explicitly launched the live sandbox demo.
  const showOnboarding = computed<boolean>(
    () => (!auth.isAuthenticated && !sandboxDemoActive.value) || onboardingPending.value,
  );

  function resetSessionLedgerState(reloadLocal: boolean) {
    removedExpenses.value = [];
    editor.value = null;
    saleEditor.value = null;
    incomeEditor.value = null;
    dailyCloseOpen.value = false;
    quickPaymentOpen.value = false;
    repeat.value = null;
    error.value = "";
    message.value = "";
    if (reloadLocal) {
      load();
      syncStatus.value = cloud ? "Synced" : "This device only";
    } else {
      data.value = emptyData("personal");
      syncStatus.value = "This device only";
    }
  }

  // Clear cloud workspace ledger & open drawers on sign-out or when switching to an
  // authenticated user with no active workspace so User A's records never leak to User B.
  watch(
    () => [auth.isAuthenticated, workspace.activeWorkspace?.id ?? null] as const,
    ([authenticated, activeWsId], prev) => {
      const wasAuthenticated = prev?.[0] ?? false;
      const prevWsId = prev?.[1] ?? null;
      sandboxDemoActive.value = false;
      if (!authenticated && wasAuthenticated) {
        resetSessionLedgerState(true);
      } else if (authenticated && !activeWsId && prevWsId) {
        resetSessionLedgerState(false);
      }
    },
  );
  if (pendingConnection.value && typeof location !== "undefined" && typeof history !== "undefined") {
    const targetHash = showOnboarding.value
      ? "#/onboarding?view=connect"
      : "#/settings/data";
    history.replaceState(
      null,
      "",
      location.pathname + location.search + targetHash,
    );
  }
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      const usingCloudWorkspace =
        auth.isAuthenticated && Boolean(workspace.activeWorkspace);
      if (usingCloudWorkspace) {
        // Ignore legacy localStorage sync events while an authenticated Cloud Workspace is active.
        return;
      }
      if (event.key === "expenses-sync-key" && event.newValue !== syncKey.value) {
        cloud?.close();
        cloud = null;
        syncConnected.value = false;
        syncKey.value = event.newValue ?? "";
        if (syncKey.value) {
          onboardingPending.value = false;
          void connectDatabase(syncKey.value).catch(() => {});
        }
      }
      if (event.key === onboardingCompletedKey && event.newValue === "true") {
        onboardingPending.value = false;
      }
      if (event.key === storageKey || event.key === null) load();
    });
  }
  // --- Legacy E2EE Sync & Cloud Workspace Hydration ---
  async function connectDatabase(key?: string) {
    if (syncBusy.value) return;
    syncBusy.value = true;
    error.value = "";
    const existingKey = key ?? syncKey.value;
    const secret = existingKey || newSyncKey();
    if (!validSyncKey(secret)) {
      syncBusy.value = false;
      throw new Error("Paste the complete private connection link.");
    }
    cloud?.close();
    cloud = null;
    syncConnected.value = false;
    const backup = JSON.stringify(data.value);
    if (secret !== syncKey.value || !existingKey)
      localStorage.setItem("expenses-before-sync", backup);
    const { CloudDatabase } = await import("@/lib/cloud");
    const candidate = new CloudDatabase(
      secret,
      (next) => {
        writeData(localStorage, next);
        // Never overwrite an active authenticated Cloud Workspace from a legacy E2EE listener.
        if (!(auth.isAuthenticated && workspace.activeWorkspace)) {
          load();
        }
      },
      (value) => {
        if (!(auth.isAuthenticated && workspace.activeWorkspace)) {
          syncStatus.value = value;
        }
      },
    );
    try {
      syncStatus.value = "Connecting…";
      await candidate.start(existingKey ? undefined : data.value);
      cloud = candidate;
      syncKey.value = secret;
      localStorage.setItem("expenses-sync-key", secret);
      localStorage.setItem(onboardingCompletedKey, "true");
      pendingConnection.value = "";
      syncConnected.value = true;
      await migrateUSD();
    } catch (reason) {
      candidate.close();
      syncStatus.value = "Could not connect";
      error.value = friendlyError(reason);
      throw reason;
    } finally {
      syncBusy.value = false;
    }
  }
  function hydrateFromCloudWorkspace(next: AppData) {
    data.value = sortAppData(parseBackup(JSON.stringify(next)));
    syncStatus.value = "Cloud workspace synced";
    onboardingPending.value = false;
  }

  // `flush: "sync"` ensures `data.value` (and derived `mode` / `isBusinessMode`) updates
  // in the same tick that `workspace.selectWorkspace()` sets `lastLoadedAppData`,
  // before route guards or `App.vue` render mode-specific UI.
  watch(
    () => workspace.lastLoadedAppData,
    (loaded) => {
      if (loaded && auth.isAuthenticated && workspace.activeWorkspace) {
        hydrateFromCloudWorkspace(loaded);
      }
    },
    { immediate: true, flush: "sync" },
  );

  // --- Serialized Write Pipeline (navigator.locks + Promise Queue) ---
  // `writes` serializes concurrent async mutations inside this tab, while `navigator.locks`
  // prevents two open tabs from interleaving `readData(localStorage)` -> mutate -> `writeData()`.
  let writes: Promise<void> = Promise.resolve();
  function assertCanDeleteRecord() {
    if (workspace.activeWorkspace && !workspace.can("delete_records")) {
      throw new Error("Store Owner or Store Admin permission is required to delete records.");
    }
  }

  async function change(
    update: (current: AppData) => void,
    allowConnecting = false,
    options?: { fullReplace?: boolean },
  ) {
    const commit = async () => {
      // Mirrors `firestore.rules` (`canWriteLedger`) so blocked workspaces fail fast with a clear toast.
      if (workspace.isWriteBlocked) {
        throw new Error(
          workspace.writeBlockedReason || "Write access is currently disabled.",
        );
      }
      const usingCloudWorkspace =
        auth.isAuthenticated && Boolean(workspace.activeWorkspace);
      // Only enforce legacy E2EE `syncKey` reconnection when operating outside a Cloud Workspace.
      if (!usingCloudWorkspace) {
        if (syncBusy.value && !allowConnecting)
          throw new Error("Wait for devices to connect.");
        if (syncKey.value && !cloud)
          throw new Error("Reconnect to your database in Data before saving.");
      }

      const next = usingCloudWorkspace
        ? parseBackup(JSON.stringify(data.value))
        : readData(localStorage);
      update(next);
      // Re-validate every mutation through `parseBackup` (`src/lib/storage.ts`) before persisting.
      const validated = sortAppData(parseBackup(JSON.stringify(next)));
      if (usingCloudWorkspace) {
        await workspace.persistAppDataToCloud(validated, options);
        data.value = validated;
        syncStatus.value = "Cloud workspace synced";
      } else if (cloud) {
        await cloud.save(validated);
      } else {
        writeData(localStorage, validated);
        load();
      }
    };
    const result = writes.then(async () => {
      try {
        if (typeof navigator !== "undefined" && navigator.locks) {
          await navigator.locks.request(storageKey, commit);
        } else {
          await commit();
        }
      } catch (reason) {
        throw new Error(`Changes were not saved. ${friendlyError(reason)}`);
      }
    });
    writes = result.catch(() => {});
    return result;
  }
  async function migrateUSD() {
    if (!data.value.expenses.some((item) => item.currency === "USD")) return;
    await rates.refresh();
    if (!rates.rate) {
      error.value =
        "Existing USD expenses need an exchange rate before conversion. Reconnect when online.";
      return;
    }
    const rate = rates.rate;
    const now = Date.now();
    await change((current) => {
      for (const expense of current.expenses) {
        if (expense.currency !== "USD") continue;
        expense.originalUSD = {
          amount: expense.amount,
          rate,
          date: rates.date,
        };
        const convertedTotal = Math.round(expense.amount / rate);
        for (const item of expense.items ?? []) {
          item.unitPrice = Math.round(item.unitPrice / rate);
          const maxLineGross = Math.round(
            (item.unitPrice * Math.round(item.quantity * 1000)) / 1000,
          );
          const convertedDiscount = Math.round((item.discount ?? 0) / rate);
          item.discount = Math.min(convertedDiscount, Math.max(0, maxLineGross - 1));
        }
        if (expense.items?.length)
          expense.adjustment = convertedTotal - itemsTotal(expense.items);
        expense.amount = convertedTotal;
        expense.currency = "NZD";
        expense.updatedAt = now;
      }
    }, true);
    message.value =
      "Existing USD expenses converted to NZD; originals kept in backup data.";
  }
  if (syncKey.value && !pendingConnection.value && !auth.isAuthenticated)
    void connectDatabase(syncKey.value).catch(() => {});
  else
    void migrateUSD().catch((reason) => {
      error.value = friendlyError(reason);
    });
  // --- Expenses, Receipts & Undo Buffer ---
  async function saveExpense(draft: ExpenseDraft, existing?: Expense) {
    await savePurchases([draft], existing);
  }
  async function savePurchases(drafts: ExpenseDraft[], existing?: Expense) {
    if (!drafts.length || drafts.length > 200)
      throw new Error("Add between 1 and 200 expenses.");
    if (existing && drafts.length !== 1)
      throw new Error("Editing an existing expense requires a single entry.");
    await change((current) => {
      if (existing && !current.expenses.some((item) => item.id === existing.id))
        throw new Error("This expense was removed in another tab.");
      for (const draft of drafts) {
        if (draft.currency !== "NZD")
          throw new Error(
            "Enter expenses in NZD. USD is a display conversion.",
          );
        rememberPurchase(current, draft, () => crypto.randomUUID());
      }
      const now = Date.now();
      const bizProfile = current.profile;
      const gstActive =
        bizProfile?.mode === "business" && Boolean(bizProfile.gstRegistered);
      const gstRate = bizProfile?.gstRatePercent ?? 15;
      const gstInc = bizProfile?.gstInclusive ?? true;

      const records = drafts.map((draft) => {
        const shouldComputeGst =
          gstActive && draft.gstIncluded !== false && draft.gstAmount === undefined;
        let finalAmount = draft.amount;
        let finalAdjustment = draft.adjustment;
        let gstFields: Partial<Expense> = {};
        if (shouldComputeGst) {
          // If editing an already grossed-up quick expense in GST-exclusive mode,
          // extract inclusive GST from the gross total so re-saving never compounds GST twice.
          const isEditingGrossQuickExpense =
            Boolean(existing?.gstIncluded) && !gstInc && !draft.items?.length;
          const gstAmount = calculateGst(
            draft.amount,
            gstRate,
            isEditingGrossQuickExpense ? true : gstInc,
          );
          if (!gstInc && !isEditingGrossQuickExpense) {
            finalAmount = draft.amount + gstAmount;
            if (draft.items?.length) {
              // Fold exclusive GST into `adjustment` so `itemsTotal(items) + adjustment === amount`
              // satisfies `parseBackup()` (`src/lib/storage.ts`).
              finalAdjustment = (draft.adjustment ?? 0) + gstAmount;
            }
          }
          gstFields = {
            gstIncluded: true,
            gstAmount,
          };
        }
        const record: Expense = {
          ...draft,
          ...gstFields,
          amount: finalAmount,
          ...(draft.items?.length ? { adjustment: finalAdjustment ?? 0 } : {}),
          id: existing?.id ?? crypto.randomUUID(),
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        return record;
      });
      current.expenses = [
        ...records,
        ...current.expenses.filter((item) => item.id !== existing?.id),
      ];
      // Sync inventory ledger (`src/lib/stock-ledger.ts`) when purchases restock items.
      for (const record of records) {
        if (record.affectsStock) {
          applyStockForExpense(current, record);
        } else if (existing) {
          reverseStockMovementsForSource(current, record.id);
        }
      }
    });
    message.value =
      drafts.length === 1 ? "Saved" : `${drafts.length} expenses saved`;
  }
  async function removeExpense(expense: Expense) {
    assertCanDeleteRecord();
    let removed: Expense[] = [];
    await change((current) => {
      removed = current.expenses.filter((item) => item.id === expense.id);
      current.expenses = current.expenses.filter(
        (item) => item.id !== expense.id,
      );
      reverseStockMovementsForSource(current, expense.id);
    });
    removedExpenses.value = removed;
    message.value = "Deleted · Undo in Data";
  }
  // --- Onboarding & Sandbox Demo Lifecycle ---
  function disconnectDatabase() {
    cloud?.close();
    cloud = null;
    localStorage.removeItem("expenses-sync-key");
    syncKey.value = "";
    syncConnected.value = false;
    pendingConnection.value = "";
    syncStatus.value = "This device only";
    error.value = "";
    message.value = t("sync.disconnectedToast");
  }
  function markOnboardingCompleted() {
    localStorage.setItem(onboardingCompletedKey, "true");
  }
  function closeOnboarding() {
    markOnboardingCompleted();
    onboardingPending.value = false;
  }
  function skipOnboarding() {
    closeOnboarding();
  }
  async function completeOnboardingSetup(
    payload: OnboardingSetupPayload,
  ): Promise<{ syncEnabled: boolean; syncKey: string }> {
    const now = Date.now();
    const targetMode: AppMode = payload.mode ?? payload.profile?.mode ?? "personal";
    const creatingAdditionalCloudWorkspace =
      auth.isAuthenticated &&
      (Boolean(workspace.activeWorkspace) || Boolean(payload.createNewWorkspace));

    if (creatingAdditionalCloudWorkspace) {
      if (auth.needsEmailVerification) {
        throw new Error(
          "Verify your email address before creating a new project.",
        );
      }
      const nextData = parseBackup(
        JSON.stringify(
          applyOnboardingSetupToAppData(emptyData(targetMode), payload, now),
        ),
      );

      await workspace.createNewWorkspaceFromData({
        initialData: nextData,
        businessSize: payload.businessSize ?? nextData.profile?.businessSize,
        planId: payload.billingPlanId,
        billingInterval: payload.billingInterval,
        billingEmail: payload.billingEmail,
        trialTermsAccepted: payload.trialTermsAccepted,
      });

      if (payload.ollama && isLocalDesktopApp()) {
        setOllamaHost(payload.ollama.host);
        setOllamaModel(payload.ollama.model);
      }

      hydrateFromCloudWorkspace(nextData);
      markOnboardingCompleted();
      onboardingPending.value = false;
      message.value = t("workspace.projectCreatedToast");
      return {
        syncEnabled: false,
        syncKey: "",
      };
    }

    // Build the prepared snapshot before persisting anything locally so a rejected cloud
    // provisioning call never leaves `localStorage` marked completed with unprovisioned data.
    // For authenticated users creating their first cloud workspace, start from clean `emptyData`
    // so stale local/sandbox records from another account can never leak into the new workspace.
    const baseDataForOnboarding = auth.isAuthenticated
      ? emptyData(targetMode)
      : parseBackup(JSON.stringify(data.value));
    const preparedSnapshot = sortAppData(
      parseBackup(
        JSON.stringify(
          applyOnboardingSetupToAppData(
            baseDataForOnboarding,
            payload,
            now,
          ),
        ),
      ),
    );

    if (auth.isAuthenticated && !auth.needsEmailVerification) {
      try {
        await workspace.createNewWorkspaceFromData({
          initialData: preparedSnapshot,
          businessSize: payload.businessSize ?? preparedSnapshot.profile?.businessSize,
          planId: payload.billingPlanId,
          billingInterval: payload.billingInterval,
          billingEmail: payload.billingEmail,
          trialTermsAccepted: payload.trialTermsAccepted,
        });
      } catch (reason) {
        if (targetMode === "business") {
          // Business workspaces require server provisioning (`functions/src/provisioning.ts`),
          // so surface any provisioning failure instead of silently leaving a broken local state.
          throw reason;
        }
        const errMsg = friendlyError(reason);
        if (
          errMsg.includes("closed for self-signup") ||
          errMsg.includes("invite-only") ||
          errMsg.includes("Verify your email")
        ) {
          throw reason;
        }
        // Keep local setup fallback for Personal mode if cloud is temporarily unreachable offline.
      }
    }

    if (auth.isAuthenticated && workspace.activeWorkspace) {
      hydrateFromCloudWorkspace(preparedSnapshot);
    } else {
      await change((current) => {
        applyOnboardingSetupToAppData(current, payload, now);
      });
    }

    if (payload.ollama && isLocalDesktopApp()) {
      setOllamaHost(payload.ollama.host);
      setOllamaModel(payload.ollama.model);
    }

    markOnboardingCompleted();

    if (payload.enableCloudSync && targetMode !== "business") {
      await connectDatabase();
      return {
        syncEnabled: true,
        syncKey: syncKey.value,
      };
    }

    onboardingPending.value = false;
    message.value = t("onboarding.setupCompleteToast");
    return {
      syncEnabled: false,
      syncKey: "",
    };
  }
  async function launchBusinessSandboxDemo(shopName = "Kauri Corner Café") {
    // Guard: never overwrite an authenticated cloud workspace with local demo records.
    if (auth.isAuthenticated && workspace.activeWorkspace) {
      throw new Error(
        "Sign out or switch to a test workspace before launching the sandbox demo.",
      );
    }
    const demo = createNzBusinessDemoData(shopName);
    writeData(localStorage, demo);
    load();
    sandboxDemoActive.value = true;
    closeOnboarding();
    message.value = t("onboarding.demoLaunchedToast");
  }
  // --- Backup Restore & Bulk Clear ---
  async function restore(source: string) {
    const backup = parseBackup(source);
    if (auth.isAuthenticated && workspace.activeWorkspace) {
      assertCanDeleteRecord();
      // Route cloud restore through the serialized `change()` queue with `fullReplace: true`
      // so concurrent writes never interleave and stale remote records are pruned.
      await change(
        (current) => {
          Object.assign(current, backup);
        },
        false,
        { fullReplace: true },
      );
    } else {
      await change((current) => Object.assign(current, backup));
    }
    removedExpenses.value = [];
    closeOnboarding();
    message.value = "Backup restored";
  }
  async function clearAll() {
    assertCanDeleteRecord();
    let removed: Expense[] = [];
    await change((current) => {
      removed = current.expenses;
      for (const expense of current.expenses) {
        reverseStockMovementsForSource(current, expense.id);
      }
      current.expenses = [];
    });
    removedExpenses.value = removed;
    editor.value = null;
    markOnboardingCompleted();
    message.value = "All expenses cleared";
  }
  async function undoDelete() {
    await change((current) => {
      const ids = new Set(current.expenses.map((item) => item.id));
      const toRestore = removedExpenses.value.filter((item) => !ids.has(item.id));
      current.expenses.push(...toRestore);
      // Re-apply stock restock movements that `removeExpense` previously reversed.
      for (const restoredExpense of toRestore) {
        if (restoredExpense.affectsStock) {
          applyStockForExpense(current, restoredExpense);
        }
      }
    });
    removedExpenses.value = [];
    message.value = "Restored";
  }
  // --- Shops / Suppliers, Products & Custom Categories ---
  async function saveShop(
    name: string,
    existing?: Shop,
    contact?: { phone?: string; email?: string; notes?: string },
  ) {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error(isBusinessMode.value ? "Enter a supplier name." : "Enter a shop name.");
    }
    await change((current) => {
      const duplicate = current.shops.find(
        (item) =>
          item.id !== existing?.id &&
          item.name.trim().toLowerCase() === trimmedName.toLowerCase(),
      );
      if (duplicate) {
        throw new Error(
          isBusinessMode.value
            ? `A supplier named "${trimmedName}" already exists.`
            : `A shop named "${trimmedName}" already exists.`,
        );
      }
      const shop = existing
        ? current.shops.find((item) => item.id === existing.id)
        : undefined;
      if (existing && !shop) throw new Error("Shop no longer exists.");
      const phone = contact?.phone?.trim();
      const email = contact?.email?.trim();
      const notes = contact?.notes;
      if (shop) {
        shop.name = trimmedName;
        if (contact !== undefined) {
          shop.phone = phone || undefined;
          shop.email = email || undefined;
          shop.notes = notes?.trim() ? notes : undefined;
        }
      } else {
        current.shops.push({
          id: crypto.randomUUID(),
          name: trimmedName,
          items: [],
          ...(phone ? { phone } : {}),
          ...(email ? { email } : {}),
          ...(notes?.trim() ? { notes } : {}),
        });
      }
    });
    message.value = isBusinessMode.value ? "Supplier saved" : "Shop saved";
  }
  async function removeShop(id: string) {
    assertCanDeleteRecord();
    await change((current) => {
      current.shops = current.shops.filter((shop) => shop.id !== id);
    });
  }
  async function saveLimit(amount: number | null) {
    await change((current) => {
      current.weeklyLimit = amount ?? 0;
    });
    message.value =
      amount === null ? "Weekly limit removed" : "Weekly limit saved";
  }
  async function saveProduct(product: Product) {
    await change((current) => {
      const duplicate = findProduct(
        current.products.filter((value) => value.id !== product.id),
        product.title,
      );
      if (duplicate)
        throw new Error("This product already exists. Use Merge instead.");
      const existingIdx = current.products.findIndex(
        (value) => value.id === product.id,
      );
      if (existingIdx >= 0) {
        const existing = current.products[existingIdx];
        const aliases = [
          ...new Set([...existing.aliases, existing.title, ...product.aliases]),
        ];
        // Replace the record cleanly so cleared optional fields (e.g. `sku`, `preferredSupplierId`) do not linger.
        current.products[existingIdx] = { ...product, aliases };
      } else {
        if (!workspace.canAddProduct(current.products.length)) {
          const max = workspace.activeWorkspace?.quotas?.maxProducts ?? 1000;
          throw new Error(
            `Catalog limit reached (${max} items on your current plan). Upgrade in Settings → Billing to add more products.`,
          );
        }
        current.products.push({ ...product, id: productId(product.title) });
      }
    });
  }
  async function bulkImportProducts(items: Array<Omit<Product, "id" | "aliases">>): Promise<number> {
    let added = 0;
    await change((current) => {
      const existingIds = new Set(current.products.map((p) => p.id));
      const existingTitles = new Set(current.products.map((p) => p.title.trim().toLowerCase()));
      for (const item of items) {
        const title = item.title.trim();
        if (!title) continue;
        const id = productId(title);
        if (existingIds.has(id) || existingTitles.has(title.toLowerCase())) continue;
        if (!workspace.canAddProduct(current.products.length)) {
          break;
        }
        existingIds.add(id);
        existingTitles.add(title.toLowerCase());
        current.products.push({
          ...item,
          id,
          title,
          aliases: [],
        });
        added += 1;
      }
    });
    if (added > 0) {
      message.value = `Imported ${added} product(s)`;
    }
    return added;
  }
  async function removeProduct(id: string) {
    assertCanDeleteRecord();
    await change((current) => {
      current.products = current.products.filter(
        (product) => product.id !== id,
      );
    });
  }
  async function mergeProducts(sourceId: string, targetId: string) {
    assertCanDeleteRecord();
    if (sourceId === targetId) throw new Error("Choose a different product.");
    await change((current) => {
      const source = current.products.find(
        (product) => product.id === sourceId,
      );
      const target = current.products.find(
        (product) => product.id === targetId,
      );
      if (!source || !target) throw new Error("Product no longer exists.");
      target.aliases = [
        ...new Set([...target.aliases, source.title, ...source.aliases]),
      ];
      if (source.trackStock || target.trackStock) {
        target.trackStock = true;
        target.stockQuantity =
          Math.round(((target.stockQuantity ?? 0) + (source.stockQuantity ?? 0)) * 1000) /
          1000;
      }
      for (const expense of current.expenses) {
        for (const item of expense.items ?? []) {
          if (item.productId === sourceId) item.productId = targetId;
        }
      }
      for (const sale of current.sales ?? []) {
        for (const item of sale.items ?? []) {
          if (item.productId === sourceId) item.productId = targetId;
        }
      }
      for (const movement of current.stockMovements ?? []) {
        if (movement.productId === sourceId) movement.productId = targetId;
      }
      current.products = current.products.filter(
        (product) => product.id !== sourceId,
      );
    });
  }
  async function saveCategory(category: CategoryDefinition) {
    await change((current) => {
      current.customCategories = current.customCategories ?? [];
      const trimmedName = category.name.trim();
      const existing = current.customCategories.find(
        (c) =>
          c.id === category.id ||
          c.name.toLowerCase() === trimmedName.toLowerCase(),
      );
      if (existing) {
        const previousName = existing.name;
        existing.name = trimmedName;
        existing.icon = category.icon;
        existing.color = category.color;
        // Cascade category renames across expenses, frequent payments, and category limits
        // so existing records stay linked and never fail `parseBackup()` validation later.
        if (previousName.toLowerCase() !== trimmedName.toLowerCase()) {
          const prevLower = previousName.toLowerCase();
          const now = Date.now();
          for (const expense of current.expenses) {
            if (expense.category.toLowerCase() === prevLower) {
              expense.category = trimmedName;
              expense.updatedAt = now;
            }
          }
          for (const frequent of current.frequentPayments ?? []) {
            if (frequent.category.toLowerCase() === prevLower) {
              frequent.category = trimmedName;
              frequent.updatedAt = now;
            }
          }
          for (const limit of current.categoryLimits ?? []) {
            if (limit.category.toLowerCase() === prevLower) {
              limit.category = trimmedName;
            }
          }
        }
      } else {
        current.customCategories.push({
          id: category.id || crypto.randomUUID(),
          name: trimmedName,
          icon: category.icon,
          color: category.color,
        });
      }
    });
    message.value = "Category saved";
  }
  async function removeCategory(id: string) {
    await change((current) => {
      const list = current.customCategories ?? [];
      const target = list.find((c) => c.id === id);
      current.customCategories = list.filter((c) => c.id !== id);
      if (!target) return;

      // Built-in categories remain valid even if a custom category shared their name.
      const builtInNames = new Set(
        [...categories, ...businessDefaultCategories].map((name) => name.toLowerCase()),
      );
      const removedNameLower = target.name.trim().toLowerCase();
      if (builtInNames.has(removedNameLower)) return;

      // Remap any expenses or recurring payments still pointing at the deleted custom category
      // so `parseBackup()` (`src/lib/storage.ts`) stays valid even when customCategories becomes empty.
      const fallbackCategory = "Other";
      for (const expense of current.expenses) {
        if (expense.category.trim().toLowerCase() === removedNameLower) {
          expense.category = fallbackCategory;
          expense.updatedAt = Date.now();
        }
      }
      for (const frequent of current.frequentPayments ?? []) {
        if (frequent.category.trim().toLowerCase() === removedNameLower) {
          frequent.category = fallbackCategory;
          frequent.updatedAt = Date.now();
        }
      }
    });
    message.value = "Category removed";
  }
  // --- Personal Accounts, Salary, Budgets, Frequent Payments & Savings ---
  function syncLegacyAccountsIntoList(
    current: AppData,
    config: FinancialAccounts,
  ): void {
    // Keep `accountsList` (`"global"` / `"nz"` entries) aligned with legacy `current.accounts`
    // so Personal Mode views reading either structure show the same initial balances.
    const list = current.accountsList ?? [];
    for (const acc of list) {
      if (acc.id === "global") {
        acc.initialBalance = config.globalInitialNZD;
      } else if (acc.id === "nz") {
        acc.initialBalance = config.nzInitialNZD;
      }
    }
  }

  async function saveAccounts(config: FinancialAccounts) {
    await change((current) => {
      current.accounts = {
        globalInitialNZD: config.globalInitialNZD,
        nzInitialNZD: config.nzInitialNZD,
        ...(config.globalInitialUSD !== undefined
          ? { globalInitialUSD: config.globalInitialUSD }
          : {}),
        ...(config.globalManualNZD !== undefined
          ? { globalManualNZD: config.globalManualNZD }
          : {}),
        updatedAt: Date.now(),
      };
      syncLegacyAccountsIntoList(current, config);
    });
    message.value = "Accounts updated";
  }

  async function saveSalary(
    weeklyAverageNZD: number,
    payDayOfWeek?: DayOfWeek,
    payDate?: string,
  ) {
    await change((current) => {
      let payDatePatch: { payDate?: string } = {};
      if (payDate !== undefined) {
        payDatePatch = { payDate };
      } else if (current.salary?.payDate) {
        payDatePatch = { payDate: current.salary.payDate };
      }

      current.salary = {
        weeklyAverageNZD,
        payDayOfWeek: payDayOfWeek ?? current.salary?.payDayOfWeek ?? 1,
        ...payDatePatch,
        updatedAt: Date.now(),
      };
    });
    message.value = "Weekly salary updated";
  }

  async function saveAccountsAndSalary(
    config: FinancialAccounts,
    weeklySalaryNZD: number,
    payDayOfWeek?: DayOfWeek,
    payDate?: string,
  ) {
    await change((current) => {
      current.accounts = {
        globalInitialNZD: config.globalInitialNZD,
        nzInitialNZD: config.nzInitialNZD,
        ...(config.globalInitialUSD !== undefined
          ? { globalInitialUSD: config.globalInitialUSD }
          : {}),
        ...(config.globalManualNZD !== undefined
          ? { globalManualNZD: config.globalManualNZD }
          : {}),
        updatedAt: Date.now(),
      };
      syncLegacyAccountsIntoList(current, config);

      let payDatePatch: { payDate?: string } = {};
      if (payDate !== undefined) {
        payDatePatch = { payDate };
      } else if (current.salary?.payDate) {
        payDatePatch = { payDate: current.salary.payDate };
      }

      current.salary = {
        weeklyAverageNZD: weeklySalaryNZD,
        payDayOfWeek: payDayOfWeek ?? current.salary?.payDayOfWeek ?? 1,
        ...payDatePatch,
        updatedAt: Date.now(),
      };
    });
    message.value = "Accounts and salary saved";
  }

  async function saveWeeklyBudgetAndSalary(
    weeklySalaryNZD: number,
    weeklyLimit: number,
    categoryLimits?: CategoryLimit[],
    payDayOfWeek?: DayOfWeek,
    payDate?: string,
  ) {
    await change((current) => {
      let payDatePatch: { payDate?: string } = {};
      if (payDate !== undefined) {
        payDatePatch = { payDate };
      } else if (current.salary?.payDate) {
        payDatePatch = { payDate: current.salary.payDate };
      }

      current.salary = {
        weeklyAverageNZD: weeklySalaryNZD,
        payDayOfWeek: payDayOfWeek ?? current.salary?.payDayOfWeek ?? 1,
        ...payDatePatch,
        updatedAt: Date.now(),
      };
      current.weeklyLimit = weeklyLimit;
      if (categoryLimits !== undefined) {
        current.categoryLimits = categoryLimits;
      }
    });
    message.value = "Weekly budget and salary saved";
  }

  async function saveCategoryLimits(
    limits: CategoryLimit[],
    syncTotalWeeklyLimit = true,
  ) {
    await change((current) => {
      current.categoryLimits = limits;
      if (syncTotalWeeklyLimit) {
        const sum = limits.reduce((acc, l) => acc + l.amount, 0);
        if (sum > 0) current.weeklyLimit = sum;
      }
    });
    message.value = "Structured weekly budget saved";
  }

  async function saveFrequentPayment(payment: FrequentPayment) {
    await change((current) => {
      current.frequentPayments = current.frequentPayments ?? [];
      const index = current.frequentPayments.findIndex(
        (p) => p.id === payment.id,
      );
      const now = Date.now();
      const item: FrequentPayment = {
        ...payment,
        id: payment.id || crypto.randomUUID(),
        createdAt: payment.createdAt || now,
        updatedAt: now,
      };
      if (index >= 0) {
        current.frequentPayments[index] = item;
      } else {
        current.frequentPayments.push(item);
      }
    });
    message.value = "Frequent payment saved";
  }

  async function removeFrequentPayment(id: string) {
    assertCanDeleteRecord();
    await change((current) => {
      current.frequentPayments = (current.frequentPayments ?? []).filter(
        (p) => p.id !== id,
      );
    });
    message.value = "Frequent payment removed";
  }

  async function toggleFrequentPayment(id: string) {
    await change((current) => {
      const item = (current.frequentPayments ?? []).find((p) => p.id === id);
      if (item) {
        item.active = !item.active;
        item.updatedAt = Date.now();
      }
    });
  }

  async function logFrequentPaymentAsExpense(id: string, logDate?: string) {
    const item = frequentPayments.value.find((p) => p.id === id);
    if (!item) throw new Error("Frequent payment not found");
    const targetDate = logDate || today();
    let loggedAmount = item.amount;

    await change((current) => {
      const bizProfile = current.profile;
      const gstActive =
        bizProfile?.mode === "business" && Boolean(bizProfile.gstRegistered);
      const gstRate = bizProfile?.gstRatePercent ?? 15;
      const gstInc = bizProfile?.gstInclusive ?? true;
      const gstAmount = gstActive ? calculateGst(item.amount, gstRate, gstInc) : 0;
      const finalAmount = gstActive && !gstInc ? item.amount + gstAmount : item.amount;
      loggedAmount = finalAmount;

      const draft: ExpenseDraft = {
        amount: finalAmount,
        currency: "NZD",
        category: item.category,
        merchant: item.name,
        note: `Recurring payment (${item.frequency})`,
        date: targetDate,
        accountId: item.accountId,
      };
      rememberPurchase(current, draft, () => crypto.randomUUID());
      const now = Date.now();
      current.expenses = [
        {
          ...draft,
          ...(gstActive ? { gstIncluded: true, gstAmount } : {}),
          id: crypto.randomUUID(),
          createdAt: now,
          updatedAt: now,
        },
        ...current.expenses,
      ];

      const currentItem = (current.frequentPayments ?? []).find(
        (p) => p.id === id,
      );
      if (currentItem) {
        currentItem.lastLoggedDate = targetDate;
        if (currentItem.nextDueDate) {
          currentItem.nextDueDate = nextDateAfterFrequency(
            currentItem.nextDueDate,
            currentItem.frequency,
          );
        }
        currentItem.updatedAt = now;
      }
    });
    message.value = t("frequent.logSuccess", {
      amount: displayMoney(loggedAmount),
      name: item.name,
    });
  }

  async function skipFrequentPayment(id: string) {
    const item = frequentPayments.value.find((p) => p.id === id);
    if (!item) throw new Error("Frequent payment not found");

    let updatedDueDate = item.nextDueDate;
    await change((current) => {
      const currentItem = (current.frequentPayments ?? []).find(
        (p) => p.id === id,
      );
      if (currentItem) {
        const now = Date.now();
        currentItem.lastSkippedDate = today();
        if (currentItem.nextDueDate) {
          currentItem.nextDueDate = nextDateAfterFrequency(
            currentItem.nextDueDate,
            currentItem.frequency,
          );
          updatedDueDate = currentItem.nextDueDate;
        }
        currentItem.updatedAt = now;
      }
    });
    message.value = t("frequent.skipSuccess", {
      name: item.name,
      date: updatedDueDate || today(),
    });
  }

  async function saveSavingsRecord(record: SavingsRecord) {
    await change((current) => {
      current.savingsRecords = current.savingsRecords ?? [];
      const index = current.savingsRecords.findIndex((s) => s.id === record.id);
      const now = Date.now();
      const item: SavingsRecord = {
        ...record,
        id: record.id || crypto.randomUUID(),
        createdAt: record.createdAt || now,
      };
      if (index >= 0) {
        current.savingsRecords[index] = item;
      } else {
        current.savingsRecords.push(item);
      }
    });
    message.value = "Savings deposit recorded";
  }

  async function removeSavingsRecord(id: string) {
    assertCanDeleteRecord();
    await change((current) => {
      current.savingsRecords = (current.savingsRecords ?? []).filter(
        (s) => s.id !== id,
      );
    });
    message.value = "Savings record removed";
  }

  async function toggleExpenseAccount(expenseId: string) {
    let nextLabel = "";
    await change((current) => {
      const item = current.expenses.find((e) => e.id === expenseId);
      if (!item) return;

      if (current.profile?.mode === "business") {
        // Cycle through active business accounts (`cash-till`, `biz-bank`, `eftpos`, etc.)
        // instead of overwriting with personal `"nz"` / `"global"` IDs.
        const accounts = (current.accountsList ?? []).filter((acc) => !acc.archived);
        if (accounts.length === 0) return;
        const currentIndex = accounts.findIndex((acc) => acc.id === item.accountId);
        const nextAccount = accounts[(currentIndex + 1) % accounts.length];
        item.accountId = nextAccount.id;
        item.updatedAt = Date.now();
        nextLabel = nextAccount.name;
        return;
      }

      item.accountId = item.accountId === "nz" ? "global" : "nz";
      item.updatedAt = Date.now();
      nextLabel = item.accountId === "nz" ? "NZ Account (Savings)" : "Global Account";
    });
    if (nextLabel) {
      message.value = `Moved to ${nextLabel}`;
    }
  }

  // --- Workspace Profile, Accounts & Mode Reset ---
  async function updateProfile(patch: Partial<WorkspaceProfile>) {
    await change((current) => {
      const base = current.profile ?? defaultProfile("personal");
      current.profile = {
        ...base,
        ...patch,
        updatedAt: Date.now(),
      };
    });
    message.value = "Profile saved";
  }

  async function saveWorkspaceAccount(account: WorkspaceAccount) {
    await change((current) => {
      const list =
        current.accountsList ??
        defaultAccountsForMode(
          current.profile?.mode ?? "personal",
          current.accounts,
        );
      const now = Date.now();
      const normalized: WorkspaceAccount = {
        ...account,
        id: account.id || crypto.randomUUID(),
        name: account.name.trim(),
        createdAt: account.createdAt || now,
        updatedAt: now,
      };
      const idx = list.findIndex((a) => a.id === normalized.id);
      if (idx >= 0) list[idx] = normalized;
      else list.push(normalized);
      current.accountsList = list;
      // Keep legacy global/nz accounts synced in Personal mode
      if (normalized.id === "global" && current.accounts) {
        current.accounts.globalInitialNZD = Math.max(0, normalized.initialBalance);
      } else if (normalized.id === "nz" && current.accounts) {
        current.accounts.nzInitialNZD = Math.max(0, normalized.initialBalance);
      }
    });
    message.value = "Account saved";
  }

  async function removeWorkspaceAccount(id: string) {
    assertCanDeleteRecord();
    await change((current) => {
      const list = current.accountsList ?? [];
      const activeRemaining = list.filter((a) => !a.archived && a.id !== id);
      if (activeRemaining.length === 0) {
        throw new Error("Keep at least one active account.");
      }
      const fallbackId = activeRemaining[0].id;
      const now = Date.now();
      // Reassign any transactions referencing the deleted account so `parseBackup()` stays valid.
      for (const expense of current.expenses) {
        if (expense.accountId === id) {
          expense.accountId = fallbackId;
          expense.updatedAt = now;
        }
      }
      for (const sale of current.sales ?? []) {
        if (sale.accountId === id) {
          sale.accountId = fallbackId;
          sale.updatedAt = now;
        }
      }
      for (const income of current.incomes ?? []) {
        if (income.accountId === id) {
          income.accountId = fallbackId;
          income.updatedAt = now;
        }
      }
      for (const frequent of current.frequentPayments ?? []) {
        if (frequent.accountId === id) {
          frequent.accountId = fallbackId;
          frequent.updatedAt = now;
        }
      }
      current.accountsList = list.filter((a) => a.id !== id);
    });
    message.value = "Account removed";
  }

  async function resetAndSwitchMode(targetMode?: AppMode) {
    // In cloud workspace sessions, mode belongs to the active Firestore workspace (`workspaces/{id}.mode`).
    // Wiping localStorage alone would leave `workspace.activeWorkspace` attached and out of sync.
    if (auth.isAuthenticated && workspace.activeWorkspace) {
      throw new Error(
        "Use the account menu in the sidebar to switch workspaces or create a new Personal / Business project.",
      );
    }
    if (syncConnected.value) {
      disconnectDatabase();
    }
    const fresh = emptyData(targetMode ?? "personal");
    writeData(localStorage, fresh);
    load();
    localStorage.removeItem(onboardingCompletedKey);
    sandboxDemoActive.value = false;
    removedExpenses.value = [];
    editor.value = null;
    saleEditor.value = null;
    incomeEditor.value = null;
    onboardingPending.value = true;
    message.value = t("settings.modeResetToast");
  }

  async function seedBusinessDemo(businessName?: string) {
    if (
      auth.isAuthenticated &&
      workspace.activeWorkspace &&
      workspace.activeWorkspace.mode !== "business"
    ) {
      throw new Error("Demo shop data can only be seeded inside a Business workspace.");
    }
    const demo = createNzBusinessDemoData(businessName);
    await change((current) => Object.assign(current, demo));
    markOnboardingCompleted();
    onboardingPending.value = false;
    message.value = t("business.demoLoadedToast");
  }

  // --- Personal Mode: Income, Goals & Payday Allocation ---
  async function saveIncome(
    entry: Omit<IncomeEntry, "id" | "createdAt" | "updatedAt">,
    existing?: IncomeEntry,
  ) {
    await change((current) => {
      current.incomes = current.incomes ?? [];
      const now = Date.now();
      const record: IncomeEntry = {
        ...entry,
        id: existing?.id ?? crypto.randomUUID(),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      current.incomes = [
        record,
        ...current.incomes.filter((i) => i.id !== record.id),
      ];
    });
    message.value = t("plan.incomeSaved");
  }

  async function removeIncome(id: string) {
    assertCanDeleteRecord();
    await change((current) => {
      current.incomes = (current.incomes ?? []).filter((i) => i.id !== id);
    });
    message.value = t("plan.incomeRemoved");
  }

  async function saveGoal(
    goal: Omit<GoalBucket, "id" | "createdAt" | "updatedAt"> & { id?: string },
  ) {
    await change((current) => {
      current.goals = current.goals ?? [];
      const now = Date.now();
      const idx = goal.id
        ? current.goals.findIndex((g) => g.id === goal.id)
        : -1;
      const existing = idx >= 0 ? current.goals[idx] : undefined;
      const next: GoalBucket = {
        ...goal,
        id: existing?.id ?? goal.id ?? crypto.randomUUID(),
        name: goal.name.trim(),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      if (idx >= 0) current.goals[idx] = next;
      else current.goals.push(next);
    });
    message.value = t("plan.goalSaved");
  }

  async function contributeToGoal(id: string, deltaCents: number) {
    await change((current) => {
      const target = (current.goals ?? []).find((g) => g.id === id);
      if (!target) throw new Error("Goal not found.");
      target.currentAmount = Math.max(0, target.currentAmount + deltaCents);
      target.updatedAt = Date.now();
    });
    message.value = t("plan.goalUpdated");
  }

  async function removeGoal(id: string) {
    assertCanDeleteRecord();
    await change((current) => {
      current.goals = (current.goals ?? []).filter((g) => g.id !== id);
    });
    message.value = t("plan.goalRemoved");
  }

  async function saveAllocationPlan(plan: AllocationPlan) {
    await change((current) => {
      current.allocationPlan = {
        billsPercent: plan.billsPercent,
        spendingPercent: plan.spendingPercent,
        savingsPercent: plan.savingsPercent,
        investPercent: plan.investPercent,
        updatedAt: Date.now(),
      };
    });
    message.value = t("plan.allocationSaved");
  }

  // --- Business Mode: Sales, Stock Movements & Daily Till Close ---
  async function saveSale(draft: SaleDraft, existing?: SaleEntry) {
    await change((current) => {
      current.sales = current.sales ?? [];
      if (existing && !current.sales.some((s) => s.id === existing.id)) {
        throw new Error("Sale no longer exists.");
      }
      const now = Date.now();
      const bizProfile = current.profile;
      const gstActive = Boolean(bizProfile?.gstRegistered);
      const gstRate = bizProfile?.gstRatePercent ?? 15;
      const gstInc = bizProfile?.gstInclusive ?? true;
      const shouldComputeGst =
        draft.gstAmount === undefined && gstActive && draft.gstIncluded !== false;

      let computedGst = 0;
      if (draft.gstAmount !== undefined) {
        computedGst = draft.gstAmount;
      } else if (shouldComputeGst) {
        computedGst = calculateGst(draft.amount, gstRate, gstInc);
      }

      // When a caller provides a net (GST-exclusive) amount without pre-computed GST,
      // gross up `amount` so stored revenue matches actual customer cash collected.
      const finalAmount =
        shouldComputeGst && !gstInc ? draft.amount + computedGst : draft.amount;

      const record: SaleEntry = {
        ...draft,
        amount: finalAmount,
        gstAmount: computedGst,
        gstIncluded: draft.gstIncluded ?? gstActive,
        id: existing?.id ?? crypto.randomUUID(),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      current.sales = [
        record,
        ...current.sales.filter((s) => s.id !== record.id),
      ];
      // Deduct sold item quantities via `src/lib/stock-ledger.ts`.
      applyStockForSale(current, record);
    });
    message.value = t("business.sales.savedToast");
  }

  async function removeSale(id: string) {
    assertCanDeleteRecord();
    await change((current) => {
      current.sales = (current.sales ?? []).filter((s) => s.id !== id);
      reverseStockMovementsForSource(current, id);
    });
    message.value = t("business.sales.deletedToast");
  }

  async function markSalePaid(
    id: string,
    paymentMethod?: SaleEntry["paymentMethod"],
    accountId?: string,
  ) {
    await change((current) => {
      const sale = (current.sales ?? []).find((s) => s.id === id);
      if (!sale) throw new Error("Sale not found.");
      sale.status = "paid";
      if (paymentMethod) sale.paymentMethod = paymentMethod;
      if (accountId) sale.accountId = accountId;
      sale.updatedAt = Date.now();
    });
    message.value = t("business.sales.markedPaidToast");
  }

  async function adjustProductStock(input: {
    productId: string;
    delta: number;
    reason: Extract<StockMovementReason, "adjustment" | "waste" | "stocktake" | "restock">;
    date?: string;
    note?: string;
    unitCost?: number;
  }) {
    await change((current) => {
      recordManualStockAdjustment(current, {
        productId: input.productId,
        delta: input.delta,
        reason: input.reason,
        date: input.date || today(),
        note: input.note,
        unitCost: input.unitCost,
      });
    });
    message.value = t("business.inventory.stockUpdatedToast");
  }

  async function saveDailyClose(record: DailyClose) {
    await change((current) => {
      current.dailyCloses = current.dailyCloses ?? [];
      current.dailyCloses = [
        record,
        ...current.dailyCloses.filter((d) => d.id !== record.id),
      ];
    });
    message.value = t("business.till.savedToast");
  }

  async function removeDailyClose(id: string) {
    assertCanDeleteRecord();
    await change((current) => {
      current.dailyCloses = (current.dailyCloses ?? []).filter((d) => d.id !== id);
    });
  }

  // --- Modal / Drawer Triggers ---
  function openExpense(
    mode: "quick" | "items" | "receipt" = "quick",
    source?: Expense,
  ) {
    prefillShop.value = "";
    entryMode.value = mode;
    repeat.value = source ?? null;
    editor.value = "new";
  }

  function openSale(existing?: SaleEntry) {
    saleEditor.value = existing ?? "new";
  }

  function openIncome(
    existing?: IncomeEntry | SavingsRecord,
    defaultAccountId?: string,
  ) {
    incomeDefaultAccountId.value = defaultAccountId ?? null;
    incomeEditor.value = existing ?? "new";
  }

  function openIncomeLogItem(item: IncomeLogItem) {
    const record =
      item.kind === "income"
        ? incomes.value.find((entry) => entry.id === item.id)
        : savingsRecords.value.find((entry) => entry.id === item.id);
    if (record) openIncome(record);
  }

  async function removeIncomeLogItem(item: IncomeLogItem) {
    if (item.kind === "income") {
      await removeIncome(item.id);
      return;
    }
    await removeSavingsRecord(item.id);
  }

  function openDailyClose() {
    dailyCloseOpen.value = true;
  }

  function openQuickPayment(direction: "out" | "in" = "out") {
    quickPaymentDirection.value = direction;
    quickPaymentOpen.value = true;
  }

  return {
    data,
    profile,
    mode,
    isBusinessMode,
    isPersonalMode,
    modeConfig,
    regionPreset,
    accountsList,
    activeAccountsList,
    incomes,
    incomeLog,
    reportCredits,
    monthIncomes,
    monthIncomeTotal,
    goals,
    allocationPlan,
    safeToSpend,
    runwayMonths,
    sales,
    todaySales,
    todaySalesTotal,
    monthSales,
    unpaidSales,
    monthBusinessPnL,
    allTimeBusinessPnL,
    dailyBreakEven,
    businessAccountBalances,
    businessTotalCash,
    lowStockProducts,
    stockValuation,
    stockMovements,
    dailyCloses,
    saleEditor,
    incomeEditor,
    incomeDefaultAccountId,
    dailyCloseOpen,
    quickPaymentOpen,
    quickPaymentDirection,
    openSale,
    openIncome,
    openIncomeLogItem,
    removeIncomeLogItem,
    openDailyClose,
    openQuickPayment,
    hydrateFromCloudWorkspace,
    updateProfile,
    saveWorkspaceAccount,
    removeWorkspaceAccount,
    resetAndSwitchMode,
    seedBusinessDemo,
    saveIncome,
    removeIncome,
    saveGoal,
    contributeToGoal,
    removeGoal,
    saveAllocationPlan,
    saveSale,
    removeSale,
    markSalePaid,
    adjustProductStock,
    saveDailyClose,
    removeDailyClose,
    expenses,
    shops,
    limits,
    customCategories,
    allCategories,
    categoryDefinitions,
    currencyExpenses,
    monthExpenses,
    monthTotal,
    weeklyLimit,
    payDayOfWeek,
    weekDate,
    weekStart,
    weekEnd,
    weekWeekdayRange,
    weekWeekdayRangeLong,
    weekTotal,
    weekExpenses,
    weekGlobalExpenses,
    weekNZExpenses,
    weekGlobalTotal,
    weekNZTotal,
    displayMoney,
    rates,
    products,
    saveProduct,
    bulkImportProducts,
    removeProduct,
    mergeProducts,
    saveCategory,
    removeCategory,
    migrateUSD,
    syncStatus,
    syncBusy,
    syncConnected,
    syncKey,
    pendingConnection,
    connectDatabase,
    disconnectDatabase,
    hasLocalData,
    showOnboarding,
    closeOnboarding,
    skipOnboarding,
    completeOnboardingSetup,
    launchBusinessSandboxDemo,
    month,
    currency,
    editor,
    repeat,
    prefillShop,
    entryMode,
    message,
    error,
    removedExpenses,
    openExpense,
    saveExpense,
    savePurchases,
    removeExpense,
    toggleExpenseAccount,
    restore,
    clearAll,
    undoDelete,
    saveShop,
    removeShop,
    saveLimit,
    accounts,
    salary,
    categoryLimits,
    frequentPayments,
    savingsRecords,
    balances,
    globalBalance,
    nzBalance,
    totalMoney,
    allTimeTotal,
    frequentWeeklyCommitment,
    frequentMonthlyCommitment,
    categoryBudgetProgress,
    initialGlobalNZD,
    initialGlobalUSD,
    allTimeBaselineComparison,
    monthBaselineComparison,
    saveAccounts,
    saveSalary,
    saveAccountsAndSalary,
    saveWeeklyBudgetAndSalary,
    saveCategoryLimits,
    saveFrequentPayment,
    removeFrequentPayment,
    toggleFrequentPayment,
    logFrequentPaymentAsExpense,
    skipFrequentPayment,
    isPaymentLoggedForWeek,
    isPaymentSkippedForWeek,
    previousWeek,
    nextWeek,
    resetToCurrentWeek,
    saveSavingsRecord,
    removeSavingsRecord,
    currencyOptions
  };
});
export function friendlyError(reason: unknown): string {
  return reason instanceof Error ? reason.message : "Please try again.";
}
