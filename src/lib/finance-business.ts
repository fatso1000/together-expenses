/**
 * Business finance calculations: NZ GST (15%), P&L Lite, daily break-even,
 * stock valuation, supplier reorder lists, till close math, and IRD GST periods.
 *
 * Connected to:
 * - Called by `src/stores/expenses.ts` (derived business KPIs), `SalesView.vue`,
 *   `BusinessReportsView.vue`, `ProductsView.vue`, and `src/lib/demo-data.ts`.
 * - Uses integer cents and date helpers from `src/lib/finance.ts` and types from `src/lib/types.ts`.
 */
import type {
  DailyClose,
  Expense,
  FrequentPayment,
  PaymentMethod,
  Product,
  SaleEntry,
  SaleItem,
  Shop,
  WorkspaceAccount,
} from "@/lib/types";
import {
  formatIsoDate,
  parseIsoDate,
  today,
  totalFrequentMonthly,
} from "@/lib/finance";

/**
 * Deterministic NZ GST calculation in integer cents.
 * - GST-inclusive (NZ standard retail): at 15%, GST = amount * 15 / 115 (exact 3/23).
 * - GST-exclusive: GST = amount * rate / 100.
 */
export function calculateGst(
  amountCents: number,
  ratePercent = 15,
  inclusive = true,
): number {
  if (amountCents <= 0 || ratePercent <= 0) return 0;
  if (inclusive) {
    return Math.round((amountCents * ratePercent) / (100 + ratePercent));
  }
  return Math.round((amountCents * ratePercent) / 100);
}

export function saleItemsTotal(items: SaleItem[]): number {
  return items.reduce((sum, item) => {
    // Scale fractional quantities by 1000 before dividing to match `lineTotal` (`src/lib/purchases.ts`).
    const gross = Math.round((item.unitPrice * Math.round(item.quantity * 1000)) / 1000);
    const discount = item.discount ?? 0;
    return sum + Math.max(0, gross - discount);
  }, 0);
}

export function saleItemsCostTotal(items: SaleItem[]): number {
  return items.reduce((sum, item) => {
    const cost = item.unitCost ?? 0;
    return sum + Math.round((cost * Math.round(item.quantity * 1000)) / 1000);
  }, 0);
}

export interface ProductMargin {
  costCents: number;
  sellingCents: number;
  marginCents: number;
  marginPercent: number | null;
}

export function calculateProductMargin(
  sellingPriceCents = 0,
  costCents = 0,
): ProductMargin {
  const marginCents = sellingPriceCents - costCents;
  const marginPercent =
    sellingPriceCents > 0
      ? Math.round((marginCents / sellingPriceCents) * 1000) / 10
      : null;
  return {
    costCents,
    sellingCents: sellingPriceCents,
    marginCents,
    marginPercent,
  };
}

export interface BusinessPnLSummary {
  grossRevenueCents: number;
  paidRevenueCents: number;
  unpaidReceivablesCents: number;
  unpaidSalesCount: number;
  cogsCents: number;
  grossProfitCents: number;
  grossMarginPercent: number | null;
  operatingExpensesCents: number;
  totalExpensesCents: number;
  unpaidPayablesCents: number;
  netProfitCents: number;
  netMarginPercent: number | null;
  gstCollectedCents: number;
  gstPaidCents: number;
  netGstPayableCents: number;
  salesCount: number;
  expensesCount: number;
  revenueByMethod: Record<PaymentMethod, number>;
}

export function calculateBusinessPnL(input: {
  sales: SaleEntry[];
  expenses: Expense[];
  gstRegistered: boolean;
  gstRatePercent?: number;
  gstInclusive?: boolean;
}): BusinessPnLSummary {
  const rate = input.gstRegistered ? (input.gstRatePercent ?? 15) : 0;
  const inclusive = input.gstInclusive ?? true;

  const revenueByMethod: Record<PaymentMethod, number> = {
    cash: 0,
    eftpos: 0,
    transfer: 0,
    online: 0,
    other: 0,
  };

  let grossRevenueCents = 0;
  let paidRevenueCents = 0;
  let unpaidReceivablesCents = 0;
  let unpaidSalesCount = 0;
  let gstCollectedCents = 0;
  let itemizedCogsCents = 0;

  for (const sale of input.sales) {
    if (sale.currency && sale.currency !== "NZD") continue;
    grossRevenueCents += sale.amount;
    revenueByMethod[sale.paymentMethod] =
      (revenueByMethod[sale.paymentMethod] ?? 0) + sale.amount;

    if (sale.status === "pending") {
      unpaidReceivablesCents += sale.amount;
      unpaidSalesCount += 1;
    } else {
      paidRevenueCents += sale.amount;
    }

    if (sale.costTotal && sale.costTotal > 0) {
      itemizedCogsCents += sale.costTotal;
    }

    if (input.gstRegistered) {
      if (sale.gstAmount !== undefined) {
        gstCollectedCents += sale.gstAmount;
      } else if (sale.gstIncluded !== false) {
        // Stored `sale.amount` is always gross cash collected, so legacy records without
        // explicit `gstAmount` extract inclusive GST (`3/23` at 15%).
        const fallbackInclusive = sale.gstIncluded === true ? true : inclusive;
        gstCollectedCents += calculateGst(sale.amount, rate, fallbackInclusive);
      }
    }
  }

  let expenseCogsCents = 0;
  let operatingExpensesCents = 0;
  let unpaidPayablesCents = 0;
  let gstPaidCents = 0;
  let nzdSalesCount = 0;
  let nzdExpensesCount = 0;

  for (const sale of input.sales) {
    if (!sale.currency || sale.currency === "NZD") nzdSalesCount += 1;
  }

  for (const expense of input.expenses) {
    if (expense.currency && expense.currency !== "NZD") continue;
    nzdExpensesCount += 1;
    // Respect explicit `expenseType`; only infer COGS from category name when unset.
    const isCogs =
      expense.expenseType === "cogs" ||
      (expense.expenseType === undefined &&
        (expense.category.toLowerCase().includes("stock") ||
          expense.category.toLowerCase().includes("inventory")));
    if (isCogs) {
      expenseCogsCents += expense.amount;
    } else {
      operatingExpensesCents += expense.amount;
    }

    if (expense.status === "pending") {
      unpaidPayablesCents += expense.amount;
    }

    if (input.gstRegistered) {
      if (expense.gstAmount !== undefined) {
        gstPaidCents += expense.gstAmount;
      } else if (expense.gstIncluded !== false) {
        const fallbackInclusive = expense.gstIncluded === true ? true : inclusive;
        gstPaidCents += calculateGst(expense.amount, rate, fallbackInclusive);
      }
    }
  }

  // Prefer itemized sale COGS (`costTotal`) when recorded so partial restock purchases
  // never mask true cost of goods sold; fall back to cash-basis COGS expenses otherwise.
  const cogsCents = itemizedCogsCents > 0 ? itemizedCogsCents : expenseCogsCents;
  const totalExpensesCents = cogsCents + operatingExpensesCents;
  const grossProfitCents = grossRevenueCents - cogsCents;
  const netProfitCents = grossProfitCents - operatingExpensesCents;

  const grossMarginPercent =
    grossRevenueCents > 0
      ? Math.round((grossProfitCents / grossRevenueCents) * 1000) / 10
      : null;
  const netMarginPercent =
    grossRevenueCents > 0
      ? Math.round((netProfitCents / grossRevenueCents) * 1000) / 10
      : null;

  return {
    grossRevenueCents,
    paidRevenueCents,
    unpaidReceivablesCents,
    unpaidSalesCount,
    cogsCents,
    grossProfitCents,
    grossMarginPercent,
    operatingExpensesCents,
    totalExpensesCents,
    unpaidPayablesCents,
    netProfitCents,
    netMarginPercent,
    gstCollectedCents,
    gstPaidCents,
    netGstPayableCents: gstCollectedCents - gstPaidCents,
    salesCount: nzdSalesCount,
    expensesCount: nzdExpensesCount,
    revenueByMethod,
  };
}

export interface DailyBreakEven {
  monthlyOverheadCents: number;
  dailyOverheadCents: number;
  dailyRevenueTargetCents: number;
  effectiveMarginPercent: number;
}

export function calculateDailyBreakEven(
  frequentPayments: FrequentPayment[],
  grossMarginPercent: number | null,
  tradingDaysPerMonth = 26,
): DailyBreakEven {
  const monthlyOverheadCents = totalFrequentMonthly(frequentPayments);
  const days = Math.max(1, tradingDaysPerMonth);
  const dailyOverheadCents = Math.round(monthlyOverheadCents / days);
  // Fall back to 100% margin only when there is no sales history yet (`null`).
  // Use the real positive margin even when <10%; if margin is <= 0%, break-even is unreachable (0 target).
  const effectiveMargin =
    grossMarginPercent === null
      ? 100
      : grossMarginPercent > 0
        ? Math.min(100, grossMarginPercent)
        : 0;
  const dailyRevenueTargetCents =
    dailyOverheadCents > 0 && effectiveMargin > 0
      ? Math.round((dailyOverheadCents * 100) / effectiveMargin)
      : 0;

  return {
    monthlyOverheadCents,
    dailyOverheadCents,
    dailyRevenueTargetCents,
    effectiveMarginPercent: effectiveMargin,
  };
}

export interface BusinessAccountBalance {
  account: WorkspaceAccount;
  salesInCents: number;
  expensesOutCents: number;
  currentBalanceCents: number;
}

export function calculateBusinessAccountBalances(
  accounts: WorkspaceAccount[],
  sales: SaleEntry[],
  expenses: Expense[],
): BusinessAccountBalance[] {
  return accounts
    .filter((acc) => !acc.archived)
    .map((account) => {
      const salesInCents = sales
        .filter((s) => s.status === "paid" && s.accountId === account.id)
        .reduce((sum, s) => sum + s.amount, 0);
      const expensesOutCents = expenses
        .filter((e) => e.status !== "pending" && e.accountId === account.id)
        .reduce((sum, e) => sum + e.amount, 0);
      return {
        account,
        salesInCents,
        expensesOutCents,
        currentBalanceCents: account.initialBalance + salesInCents - expensesOutCents,
      };
    });
}

export function getLowStockProducts(products: Product[]): Product[] {
  return products
    .filter((p) => {
      if (!p.trackStock) return false;
      const qty = p.stockQuantity ?? 0;
      const reorder = p.reorderLevel ?? 0;
      return qty <= reorder;
    })
    .sort((a, b) => (a.stockQuantity ?? 0) - (b.stockQuantity ?? 0));
}

export interface StockValuationSummary {
  trackedCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalUnits: number;
  totalCostValueCents: number;
  totalRetailValueCents: number;
}

export function calculateStockValuation(products: Product[]): StockValuationSummary {
  let trackedCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalUnits = 0;
  let totalCostValueCents = 0;
  let totalRetailValueCents = 0;

  for (const product of products) {
    if (!product.trackStock) continue;
    trackedCount += 1;
    const qty = Math.max(0, product.stockQuantity ?? 0);
    const reorder = product.reorderLevel ?? 0;
    if (qty <= 0) outOfStockCount += 1;
    if (qty <= reorder) lowStockCount += 1;
    totalUnits += qty;
    totalCostValueCents += Math.round(qty * (product.defaultCost ?? 0));
    totalRetailValueCents += Math.round(qty * (product.sellingPrice ?? 0));
  }

  return {
    trackedCount,
    lowStockCount,
    outOfStockCount,
    totalUnits,
    totalCostValueCents,
    totalRetailValueCents,
  };
}

export interface SupplierReorderGroup {
  supplierId: string;
  supplierName: string;
  supplierPhone?: string;
  items: Array<{
    product: Product;
    currentQty: number;
    reorderLevel: number;
    suggestedOrderQty: number;
  }>;
}

export function buildSupplierReorderList(
  products: Product[],
  suppliers: Shop[],
): SupplierReorderGroup[] {
  const lowStock = getLowStockProducts(products);
  const supplierMap = new Map(suppliers.map((s) => [s.id, s]));
  const groups = new Map<string, SupplierReorderGroup>();

  for (const product of lowStock) {
    const supplier = product.preferredSupplierId
      ? supplierMap.get(product.preferredSupplierId)
      : undefined;
    const key = supplier?.id ?? "unassigned";
    let group = groups.get(key);
    if (!group) {
      group = {
        supplierId: key,
        supplierName: supplier?.name ?? "Unassigned Supplier",
        ...(supplier?.phone ? { supplierPhone: supplier.phone } : {}),
        items: [],
      };
      groups.set(key, group);
    }
    const currentQty = product.stockQuantity ?? 0;
    const reorderLevel = product.reorderLevel ?? 0;
    const targetQty = Math.max(reorderLevel * 2, reorderLevel + 5, 1);
    group.items.push({
      product,
      currentQty,
      reorderLevel,
      suggestedOrderQty: Math.max(1, Math.ceil(targetQty - currentQty)),
    });
  }

  return [...groups.values()];
}

export function formatReorderListText(groups: SupplierReorderGroup[]): string {
  if (!groups.length) return "";
  return groups
    .map((group) => {
      const header = group.supplierPhone
        ? `${group.supplierName} (${group.supplierPhone})`
        : group.supplierName;
      const lines = group.items.map(
        (item) =>
          `- ${item.product.title}: order ${item.suggestedOrderQty} ${item.product.unit} (on hand: ${item.currentQty})`,
      );
      return `${header}\n${lines.join("\n")}`;
    })
    .join("\n\n");
}

export function calculateExpectedTillCash(
  openingFloatCents: number,
  cashSalesCents: number,
  cashExpensesCents: number,
): number {
  return openingFloatCents + cashSalesCents - cashExpensesCents;
}

export function buildDailyCloseRecord(input: {
  date: string;
  openingFloat: number;
  cashSales: number;
  cashExpenses: number;
  countedCash: number;
  note?: string;
}): DailyClose {
  const expectedCash = calculateExpectedTillCash(
    input.openingFloat,
    input.cashSales,
    input.cashExpenses,
  );
  return {
    id: crypto.randomUUID(),
    date: input.date,
    openingFloat: input.openingFloat,
    cashSales: input.cashSales,
    cashExpenses: input.cashExpenses,
    expectedCash,
    countedCash: input.countedCash,
    variance: input.countedCash - expectedCash,
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    createdAt: Date.now(),
  };
}

/**
 * New Zealand Financial Year runs 1 April to 31 March.
 */
export function getNzFinancialYearRange(referenceDate = today()): {
  start: string;
  end: string;
  label: string;
} {
  const parsed = parseIsoDate(referenceDate) ?? new Date();
  const year = parsed.getFullYear();
  const month = parsed.getMonth() + 1; // 1-12
  const fyStartYear = month >= 4 ? year : year - 1;
  const fyEndYear = fyStartYear + 1;
  return {
    start: `${fyStartYear}-04-01`,
    end: `${fyEndYear}-03-31`,
    label: `FY ${fyStartYear}/${String(fyEndYear).slice(2)}`,
  };
}

/**
 * New Zealand IRD GST filing periods (2-monthly or 6-monthly aligned to Apr–Mar FY).
 */
export function getNzGstPeriodRange(
  referenceDate = today(),
  periodMonths: 2 | 6 = 2,
): { start: string; end: string; label: string } {
  const parsed = parseIsoDate(referenceDate) ?? new Date();
  const year = parsed.getFullYear();
  const monthIdx = parsed.getMonth(); // 0-11 (Apr = 3)
  // Months elapsed since April 1
  const monthsSinceApril = (monthIdx - 3 + 12) % 12;
  const bucketIndex = Math.floor(monthsSinceApril / periodMonths);
  const startMonthOffset = bucketIndex * periodMonths;
  const fyStartYear = monthIdx >= 3 ? year : year - 1;

  const startDate = new Date(fyStartYear, 3 + startMonthOffset, 1);
  const endDate = new Date(
    fyStartYear,
    3 + startMonthOffset + periodMonths,
    0,
  );

  const start = formatIsoDate(startDate);
  const end = formatIsoDate(endDate);
  return {
    start,
    end,
    label: `${periodMonths}-Month GST (${start} – ${end})`,
  };
}

// Matches optional leading whitespace + spreadsheet formula characters (=, +, -, @, tab, CR)
// matching `src/lib/finance.ts` so spreadsheet formula injection cannot bypass via leading spaces.
const CSV_FORMULA_PREFIX_RE = /^[\s]*[=+\-@\t\r]/;
const CSV_NEEDS_QUOTES_RE = /[",\r\n]/;

function escapeCsvCell(value: string): string {
  const safe = CSV_FORMULA_PREFIX_RE.test(value) ? `'${value}` : value;
  return CSV_NEEDS_QUOTES_RE.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildSalesCsv(sales: SaleEntry[]): string {
  const header = [
    "Date",
    "Category",
    "Payment Method",
    "Status",
    "Customer",
    "Amount (NZD)",
    "GST (NZD)",
    "COGS (NZD)",
    "Note",
  ];
  const rows = sales.map((s) =>
    [
      s.date,
      s.category,
      s.paymentMethod,
      s.status,
      s.customerName ?? "",
      (s.amount / 100).toFixed(2),
      ((s.gstAmount ?? 0) / 100).toFixed(2),
      ((s.costTotal ?? 0) / 100).toFixed(2),
      s.note,
    ]
      .map(escapeCsvCell)
      .join(","),
  );
  return `\uFEFF${[header.join(","), ...rows].join("\r\n")}`;
}

export function buildPnLCsv(
  periodLabel: string,
  pnl: BusinessPnLSummary,
): string {
  const rows: Array<[string, string]> = [
    ["Period", periodLabel],
    ["Gross Revenue (NZD)", (pnl.grossRevenueCents / 100).toFixed(2)],
    ["Paid Revenue (NZD)", (pnl.paidRevenueCents / 100).toFixed(2)],
    ["Unpaid Receivables (NZD)", (pnl.unpaidReceivablesCents / 100).toFixed(2)],
    ["Cost of Goods Sold (NZD)", (pnl.cogsCents / 100).toFixed(2)],
    ["Gross Profit (NZD)", (pnl.grossProfitCents / 100).toFixed(2)],
    [
      "Gross Margin (%)",
      pnl.grossMarginPercent !== null ? `${pnl.grossMarginPercent}%` : "N/A",
    ],
    ["Operating Expenses (NZD)", (pnl.operatingExpensesCents / 100).toFixed(2)],
    ["Total Expenses (NZD)", (pnl.totalExpensesCents / 100).toFixed(2)],
    ["Net Profit (NZD)", (pnl.netProfitCents / 100).toFixed(2)],
    [
      "Net Margin (%)",
      pnl.netMarginPercent !== null ? `${pnl.netMarginPercent}%` : "N/A",
    ],
    ["GST Collected (NZD)", (pnl.gstCollectedCents / 100).toFixed(2)],
    ["GST Paid (NZD)", (pnl.gstPaidCents / 100).toFixed(2)],
    ["Net GST Payable to IRD (NZD)", (pnl.netGstPayableCents / 100).toFixed(2)],
  ];
  return `\uFEFF${[
    "Metric,Value",
    ...rows.map(([k, v]) => `${escapeCsvCell(k)},${escapeCsvCell(v)}`),
  ].join("\r\n")}`;
}

export function buildStockValuationCsv(products: Product[]): string {
  const header = [
    "Product",
    "SKU",
    "Category",
    "Unit",
    "On Hand",
    "Reorder Level",
    "Unit Cost (NZD)",
    "Selling Price (NZD)",
    "Stock Cost Value (NZD)",
    "Stock Retail Value (NZD)",
  ];
  const rows = products
    .filter((p) => p.trackStock)
    .map((p) => {
      const qty = p.stockQuantity ?? 0;
      const cost = p.defaultCost ?? 0;
      const sell = p.sellingPrice ?? 0;
      return [
        p.title,
        p.sku ?? "",
        p.category ?? "",
        p.unit,
        String(qty),
        String(p.reorderLevel ?? 0),
        (cost / 100).toFixed(2),
        (sell / 100).toFixed(2),
        ((qty * cost) / 100).toFixed(2),
        ((qty * sell) / 100).toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(",");
    });
  return `\uFEFF${[header.join(","), ...rows].join("\r\n")}`;
}
