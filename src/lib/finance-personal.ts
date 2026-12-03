/**
 * Personal finance calculations: payday allocation splits, safe-to-spend pacing,
 * goal bucket progress, emergency runway, and unified income/deposit logs.
 *
 * Connected to:
 * - Called by `src/stores/expenses.ts`, `PlanView.vue`, `AccountsView.vue`, and `ReportsView.vue`.
 * - Aggregates legacy `savingsRecords` alongside v5 `incomes` via `LEGACY_DEPOSIT_ACCOUNT_ID`.
 */
import type {
  AllocationPlan,
  Expense,
  FrequentPayment,
  GoalBucket,
  IncomeEntry,
  SavingsRecord,
} from "@/lib/types";
import { totalFrequentWeekly } from "@/lib/finance";

export const DEFAULT_ALLOCATION_PLAN: AllocationPlan = {
  billsPercent: 50,
  spendingPercent: 25,
  savingsPercent: 15,
  investPercent: 10,
};

export interface AllocationPreset {
  id: string;
  labelKey: string;
  descKey: string;
  plan: AllocationPlan;
}

export const ALLOCATION_PRESETS: readonly AllocationPreset[] = [
  {
    id: "balanced",
    labelKey: "plan.presets.balanced",
    descKey: "plan.presets.balancedDesc",
    plan: {
      billsPercent: 50,
      spendingPercent: 30,
      savingsPercent: 15,
      investPercent: 5,
    },
  },
  {
    id: "aggressive-saver",
    labelKey: "plan.presets.saver",
    descKey: "plan.presets.saverDesc",
    plan: {
      billsPercent: 45,
      spendingPercent: 20,
      savingsPercent: 20,
      investPercent: 15,
    },
  },
  {
    id: "wealth-builder",
    labelKey: "plan.presets.wealth",
    descKey: "plan.presets.wealthDesc",
    plan: {
      billsPercent: 40,
      spendingPercent: 20,
      savingsPercent: 15,
      investPercent: 25,
    },
  },
] as const;

export interface PaydayAllocationBreakdown {
  incomeCents: number;
  billsCents: number;
  spendingCents: number;
  savingsCents: number;
  investCents: number;
  totalPercent: number;
}

export function calculatePaydayAllocation(
  incomeCents: number,
  plan: AllocationPlan = DEFAULT_ALLOCATION_PLAN,
): PaydayAllocationBreakdown {
  const safeIncome = Math.max(0, Number.isFinite(incomeCents) ? Math.round(incomeCents) : 0);
  const billsCents = Math.round((safeIncome * plan.billsPercent) / 100);
  let spendingCents = Math.round((safeIncome * plan.spendingPercent) / 100);
  const savingsCents = Math.round((safeIncome * plan.savingsPercent) / 100);
  const investCents = Math.round((safeIncome * plan.investPercent) / 100);
  const totalPercent =
    plan.billsPercent +
    plan.spendingPercent +
    plan.savingsPercent +
    plan.investPercent;

  // When buckets total exactly 100%, fold any +/-1-2 cent rounding residual into spending
  // (when non-zero) so allocated buckets reconcile cleanly with `incomeCents`.
  if (totalPercent === 100 && safeIncome > 0) {
    const residual = safeIncome - (billsCents + spendingCents + savingsCents + investCents);
    if (residual !== 0 && spendingCents + residual >= 0) {
      spendingCents += residual;
    }
  }

  return {
    incomeCents: safeIncome,
    billsCents,
    spendingCents,
    savingsCents,
    investCents,
    totalPercent,
  };
}

export interface SafeToSpendSummary {
  safeToSpendCents: number;
  dailySafeToSpendCents: number;
  weeklyBaselineCents: number;
  reservedBillsCents: number;
  reservedGoalsCents: number;
  spentThisWeekCents: number;
  daysLeftInWeek: number;
  status: "healthy" | "tight" | "over";
}

export function calculateSafeToSpend(input: {
  weeklyIncomeCents: number;
  weeklyLimitCents: number;
  weekSpentCents: number;
  frequentPayments: FrequentPayment[];
  allocationPlan?: AllocationPlan;
  daysLeftInWeek: number;
}): SafeToSpendSummary {
  const safeDaysRaw = Number.isFinite(input.daysLeftInWeek) ? input.daysLeftInWeek : 1;
  const daysLeft = Math.max(1, Math.min(7, Math.round(safeDaysRaw)));
  const plan = input.allocationPlan ?? DEFAULT_ALLOCATION_PLAN;
  const reservedBillsCents = totalFrequentWeekly(input.frequentPayments);

  const hasIncome = input.weeklyIncomeCents > 0;
  const reservedGoalsCents = hasIncome
    ? Math.round(
        (input.weeklyIncomeCents * (plan.savingsPercent + plan.investPercent)) / 100,
      )
    : 0;

  let weeklyBaselineCents = 0;
  if (input.weeklyLimitCents > 0) {
    weeklyBaselineCents = input.weeklyLimitCents;
  } else if (hasIncome) {
    weeklyBaselineCents = Math.max(
      0,
      input.weeklyIncomeCents - reservedBillsCents - reservedGoalsCents,
    );
  }

  const safeToSpendCents = weeklyBaselineCents - input.weekSpentCents;
  const dailySafeToSpendCents =
    safeToSpendCents > 0 ? Math.round(safeToSpendCents / daysLeft) : 0;

  let status: "healthy" | "tight" | "over" = "healthy";
  if (weeklyBaselineCents > 0) {
    if (safeToSpendCents < 0) status = "over";
    else if (safeToSpendCents < weeklyBaselineCents * 0.2) status = "tight";
  }

  return {
    safeToSpendCents,
    dailySafeToSpendCents,
    weeklyBaselineCents,
    reservedBillsCents,
    reservedGoalsCents,
    spentThisWeekCents: input.weekSpentCents,
    daysLeftInWeek: daysLeft,
    status,
  };
}

export interface GoalProgress {
  goal: GoalBucket;
  remainingCents: number;
  percent: number;
  isComplete: boolean;
}

export function calculateGoalProgress(goal: GoalBucket): GoalProgress {
  const remainingCents = Math.max(0, goal.targetAmount - goal.currentAmount);
  const percent =
    goal.targetAmount > 0
      ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
      : 0;
  return {
    goal,
    remainingCents,
    percent,
    isComplete: goal.currentAmount >= goal.targetAmount && goal.targetAmount > 0,
  };
}

export function calculateRunwayMonths(
  liquidSavingsCents: number,
  monthlyBurnCents: number,
): number | null {
  if (monthlyBurnCents <= 0) return null;
  if (liquidSavingsCents <= 0) return 0;
  return Math.round((liquidSavingsCents / monthlyBurnCents) * 10) / 10;
}

export function totalIncome(incomes: IncomeEntry[]): number {
  return incomes.reduce((sum, entry) => sum + entry.amount, 0);
}

export interface IncomeLogItem {
  id: string;
  kind: "income" | "deposit";
  amount: number;
  date: string;
  note: string;
  createdAt: number;
  /** Present for kind "income" only; deposits have no source. */
  source?: IncomeEntry["source"];
  accountId: string;
}

/**
 * Account that legacy savings deposits were always credited to. Keeping this
 * explicit lets old deposits and new income entries share one log and one form.
 */
export const LEGACY_DEPOSIT_ACCOUNT_ID = "nz";

/**
 * Builds the single chronological income log shown on both Money Plan and
 * Accounts. Legacy `savingsRecords` are listed next to `incomes` so no
 * previously recorded deposit disappears.
 */
export function buildIncomeLog(
  incomes: IncomeEntry[],
  savingsRecords: SavingsRecord[],
): IncomeLogItem[] {
  const incomeItems: IncomeLogItem[] = incomes.map((entry) => ({
    id: entry.id,
    kind: "income",
    amount: entry.amount,
    date: entry.date,
    note: entry.note,
    createdAt: entry.createdAt,
    source: entry.source,
    accountId: entry.accountId,
  }));

  const depositItems: IncomeLogItem[] = savingsRecords.map((record) => ({
    id: record.id,
    kind: "deposit",
    amount: record.amount,
    date: record.date,
    note: record.note ?? "",
    createdAt: record.createdAt,
    accountId: LEGACY_DEPOSIT_ACCOUNT_ID,
  }));

  return [...incomeItems, ...depositItems].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
  );
}

/**
 * Every NZD inflow (income entries plus legacy deposits) in the shape the
 * Reports charts already understand, so reports match the balances.
 */
export function combineCreditsForReports(
  incomes: IncomeEntry[],
  savingsRecords: SavingsRecord[],
): SavingsRecord[] {
  const incomeCredits: SavingsRecord[] = incomes
    .filter((entry) => entry.currency === "NZD")
    .map((entry) => ({
      id: entry.id,
      amount: entry.amount,
      date: entry.date,
      note: entry.note,
      createdAt: entry.createdAt,
    }));

  return [...savingsRecords, ...incomeCredits];
}

export function calculatePersonalCashflow(
  incomes: IncomeEntry[],
  expenses: Expense[],
  savings: SavingsRecord[],
) {
  const nzdIncomes = incomes.filter((entry) => !entry.currency || entry.currency === "NZD");
  const nzdExpenses = expenses.filter((entry) => !entry.currency || entry.currency === "NZD");
  const incomeCents = totalIncome(nzdIncomes);
  const spentCents = nzdExpenses.reduce((sum, e) => sum + e.amount, 0);
  const savingsDepositsCents = savings.reduce((sum, s) => sum + s.amount, 0);
  const netCents = incomeCents - spentCents;
  const actualSavingsRate =
    incomeCents > 0 ? Math.round((netCents / incomeCents) * 100) : null;

  return {
    incomeCents,
    spentCents,
    savingsDepositsCents,
    netCents,
    actualSavingsRate,
  };
}
