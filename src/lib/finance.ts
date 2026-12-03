/**
 * Core financial, date, currency, period-bucketing, and CSV export utilities
 * shared across Personal and Business modes.
 *
 * Connected to:
 * - Consumed by `src/stores/expenses.ts`, `src/lib/finance-personal.ts`, `src/lib/finance-business.ts`,
 *   `src/lib/workspace-cloud.ts`, `src/lib/demo-data.ts`, and reporting views.
 * - Uses types from `src/lib/types.ts`.
 */
import type {
  Expense,
  Category,
  Currency,
  PaymentFrequency,
  FrequentPayment,
  FinancialAccounts,
  IncomeEntry,
  SavingsRecord,
  CategoryLimit,
  DayOfWeek,
} from "@/lib/types";
import { categories } from "@/lib/types";

// Matches positive decimal currency strings with up to 7 integer digits and 2 decimals.
const MONEY_INPUT_RE = /^\d{1,7}(\.\d{1,2})?$/;

// Matches explicit zero amounts such as "0", "0.00", "+0", or "-0.0".
const ZERO_MONEY_RE = /^[+-]?0(?:\.0{1,2})?$/;

// Matches leading spreadsheet formula characters (=, +, -, @, tab, CR) to prevent CSV injection.
const CSV_FORMULA_PREFIX_RE = /^[\s]*[=+@\-\t\r]/;

/**
 * Returns today's calendar date in local device time as YYYY-MM-DD (never UTC).
 */
export function today(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a strict YYYY-MM-DD string into a local Date at midnight, or null if invalid/empty.
 * Rejects calendar rollover (e.g. "2026-02-31") by verifying year/month/day round-trip.
 */
export function parseIsoDate(value: string | undefined | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Formats a Date into a YYYY-MM-DD string, or "" when null/invalid.
 */
export function formatIsoDate(value: Date | null | undefined): string {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    return "";
  }
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a user-entered positive dollar amount string into integer cents.
 */
export function parseMoney(value: string): number {
  const normalized = value.trim();
  if (!MONEY_INPUT_RE.test(normalized)) {
    throw new Error("Enter an amount with up to two decimal places.");
  }
  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (cents <= 0 || cents > 999999999) {
    throw new Error("Enter an amount greater than zero and below 10 million.");
  }
  return cents;
}

export function parseOptionalMoney(value: string): number {
  const normalized = value.trim();
  if (!normalized || ZERO_MONEY_RE.test(normalized)) return 0;
  return parseMoney(normalized);
}

export function money(cents: number, currency = "NZD"): string {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "code",
  }).format(cents / 100);
}

export function expensesInCurrency(
  expenses: Expense[],
  currency: Currency,
): Expense[] {
  return expenses.filter((expense) => (expense.currency ?? "NZD") === currency);
}

export function total(expenses: Expense[]): number {
  return expenses.reduce((sum, expense) => sum + expense.amount, 0);
}

export function categoryTotals(
  expenses: Expense[],
  categoryList?: readonly string[],
): { category: Category; amount: number; percent: number }[] {
  const sum = total(expenses);
  const allCats = categoryList ?? [
    ...new Set([...categories, ...expenses.map((e) => e.category)]),
  ];
  return allCats
    .map((category) => {
      const amount = total(
        expenses.filter((expense) => expense.category === category),
      );
      return { category, amount, percent: sum ? (amount / sum) * 100 : 0 };
    })
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

function parseYearMonth(month: string): [number, number] | null {
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  const [year, monthNum] = month.split("-").map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) {
    return null;
  }
  return [year, monthNum];
}

export function previousMonth(month: string): string {
  const parsed = parseYearMonth(month) ?? parseYearMonth(today().slice(0, 7))!;
  const [year, monthNumber] = parsed;
  // monthNumber is 1-based; JS Date months are 0-based, so (monthNumber - 2) steps back one month.
  const date = new Date(year, monthNumber - 2, 1);
  const outYear = date.getFullYear();
  const outMonth = String(date.getMonth() + 1).padStart(2, "0");
  return `${outYear}-${outMonth}`;
}

export function nextMonth(month: string): string {
  const parsed = parseYearMonth(month) ?? parseYearMonth(today().slice(0, 7))!;
  const [year, monthNumber] = parsed;
  // monthNumber is 1-based, so passing it directly to 0-based Date selects the following month.
  const date = new Date(year, monthNumber, 1);
  const outYear = date.getFullYear();
  const outMonth = String(date.getMonth() + 1).padStart(2, "0");
  return `${outYear}-${outMonth}`;
}

export function getMonthRange(month: string): { start: string; end: string } {
  const parsed = parseYearMonth(month);
  if (!parsed) {
    const fallback = today().slice(0, 7);
    return getMonthRange(fallback);
  }
  const [year, monthNum] = parsed;
  const lastDay = new Date(year, monthNum, 0).getDate();
  const mm = String(monthNum).padStart(2, "0");
  return {
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function getYearRange(yearStr: string): { start: string; end: string } {
  const year = Number(yearStr) || new Date().getFullYear();
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
  };
}

export function shiftDateByDays(isoDate: string, deltaDays: number): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return today();
  parsed.setDate(parsed.getDate() + deltaDays);
  return formatIsoDate(parsed);
}

export function daysBetweenInclusive(start: string, end: string): number {
  const startDate = parseIsoDate(start);
  const endDate = parseIsoDate(end);
  if (!startDate || !endDate) return 1;
  const diffMs = endDate.getTime() - startDate.getTime();
  const days = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, days);
}

export function filterByDateRange<T extends { date: string }>(
  items: T[],
  start?: string,
  end?: string,
): T[] {
  return items.filter((item) => {
    if (!item.date) return false;
    if (start && item.date < start) return false;
    if (end && item.date > end) return false;
    return true;
  });
}

export function getPreviousPeriodRange(
  mode: "week" | "month" | "year" | "custom",
  start: string,
  end: string,
): { start: string; end: string } {
  if (mode === "month") {
    const prev = previousMonth(start.slice(0, 7));
    return getMonthRange(prev);
  }
  if (mode === "year") {
    const prevYear = String((Number(start.slice(0, 4)) || new Date().getFullYear()) - 1);
    return getYearRange(prevYear);
  }
  const days = daysBetweenInclusive(start, end);
  const prevEnd = shiftDateByDays(start, -1);
  const prevStart = shiftDateByDays(prevEnd, -(days - 1));
  return { start: prevStart, end: prevEnd };
}

export interface PeriodSavingsSummary {
  totalSpent: number;
  globalSpent: number;
  nzSpent: number;
  recordedSavings: number;
  savingsCount: number;
  netNzSavings: number;
  netCashflow: number;
  estimatedIncome: number;
  estimatedSurplus: number;
  savingsRatePercent: number | null;
  daysCount: number;
  dailyAverageSpend: number;
  previousSpent: number;
  previousSavings: number;
  spentDeltaPercent: number | null;
  savingsDeltaPercent: number | null;
}

export function calculatePeriodSavingsSummary(params: {
  expenses: Expense[];
  savingsRecords: SavingsRecord[];
  start?: string;
  end?: string;
  weeklySalaryNZD?: number;
  previousExpenses?: Expense[];
  previousSavingsRecords?: SavingsRecord[];
}): PeriodSavingsSummary {
  const nzdExpenses = params.expenses.filter((e) => e.currency === "NZD");
  const globalSpent = total(nzdExpenses.filter((e) => e.accountId !== "nz"));
  const nzSpent = total(nzdExpenses.filter((e) => e.accountId === "nz"));
  const totalSpent = globalSpent + nzSpent;

  const recordedSavings = params.savingsRecords.reduce((sum, s) => sum + s.amount, 0);
  const savingsCount = params.savingsRecords.length;
  const netNzSavings = recordedSavings - nzSpent;
  const netCashflow = recordedSavings - totalSpent;

  let daysCount = 1;
  if (params.start && params.end) {
    daysCount = daysBetweenInclusive(params.start, params.end);
  } else {
    const allDates = [
      ...nzdExpenses.map((e) => e.date),
      ...params.savingsRecords.map((s) => s.date),
    ].sort();
    if (allDates.length >= 2) {
      daysCount = daysBetweenInclusive(allDates[0], allDates[allDates.length - 1]);
    }
  }

  const dailyAverageSpend = Math.round(totalSpent / Math.max(1, daysCount));
  const weeklySalary = params.weeklySalaryNZD ?? 0;
  const estimatedIncome =
    weeklySalary > 0 ? Math.round((weeklySalary / 7) * daysCount) : 0;
  const estimatedSurplus = estimatedIncome > 0 ? estimatedIncome - totalSpent : 0;

  let savingsRatePercent: number | null = null;
  if (estimatedIncome > 0) {
    const savedBase = recordedSavings > 0 ? recordedSavings : Math.max(0, estimatedSurplus);
    savingsRatePercent = Math.round((savedBase / estimatedIncome) * 100);
  } else if (recordedSavings > 0 || totalSpent > 0) {
    const combinedFlow = recordedSavings + totalSpent;
    savingsRatePercent = combinedFlow > 0 ? Math.round((recordedSavings / combinedFlow) * 100) : null;
  }

  const previousSpent = total(
    (params.previousExpenses ?? []).filter((e) => e.currency === "NZD"),
  );
  const previousSavings = (params.previousSavingsRecords ?? []).reduce(
    (sum, s) => sum + s.amount,
    0,
  );

  const spentDeltaPercent =
    previousSpent > 0
      ? Math.round(((totalSpent - previousSpent) / previousSpent) * 100)
      : null;
  const savingsDeltaPercent =
    previousSavings > 0
      ? Math.round(((recordedSavings - previousSavings) / previousSavings) * 100)
      : null;

  return {
    totalSpent,
    globalSpent,
    nzSpent,
    recordedSavings,
    savingsCount,
    netNzSavings,
    netCashflow,
    estimatedIncome,
    estimatedSurplus,
    savingsRatePercent,
    daysCount,
    dailyAverageSpend,
    previousSpent,
    previousSavings,
    spentDeltaPercent,
    savingsDeltaPercent,
  };
}

export interface PeriodBucketPoint {
  key: string;
  label: string;
  spent: number;
  savings: number;
  net: number;
  cumulativeSpent: number;
  cumulativeSavings: number;
}

export function buildPeriodBuckets(
  expenses: Expense[],
  savingsRecords: SavingsRecord[],
  start?: string,
  end?: string,
): { granularity: "day" | "week" | "month"; points: PeriodBucketPoint[] } {
  const nzdExpenses = expenses.filter((e) => e.currency === "NZD");
  const allDates = [
    ...nzdExpenses.map((e) => e.date),
    ...savingsRecords.map((s) => s.date),
  ].sort();

  const rangeStart = start || allDates[0];
  const rangeEnd = end || allDates[allDates.length - 1];
  if (!rangeStart || !rangeEnd) {
    return { granularity: "day", points: [] };
  }

  const totalDays = daysBetweenInclusive(rangeStart, rangeEnd);
  let granularity: "day" | "week" | "month" = "month";
  if (totalDays <= 35) {
    granularity = "day";
  } else if (totalDays <= 130) {
    granularity = "week";
  }

  const bucketKeyForDate = (isoDate: string): string => {
    if (granularity === "day") return isoDate;
    if (granularity === "month") return isoDate.slice(0, 7);
    return getWeekStart(isoDate, 1);
  };

  const formatBucketLabel = (key: string): string => {
    if (granularity === "month") {
      const [y, m] = key.split("-").map(Number);
      if (y && m) {
        return new Date(y, m - 1, 1).toLocaleDateString("en", {
          month: "short",
          year: totalDays > 365 ? "2-digit" : undefined,
        });
      }
      return key;
    }
    const parsed = parseIsoDate(key);
    if (!parsed) return key;
    return parsed.toLocaleDateString("en", { month: "short", day: "numeric" });
  };

  const spentMap = new Map<string, number>();
  const savingsMap = new Map<string, number>();

  for (const exp of nzdExpenses) {
    const key = bucketKeyForDate(exp.date);
    spentMap.set(key, (spentMap.get(key) ?? 0) + exp.amount);
  }
  for (const sav of savingsRecords) {
    const key = bucketKeyForDate(sav.date);
    savingsMap.set(key, (savingsMap.get(key) ?? 0) + sav.amount);
  }

  // Generate contiguous buckets when range is bounded & reasonable
  const keys = new Set<string>([...spentMap.keys(), ...savingsMap.keys()]);
  if (granularity === "day" && totalDays <= 35) {
    for (let i = 0; i < totalDays; i++) {
      keys.add(shiftDateByDays(rangeStart, i));
    }
  } else if (granularity === "week" && totalDays <= 130) {
    let cursor = getWeekStart(rangeStart, 1);
    const limitEnd = getWeekStart(rangeEnd, 1);
    let safety = 0;
    while (cursor <= limitEnd && safety < 30) {
      keys.add(cursor);
      cursor = shiftDateByDays(cursor, 7);
      safety++;
    }
  } else if (granularity === "month") {
    let cursor = rangeStart.slice(0, 7);
    const limitEnd = rangeEnd.slice(0, 7);
    let safety = 0;
    while (cursor <= limitEnd && safety < 36) {
      keys.add(cursor);
      cursor = nextMonth(cursor);
      safety++;
    }
  }

  const sortedKeys = [...keys].sort();
  let cumulativeSpent = 0;
  let cumulativeSavings = 0;

  const points: PeriodBucketPoint[] = sortedKeys.map((key) => {
    const spent = spentMap.get(key) ?? 0;
    const savings = savingsMap.get(key) ?? 0;
    cumulativeSpent += spent;
    cumulativeSavings += savings;
    return {
      key,
      label: formatBucketLabel(key),
      spent,
      savings,
      net: savings - spent,
      cumulativeSpent,
      cumulativeSavings,
    };
  });

  return { granularity, points };
}

export function frequencyToWeekly(
  amount: number,
  frequency: PaymentFrequency,
): number {
  if (frequency === "weekly") return amount;
  if (frequency === "fortnightly") return Math.round(amount / 2);
  if (frequency === "monthly") return Math.round((amount * 12) / 52);
  if (frequency === "yearly") return Math.round(amount / 52);
  return amount;
}

export function frequencyToMonthly(
  amount: number,
  frequency: PaymentFrequency,
): number {
  if (frequency === "monthly") return amount;
  if (frequency === "weekly") return Math.round((amount * 52) / 12);
  if (frequency === "fortnightly") return Math.round((amount * 26) / 12);
  if (frequency === "yearly") return Math.round(amount / 12);
  return amount;
}

export function totalFrequentWeekly(payments: FrequentPayment[]): number {
  return payments
    .filter((p) => p.active)
    .reduce((sum, p) => sum + frequencyToWeekly(p.amount, p.frequency), 0);
}

export function totalFrequentMonthly(payments: FrequentPayment[]): number {
  return payments
    .filter((p) => p.active)
    .reduce((sum, p) => sum + frequencyToMonthly(p.amount, p.frequency), 0);
}

export function nextDateAfterFrequency(
  currentDate: string,
  frequency: PaymentFrequency,
): string {
  const [year, month, day] = currentDate.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12, 0, 0);

  if (frequency === "weekly") {
    date.setDate(date.getDate() + 7);
  } else if (frequency === "fortnightly") {
    date.setDate(date.getDate() + 14);
  } else if (frequency === "monthly") {
    const targetMonth = date.getMonth() + 1;
    date.setMonth(targetMonth);
    // If day overflowed into following month (e.g. Jan 31 -> Mar 3), clamp to last day of target month
    if (date.getMonth() !== targetMonth % 12) {
      date.setDate(0);
    }
  } else if (frequency === "yearly") {
    const originalMonth = date.getMonth();
    date.setFullYear(date.getFullYear() + 1);
    // Clamp leap-day (Feb 29 -> Mar 1 in non-leap year) back to Feb 28.
    if (date.getMonth() !== originalMonth) {
      date.setDate(0);
    }
  }
  return formatIsoDate(date);
}

export function getWeekStart(
  dateStr?: string,
  payDayOfWeek: DayOfWeek = 1,
): string {
  const hasValidBase =
    Boolean(dateStr) && !isNaN(new Date(`${dateStr}T12:00:00`).getTime());
  const base = hasValidBase && dateStr ? dateStr : today();
  // Anchor at local noon so DST transitions never shift the calendar date.
  const date = new Date(`${base}T12:00:00`);
  const currentDay = date.getDay();
  const diff = (currentDay - payDayOfWeek + 7) % 7;
  date.setDate(date.getDate() - diff);
  return formatIsoDate(date);
}

export function getWeekEnd(weekStartStr: string): string {
  const hasValidBase =
    Boolean(weekStartStr) &&
    !isNaN(new Date(`${weekStartStr}T12:00:00`).getTime());
  const base = hasValidBase ? weekStartStr : today();
  const end = new Date(`${base}T12:00:00`);
  end.setDate(end.getDate() + 6);
  return formatIsoDate(end);
}

export function getWeekDays(weekStartStr: string): Array<{
  date: string;
  dayIndex: number;
  shortLabel: string;
  longLabel: string;
}> {
  const hasValidBase =
    Boolean(weekStartStr) &&
    !isNaN(new Date(`${weekStartStr}T12:00:00`).getTime());
  const base = hasValidBase ? weekStartStr : today();
  const start = new Date(`${base}T12:00:00`);
  const shortNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const longNames = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];

  return Array.from({ length: 7 }, (_, i) => {
    const current = new Date(start);
    current.setDate(start.getDate() + i);
    const dayIndex = current.getDay();
    return {
      date: formatIsoDate(current),
      dayIndex,
      shortLabel: shortNames[dayIndex],
      longLabel: longNames[dayIndex],
    };
  });
}

export function formatWeekdayRange(
  weekStartStr: string,
  weekEndStr: string,
  short = true,
): string {
  const start = new Date(`${weekStartStr}T12:00:00`);
  const end = new Date(`${weekEndStr}T12:00:00`);
  const shortNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const longNames = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return "";
  }

  if (short) {
    return `${shortNames[start.getDay()]}–${shortNames[end.getDay()]}`;
  }
  return `${longNames[start.getDay()]}–${longNames[end.getDay()]}`;
}

export function isDateInWeek(
  date: string,
  weekStart: string,
  weekEnd: string,
): boolean {
  return Boolean(date && date >= weekStart && date <= weekEnd);
}

export function calculateAccountBalances(
  accounts: FinancialAccounts,
  expenses: Expense[],
  savings: SavingsRecord[] = [],
  incomes: Pick<IncomeEntry, "amount" | "currency" | "accountId">[] = [],
): {
  globalBalance: number;
  nzBalance: number;
  totalMoney: number;
  globalSpent: number;
  nzSpent: number;
  totalSavings: number;
  totalIncomes: number;
} {
  const globalInitial = accounts.globalInitialNZD ?? 0;
  const nzInitial = accounts.nzInitialNZD ?? 0;

  let globalSpent = 0;
  let nzSpent = 0;

  for (const exp of expenses) {
    if (exp.currency !== "NZD") continue;
    if (exp.accountId === "nz") {
      nzSpent += exp.amount;
    } else {
      globalSpent += exp.amount;
    }
  }

  // Income entries follow the same routing rule as expenses: "nz" is the
  // savings account, every other account id counts toward the everyday account.
  let globalIncomes = 0;
  let nzIncomes = 0;

  for (const income of incomes) {
    if (income.currency !== "NZD") continue;
    if (income.accountId === "nz") {
      nzIncomes += income.amount;
    } else {
      globalIncomes += income.amount;
    }
  }

  const totalSavings = savings.reduce((acc, s) => acc + s.amount, 0);
  const globalBalance = globalInitial + globalIncomes - globalSpent;
  const nzBalance = nzInitial + totalSavings + nzIncomes - nzSpent;
  const totalMoney = globalBalance + nzBalance;

  return {
    globalBalance,
    nzBalance,
    totalMoney,
    globalSpent,
    nzSpent,
    totalSavings,
    totalIncomes: globalIncomes + nzIncomes,
  };
}

export function compareSpendWithInitial(
  spentAmount: number,
  initialGlobalNZD: number,
): {
  difference: number;
  spentPercent: number;
  isOverInitial: boolean;
  remaining: number;
} {
  const remaining = initialGlobalNZD - spentAmount;
  const difference = spentAmount - initialGlobalNZD;
  const spentPercent =
    initialGlobalNZD > 0 ? (spentAmount / initialGlobalNZD) * 100 : 0;
  const isOverInitial = spentAmount > initialGlobalNZD;

  return {
    difference,
    spentPercent,
    isOverInitial,
    remaining,
  };
}

export function calculateCategoryBudgetStatus(
  categoryLimits: CategoryLimit[],
  expenses: Expense[],
): {
  category: string;
  limit: number;
  spent: number;
  remaining: number;
  percent: number;
  status: "under" | "near" | "over";
}[] {
  return categoryLimits.map((item) => {
    const spent = total(
      expenses.filter(
        (e) =>
          e.currency === "NZD" &&
          e.category.toLowerCase() === item.category.toLowerCase(),
      ),
    );
    const percent = item.amount > 0 ? (spent / item.amount) * 100 : 0;
    const remaining = Math.max(0, item.amount - spent);
    let status: "under" | "near" | "over" = "under";
    if (percent >= 100) {
      status = "over";
    } else if (percent >= 80) {
      status = "near";
    }

    return {
      category: item.category,
      limit: item.amount,
      spent,
      remaining,
      percent,
      status,
    };
  });
}

export function csv(expenses: Expense[]): string {
  function cell(value: string): string {
    // Spreadsheet applications can execute cells starting with formula characters.
    const safe = CSV_FORMULA_PREFIX_RE.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  }
  const rows = [
    [
      "Date",
      "Merchant",
      "Category",
      "Account",
      "Amount",
      "Currency",
      "Note",
      "Items",
      "Discount",
    ],
  ];
  for (const expense of expenses) {
    const discountAmount =
      expense.adjustment && expense.adjustment < 0
        ? Math.abs(expense.adjustment)
        : (expense.adjustment ?? 0);
    const accountLabel =
      expense.accountId === "nz" ? "NZ Account" : "Global Account";
    rows.push([
      expense.date,
      expense.merchant,
      expense.category,
      accountLabel,
      (expense.amount / 100).toFixed(2),
      expense.currency,
      expense.note,
      (expense.items ?? [])
        .map(
          (item) =>
            `${item.title}: ${item.quantity} x ${(item.unitPrice / 100).toFixed(2)}; size ${item.size ?? 1} ${item.unit ?? "each"}; discount ${((item.discount ?? 0) / 100).toFixed(2)}`,
        )
        .join("; "),
      (discountAmount / 100).toFixed(2),
    ]);
  }
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

export function downloadFile(
  filename: string,
  content: string,
  type: string,
): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari may consume the download URL after the click handler has returned.
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function signedMoney(value: string): number {
  const normalized = value.trim();
  if (!normalized || ZERO_MONEY_RE.test(normalized)) return 0;
  const negative = normalized.startsWith("-");
  const absolute = normalized.replace(/^[+-]/, "");
  return (negative ? -1 : 1) * parseMoney(absolute);
}

