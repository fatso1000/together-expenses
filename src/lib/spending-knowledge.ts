/**
 * Spending-domain scope guard, regular-purchase price indexer, and compact Personal
 * and Business financial context formatters for AI prompts.
 *
 * Connected to:
 * - Used by `src/stores/ai-chat.ts` to build prompt context and `src/lib/ai-chat.ts`
 *   (`isSpendingRelatedQuery`) to reject off-topic queries before calling an LLM.
 * - Covered by `tests/spending-knowledge.test.ts` and `tests/ai-chat-store.test.ts`.
 */
import type { Expense } from "@/lib/types";

export interface RegularPurchaseItem {
  normalizedTitle: string;
  displayTitle: string;
  purchaseCount: number;
  totalSpentCents: number;
  averageUnitPriceCents: number;
  latestPriceCents: number;
  latestShop: string;
  latestDate: string;
  unit?: string;
  shopPrices: Record<string, number>;
}

export interface CompactFinancialSummary {
  currency: string;
  weekTotalNZD: number;
  weeklyLimitNZD: number;
  daysRemainingInWeek: number;
  dailyAllowanceNZD: number;
  pacingStatus: "under_budget" | "near_limit" | "exceeded";
  monthTotalNZD: number;
  salaryWeeklyNZD: number;
  activeRecurringWeeklyCommitmentNZD: number;
  topCategories: Array<{ category: string; amountNZD: number }>;
  accounts: {
    globalCapitalNZD: number;
    nzSavingsNZD: number;
    totalCapitalNZD: number;
    globalInitialNZD?: number;
    nzInitialNZD?: number;
    globalSpentNZD?: number;
    nzSpentNZD?: number;
    netWeeklyCashflowNZD: number;
  };
}

export interface ScopeCheckResult {
  isAllowed: boolean;
  reason?: string;
}

// Off-topic domains (coding, fantasy, trivia) rejected before invoking any AI provider.
// Allow common merchant/street names like "Burger King" and "Queen St".
const REJECT_PATTERNS: RegExp[] = [
  /\b(?:div|center a div|css|html|javascript|typescript|python|react|vue|json\b.*number|code\b.*function|algorithm|sql query)\b/i,
  /(?<!burger\s)\bking\b|\bqueen\b(?!\s+(?:st|street)\b)|\b(?:monarch|throne|emperor|conquer|magic|spell)\b/i,
  /\b(?:poem|song|story|fantasy|dragon|joke|riddle|trivia|capital of|who won|translate this text)\b/i,
];

// Personal and Business finance terms used to confirm intent for longer queries.
const FINANCIAL_KEYWORDS: RegExp[] = [
  /\b(?:spend|spending|spent|expense|expenses|cost|costs|budget|budgets|money|saving|savings|save|cut|shopping|cart|buy|bought|purchase|purchases|price|prices|cheap|cheaper|expensive|afford|bill|bills|subscription|subscriptions|salary|income|earn|earning|milk|groceries|petrol|fuel|coffee|food|rent|debt|cash|dollar|nzd|usd|account|accounts|balance|balances|manage|management|managing|improve|improvement|improvements|optimize|optimization|optimise|optimisation|health|wealth|capital|fund|funds|buffer|runway|emergency|transfer|allocation|cashflow|net worth|worth|finance|financial|finances|sale|sales|revenue|profit|margin|gst|ird|tax|stock|inventory|reorder|supplier|suppliers|till|float|eftpos|invoice|unpaid|cogs|overhead|breakeven|break-even|business|goal|goals|payday)\b/i,
];

export function isSpendingRelatedQuery(rawQuery: string): ScopeCheckResult {
  const query = rawQuery.trim();
  if (query.length === 0) {
    return { isAllowed: false, reason: "Query is empty" };
  }

  for (const pattern of REJECT_PATTERNS) {
    if (pattern.test(query)) {
      return {
        isAllowed: false,
        reason: "Query touches off-topic programming, fantasy, or non-financial domain.",
      };
    }
  }

  const hasFinancialIntent = FINANCIAL_KEYWORDS.some((kw) => kw.test(query));
  if (!hasFinancialIntent && query.length > 35) {
    return {
      isAllowed: false,
      reason: "Query does not appear related to spending, budgeting, or shopping.",
    };
  }

  return { isAllowed: true };
}

function normalizeTitle(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function indexRegularPurchases(expenses: Expense[]): RegularPurchaseItem[] {
  const map = new Map<string, RegularPurchaseItem>();
  const quantities = new Map<string, number>();

  for (const expense of expenses) {
    const items = expense.items || [];
    const shop = expense.merchant || "Unknown";
    const date = expense.date;

    for (const item of items) {
      const title = (item.title || "").trim();
      if (!title) continue;

      const norm = normalizeTitle(title);
      if (!norm) continue;

      const unitPrice = item.unitPrice || 0;
      const quantity = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 1;
      const lineCost = Math.max(0, Math.round(unitPrice * quantity) - (item.discount || 0));

      let existing = map.get(norm);
      if (!existing) {
        existing = {
          normalizedTitle: norm,
          displayTitle: title,
          purchaseCount: 0,
          totalSpentCents: 0,
          averageUnitPriceCents: 0,
          latestPriceCents: unitPrice,
          latestShop: shop,
          latestDate: date,
          unit: item.unit,
          shopPrices: {},
        };
        map.set(norm, existing);
      }

      existing.purchaseCount += 1;
      existing.totalSpentCents += lineCost;
      quantities.set(norm, (quantities.get(norm) ?? 0) + quantity);
      existing.shopPrices[shop] = unitPrice;

      if (!existing.latestDate || date >= existing.latestDate) {
        existing.latestDate = date;
        existing.latestPriceCents = unitPrice;
        existing.latestShop = shop;
      }
    }
  }

  for (const [norm, item] of map.entries()) {
    const totalQty = quantities.get(norm) ?? item.purchaseCount;
    if (totalQty > 0) {
      item.averageUnitPriceCents = Math.round(item.totalSpentCents / totalQty);
    }
  }

  return Array.from(map.values()).sort((a, b) => b.purchaseCount - a.purchaseCount);
}

export function findRelevantPurchases(
  index: RegularPurchaseItem[],
  query: string,
  limit: number = 5,
): RegularPurchaseItem[] {
  const normQuery = normalizeTitle(query);
  const words = normQuery.split(" ").filter((w) => w.length > 2);

  if (words.length === 0) {
    return index.slice(0, limit);
  }

  const scored = index.map((item) => {
    let score = 0;
    if (item.normalizedTitle.includes(normQuery) || normQuery.includes(item.normalizedTitle)) {
      score += 100;
    }
    for (const word of words) {
      if (item.normalizedTitle.includes(word)) {
        score += 25;
      }
    }
    return { item, score };
  });

  const matching = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || b.item.purchaseCount - a.item.purchaseCount)
    .map((s) => s.item);

  return matching.length > 0 ? matching.slice(0, limit) : index.slice(0, limit);
}

export interface BuildFinancialSummaryParams {
  weekTotalCents: number;
  weeklyLimitCents: number;
  daysRemaining: number;
  monthTotalCents: number;
  salaryWeeklyCents: number;
  frequentWeeklyCommitmentCents: number;
  topCategories: Array<{ category: string; amountCents: number }>;
  globalCapitalCents: number;
  nzSavingsCents: number;
  globalInitialCents?: number;
  nzInitialCents?: number;
  globalSpentCents?: number;
  nzSpentCents?: number;
}

export function buildCompactFinancialSummary(
  params: BuildFinancialSummaryParams,
): CompactFinancialSummary {
  const rawDays = Number.isFinite(params.daysRemaining) ? params.daysRemaining : 1;
  const safeDays = Math.max(1, Math.min(7, Math.round(rawDays)));
  const remainingAllowanceCents = Math.max(0, params.weeklyLimitCents - params.weekTotalCents);
  const dailyAllowanceNZD =
    params.weeklyLimitCents > 0 ? Math.round((remainingAllowanceCents / safeDays) / 100 * 10) / 10 : 0;

  let pacingStatus: "under_budget" | "near_limit" | "exceeded" = "under_budget";
  if (params.weeklyLimitCents > 0) {
    if (params.weekTotalCents >= params.weeklyLimitCents) {
      pacingStatus = "exceeded";
    } else if (params.weekTotalCents >= params.weeklyLimitCents * 0.85) {
      pacingStatus = "near_limit";
    }
  }

  const totalCapitalNZD = Math.round((params.globalCapitalCents + params.nzSavingsCents) / 100);
  const netWeeklyCashflowCents =
    params.salaryWeeklyCents - params.weekTotalCents - params.frequentWeeklyCommitmentCents;
  const netWeeklyCashflowNZD = Math.round(netWeeklyCashflowCents / 100);

  return {
    currency: "NZD",
    weekTotalNZD: Math.round(params.weekTotalCents / 100),
    weeklyLimitNZD: Math.round(params.weeklyLimitCents / 100),
    daysRemainingInWeek: safeDays,
    dailyAllowanceNZD,
    pacingStatus,
    monthTotalNZD: Math.round(params.monthTotalCents / 100),
    salaryWeeklyNZD: Math.round(params.salaryWeeklyCents / 100),
    activeRecurringWeeklyCommitmentNZD: Math.round(params.frequentWeeklyCommitmentCents / 100),
    topCategories: params.topCategories.map((c) => ({
      category: c.category,
      amountNZD: Math.round(c.amountCents / 100),
    })),
    accounts: {
      globalCapitalNZD: Math.round(params.globalCapitalCents / 100),
      nzSavingsNZD: Math.round(params.nzSavingsCents / 100),
      totalCapitalNZD,
      globalInitialNZD:
        params.globalInitialCents !== undefined
          ? Math.round(params.globalInitialCents / 100)
          : undefined,
      nzInitialNZD:
        params.nzInitialCents !== undefined
          ? Math.round(params.nzInitialCents / 100)
          : undefined,
      globalSpentNZD:
        params.globalSpentCents !== undefined
          ? Math.round(params.globalSpentCents / 100)
          : undefined,
      nzSpentNZD:
        params.nzSpentCents !== undefined
          ? Math.round(params.nzSpentCents / 100)
          : undefined,
      netWeeklyCashflowNZD,
    },
  };
}

export interface BusinessFinancialContextInput {
  shopName: string;
  monthLabel: string;
  todaySalesCents: number;
  grossRevenueCents: number;
  cogsCents: number;
  grossProfitCents: number;
  operatingExpensesCents: number;
  netProfitCents: number;
  netGstPayableCents: number;
  unpaidReceivablesCents: number;
  dailyRevenueTargetCents: number;
  totalCashCents: number;
  accountSummaries: Array<{ name: string; balanceCents: number }>;
  topExpenseCategories: Array<{ category: string; amountCents: number }>;
  lowStockItems: Array<{ title: string; stockQuantity: number; reorderLevel: number }>;
}

/**
 * Formats a concise Business Mode financial snapshot for the AI Advisor (`/chat`).
 * Connected to: `src/stores/ai-chat.ts` (when `expensesStore.isBusinessMode` is true).
 */
export function formatBusinessKnowledgeForPrompt(
  input: BusinessFinancialContextInput,
): string {
  const toDollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
  const accountsText = input.accountSummaries
    .map((acc) => `${acc.name}: ${toDollars(acc.balanceCents)}`)
    .join(", ");
  const categoriesText = input.topExpenseCategories
    .map((cat) => `${cat.category}: ${toDollars(cat.amountCents)}`)
    .join(", ");
  const lowStockText = input.lowStockItems
    .slice(0, 6)
    .map((item) => `- ${item.title} (${item.stockQuantity} left, reorder at ${item.reorderLevel})`)
    .join("\n");

  return `[BUSINESS_FINANCIAL_CONTEXT]
Shop: ${input.shopName} (${input.monthLabel}, NZD)
Today Sales: ${toDollars(input.todaySalesCents)} | Daily Break-Even Target: ${toDollars(input.dailyRevenueTargetCents)}
Month P&L: Revenue ${toDollars(input.grossRevenueCents)} | COGS ${toDollars(input.cogsCents)} | Gross Profit ${toDollars(input.grossProfitCents)} | Operating Expenses ${toDollars(input.operatingExpensesCents)} | Net Profit ${toDollars(input.netProfitCents)}
NZ GST & Receivables: Net GST Payable ${toDollars(input.netGstPayableCents)} | Unpaid Customer Tabs ${toDollars(input.unpaidReceivablesCents)}
Top Expense Categories: ${categoriesText || "None"}
[BUSINESS_ACCOUNTS]
Total Business Cash: ${toDollars(input.totalCashCents)} (${accountsText || "No accounts configured"})
[LOW_STOCK_ALERTS]
${lowStockText || "No low-stock items right now."}`;
}

export function formatKnowledgeForPrompt(
  summary: CompactFinancialSummary,
  relevantPurchases: RegularPurchaseItem[],
): string {
  const purchasesLines = relevantPurchases
    .map((p) => {
      const avgDollars = (p.averageUnitPriceCents / 100).toFixed(2);
      const shops = Object.entries(p.shopPrices)
        .map(([s, c]) => `${s}: $${(c / 100).toFixed(2)}`)
        .join(", ");
      return `- ${p.displayTitle} (${p.purchaseCount}x bought, avg $${avgDollars}, last at ${p.latestShop || "store"}${shops ? " | " + shops : ""})`;
    })
    .join("\n");

  const categories = summary.topCategories
    .map((c) => `${c.category}: $${c.amountNZD}`)
    .join(", ");

  const netCashflowSign =
    summary.accounts.netWeeklyCashflowNZD >= 0
      ? `+$${summary.accounts.netWeeklyCashflowNZD}`
      : `-$${Math.abs(summary.accounts.netWeeklyCashflowNZD)}`;

  const drawdownDetails =
    summary.accounts.globalSpentNZD !== undefined || summary.accounts.nzSpentNZD !== undefined
      ? ` | Spend: Global $${summary.accounts.globalSpentNZD ?? 0} NZD, NZ $${summary.accounts.nzSpentNZD ?? 0} NZD`
      : "";

  return `[FINANCIAL_CONTEXT]
Pacing: spent $${summary.weekTotalNZD}/$${summary.weeklyLimitNZD} NZD (${summary.daysRemainingInWeek} days left, daily allowance $${summary.dailyAllowanceNZD}, status: ${summary.pacingStatus})
Month: $${summary.monthTotalNZD} NZD | Income avg: $${summary.salaryWeeklyNZD}/wk | Fixed commitments: $${summary.activeRecurringWeeklyCommitmentNZD}/wk
Capital: Global $${summary.accounts.globalCapitalNZD} NZD | Local Savings $${summary.accounts.nzSavingsNZD} NZD
Top Categories: ${categories || "None"}
[ACCOUNT_MANAGEMENT]
Total Capital: $${summary.accounts.totalCapitalNZD} NZD (Global Capital: $${summary.accounts.globalCapitalNZD} NZD, Local NZ Savings: $${summary.accounts.nzSavingsNZD} NZD)
Net weekly cashflow: ${netCashflowSign} NZD (Income $${summary.salaryWeeklyNZD} - Week Spent $${summary.weekTotalNZD} - Fixed Commitments $${summary.activeRecurringWeeklyCommitmentNZD})${drawdownDetails}
[RELEVANT_PURCHASES]
${purchasesLines || "No regular purchase items logged yet."}`;
}
