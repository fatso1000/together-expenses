/**
 * Unit tests for `src/lib/finance-personal.ts`, `src/lib/finance-business.ts`, `src/lib/stock-ledger.ts`,
 * `src/lib/demo-data.ts`, and v5 `parseBackup` (`src/lib/storage.ts`).
 * Guards payday allocations, NZ 15% GST (`3/23` inclusive), P&L Lite, daily till close,
 * NZ April–March financial year / GST period ranges, and reversible stock ledger movements.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateGoalProgress,
  calculatePaydayAllocation,
  calculateRunwayMonths,
  calculateSafeToSpend,
} from "../src/lib/finance-personal.ts";
import {
  buildDailyCloseRecord,
  buildPnLCsv,
  buildSalesCsv,
  buildStockValuationCsv,
  buildSupplierReorderList,
  calculateBusinessPnL,
  calculateDailyBreakEven,
  calculateGst,
  calculateProductMargin,
  calculateStockValuation,
  getNzFinancialYearRange,
  getNzGstPeriodRange,
} from "../src/lib/finance-business.ts";
import {
  applyStockForExpense,
  applyStockForSale,
  recordManualStockAdjustment,
  reverseStockMovementsForSource,
} from "../src/lib/stock-ledger.ts";
import { createNzBusinessDemoData } from "../src/lib/demo-data.ts";
import { emptyData, parseBackup } from "../src/lib/storage.ts";
import type { Expense, SaleEntry } from "../src/lib/types.ts";

test("personal money plan computes payday split, safe-to-spend, goals, and runway", () => {
  const split = calculatePaydayAllocation(120000, {
    billsPercent: 50,
    spendingPercent: 25,
    savingsPercent: 15,
    investPercent: 10,
  });
  assert.equal(split.billsCents, 60000);
  assert.equal(split.spendingCents, 30000);
  assert.equal(split.savingsCents, 18000);
  assert.equal(split.investCents, 12000);
  assert.equal(split.totalPercent, 100);

  const safe = calculateSafeToSpend({
    weeklyIncomeCents: 120000,
    weeklyLimitCents: 40000,
    weekSpentCents: 15000,
    frequentPayments: [],
    daysLeftInWeek: 5,
  });
  assert.equal(safe.safeToSpendCents, 25000);
  assert.equal(safe.dailySafeToSpendCents, 5000);
  assert.equal(safe.status, "healthy");

  const goalProgress = calculateGoalProgress({
    id: "g1",
    name: "Emergency Fund",
    targetAmount: 1000000,
    currentAmount: 250000,
    color: "#38e2ab",
    icon: "Target",
    createdAt: 1,
    updatedAt: 1,
  });
  assert.equal(goalProgress.percent, 25);
  assert.equal(goalProgress.remainingCents, 750000);
  assert.equal(goalProgress.isComplete, false);

  assert.equal(calculateRunwayMonths(900000, 300000), 3);
});

// NZ 15% GST-inclusive extracts 3/23 of the gross total (`calculateGst` in `src/lib/finance-business.ts`).
test("NZ GST math handles inclusive (3/23) and exclusive rates deterministically", () => {
  // $115.00 GST-inclusive at 15% => exact $15.00 GST
  assert.equal(calculateGst(11500, 15, true), 1500);
  // $100.00 GST-exclusive at 15% => exact $15.00 GST
  assert.equal(calculateGst(10000, 15, false), 1500);
  assert.equal(calculateGst(0, 15, true), 0);
});

test("business P&L, break-even, till close, NZ FY, and GST periods compute accurately", () => {
  const sales: SaleEntry[] = [
    {
      id: "s1",
      amount: 115000, // $1,150 incl GST -> $150 GST
      currency: "NZD",
      paymentMethod: "eftpos",
      accountId: "eftpos",
      status: "paid",
      category: "Food & Beverage",
      date: "2026-05-10",
      note: "",
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: "s2",
      amount: 23000, // $230 incl GST -> $30 GST (unpaid)
      currency: "NZD",
      paymentMethod: "transfer",
      accountId: "biz-bank",
      status: "pending",
      customerName: "Local Clinic",
      category: "Wholesale",
      date: "2026-05-11",
      note: "",
      createdAt: 2,
      updatedAt: 2,
    },
  ];

  const expenses: Expense[] = [
    {
      id: "e1",
      amount: 46000, // $460 stock COGS -> $60 GST
      currency: "NZD",
      category: "Stock & Inventory",
      merchant: "Roaster",
      note: "",
      date: "2026-05-10",
      accountId: "biz-bank",
      expenseType: "cogs",
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: "e2",
      amount: 23000, // $230 operating -> $30 GST
      currency: "NZD",
      category: "Power & Utilities",
      merchant: "Mercury",
      note: "",
      date: "2026-05-12",
      accountId: "biz-bank",
      expenseType: "operating",
      createdAt: 2,
      updatedAt: 2,
    },
  ];

  const pnl = calculateBusinessPnL({
    sales,
    expenses,
    gstRegistered: true,
    gstRatePercent: 15,
    gstInclusive: true,
  });

  assert.equal(pnl.grossRevenueCents, 138000);
  assert.equal(pnl.unpaidReceivablesCents, 23000);
  assert.equal(pnl.cogsCents, 46000);
  assert.equal(pnl.grossProfitCents, 92000);
  assert.equal(pnl.operatingExpensesCents, 23000);
  assert.equal(pnl.netProfitCents, 69000);
  assert.equal(pnl.gstCollectedCents, 18000);
  assert.equal(pnl.gstPaidCents, 9000);
  assert.equal(pnl.netGstPayableCents, 9000);

  const margin = calculateProductMargin(580, 145);
  assert.equal(margin.marginCents, 435);
  assert.equal(margin.marginPercent, 75);

  const breakEven = calculateDailyBreakEven(
    [
      {
        id: "f1",
        name: "Lease",
        amount: 260000,
        frequency: "monthly",
        category: "Rent & Lease",
        accountId: "biz-bank",
        active: true,
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    50,
    26,
  );
  assert.equal(breakEven.dailyOverheadCents, 10000);
  assert.equal(breakEven.dailyRevenueTargetCents, 20000);

  const close = buildDailyCloseRecord({
    date: "2026-05-12",
    openingFloat: 30000,
    cashSales: 25000,
    cashExpenses: 5000,
    countedCash: 49500,
  });
  assert.equal(close.expectedCash, 50000);
  assert.equal(close.variance, -500);

  assert.deepEqual(getNzFinancialYearRange("2026-05-15"), {
    start: "2026-04-01",
    end: "2027-03-31",
    label: "FY 2026/27",
  });
  assert.deepEqual(getNzFinancialYearRange("2026-02-10"), {
    start: "2025-04-01",
    end: "2026-03-31",
    label: "FY 2025/26",
  });

  const gst2 = getNzGstPeriodRange("2026-05-15", 2);
  assert.equal(gst2.start, "2026-04-01");
  assert.equal(gst2.end, "2026-05-31");

  assert.match(buildSalesCsv(sales), /Local Clinic/);
  assert.match(buildPnLCsv("May 2026", pnl), /Net GST Payable to IRD/);
});

// `applyStockForSale` / `reverseStockMovementsForSource` (`src/lib/stock-ledger.ts`) track source IDs so edits replace prior movements idempotently.
test("stock ledger deducts on sale, reverses accurately on edit/delete, and restocks on COGS expense", () => {
  const data = emptyData("business");
  data.products.push({
    id: "prod-beans",
    title: "Beans 1kg",
    aliases: [],
    unit: "kg",
    defaultCost: 2500,
    sellingPrice: 4800,
    trackStock: true,
    stockQuantity: 10,
    reorderLevel: 4,
  });

  const sale: SaleEntry = {
    id: "sale-1",
    amount: 9600,
    currency: "NZD",
    paymentMethod: "eftpos",
    accountId: "eftpos",
    status: "paid",
    category: "Retail Goods",
    date: "2026-05-10",
    note: "",
    items: [
      {
        id: "si-1",
        productId: "prod-beans",
        title: "Beans 1kg",
        quantity: 2,
        unitPrice: 4800,
      },
    ],
    createdAt: 1,
    updatedAt: 1,
  };

  applyStockForSale(data, sale);
  assert.equal(data.products[0].stockQuantity, 8);
  assert.equal(data.stockMovements?.length, 1);

  // Edit sale quantity from 2 to 5 -> should net -5 (not -7!)
  sale.items![0].quantity = 5;
  applyStockForSale(data, sale);
  assert.equal(data.products[0].stockQuantity, 5);
  assert.equal(data.stockMovements?.length, 1);

  // Delete sale -> reverses cleanly back to 10
  reverseStockMovementsForSource(data, sale.id);
  assert.equal(data.products[0].stockQuantity, 10);
  assert.equal(data.stockMovements?.length, 0);

  // Restock via itemized COGS expense -> +6 and updates defaultCost
  const exp: Expense = {
    id: "exp-restock",
    amount: 16200,
    currency: "NZD",
    category: "Stock & Inventory",
    merchant: "Roaster",
    note: "",
    date: "2026-05-11",
    accountId: "biz-bank",
    expenseType: "cogs",
    affectsStock: true,
    items: [
      {
        id: "ei-1",
        productId: "prod-beans",
        title: "Beans 1kg",
        quantity: 6,
        unitPrice: 2700,
      },
    ],
    adjustment: 0,
    createdAt: 2,
    updatedAt: 2,
  };
  applyStockForExpense(data, exp);
  assert.equal(data.products[0].stockQuantity, 16);
  assert.equal(data.products[0].defaultCost, 2700);

  // Manual waste adjustment
  recordManualStockAdjustment(data, {
    productId: "prod-beans",
    delta: -1,
    reason: "waste",
    date: "2026-05-12",
    note: "Damaged bag",
  });
  assert.equal(data.products[0].stockQuantity, 15);
});

test("NZ business demo dataset parses cleanly through v5 storage validation and has reorder & valuation metrics", () => {
  const demo = createNzBusinessDemoData();
  const validated = parseBackup(JSON.stringify(demo));
  assert.equal(validated.version, 5);
  assert.equal(validated.profile?.mode, "business");
  assert.equal(validated.profile?.gstRegistered, true);
  assert.ok((validated.sales?.length ?? 0) >= 4);

  const valuation = calculateStockValuation(validated.products);
  assert.ok(valuation.trackedCount >= 3);
  assert.ok(valuation.lowStockCount >= 2);
  assert.ok(valuation.totalCostValueCents > 0);

  const reorder = buildSupplierReorderList(validated.products, validated.shops);
  assert.ok(reorder.length >= 2);

  assert.match(buildStockValuationCsv(validated.products), /House Blend Beans 1kg/);
});
