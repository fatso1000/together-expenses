/**
 * Unit tests for period date-range analytics (`src/lib/finance.ts`) and AI report layout plans (`src/lib/ai-reports.ts`).
 * Guards inclusive range filtering, spending vs. savings bucket aggregation, prior-period comparisons,
 * and `normalizeAiReportPlan` validation/fallback ordering.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPeriodBuckets,
  calculatePeriodSavingsSummary,
  daysBetweenInclusive,
  filterByDateRange,
  getPreviousPeriodRange,
} from "../src/lib/finance.ts";
import {
  DEFAULT_REPORT_SECTION_ORDER,
  normalizeAiReportPlan,
  type ReportSectionId,
} from "../src/lib/ai-reports.ts";
import type { Expense, SavingsRecord } from "../src/lib/types.ts";

function makeExpense(overrides: Partial<Expense>): Expense {
  return {
    id: crypto.randomUUID(),
    amount: 5000,
    currency: "NZD",
    category: "Groceries",
    merchant: "New World",
    note: "",
    date: "2026-09-10",
    accountId: "global",
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function makeSaving(overrides: Partial<SavingsRecord>): SavingsRecord {
  return {
    id: crypto.randomUUID(),
    amount: 40000,
    date: "2026-09-12",
    note: "Payday transfer",
    createdAt: 1,
    ...overrides,
  };
}

test("filterByDateRange and calculatePeriodSavingsSummary compute custom range (12/08 to 15/12) spending and savings", () => {
  const expenses: Expense[] = [
    makeExpense({ date: "2026-08-01", amount: 9900 }), // before range
    makeExpense({ date: "2026-08-12", amount: 12000, accountId: "global" }),
    makeExpense({ date: "2026-10-15", amount: 8000, accountId: "nz" }),
    makeExpense({ date: "2026-12-15", amount: 10000, accountId: "global" }),
    makeExpense({ date: "2026-12-20", amount: 5000 }), // after range
  ];
  const savings: SavingsRecord[] = [
    makeSaving({ date: "2026-07-30", amount: 100000 }), // before range
    makeSaving({ date: "2026-08-20", amount: 50000 }),
    makeSaving({ date: "2026-11-01", amount: 60000 }),
    makeSaving({ date: "2026-12-25", amount: 50000 }), // after range
  ];

  const start = "2026-08-12";
  const end = "2026-12-15";
  const rangeExpenses = filterByDateRange(expenses, start, end);
  const rangeSavings = filterByDateRange(savings, start, end);

  assert.equal(rangeExpenses.length, 3);
  assert.equal(rangeSavings.length, 2);
  assert.equal(daysBetweenInclusive(start, end), 126);

  const summary = calculatePeriodSavingsSummary({
    expenses: rangeExpenses,
    savingsRecords: rangeSavings,
    start,
    end,
    previousExpenses: [makeExpense({ amount: 20000, date: "2026-06-01" })],
    previousSavingsRecords: [makeSaving({ amount: 100000, date: "2026-06-01" })],
  });

  assert.equal(summary.totalSpent, 30000);
  assert.equal(summary.globalSpent, 22000);
  assert.equal(summary.nzSpent, 8000);
  assert.equal(summary.recordedSavings, 110000);
  assert.equal(summary.savingsCount, 2);
  assert.equal(summary.netNzSavings, 102000);
  assert.equal(summary.netCashflow, 80000);
  assert.equal(summary.spentDeltaPercent, 50); // 300 vs 200
  assert.equal(summary.savingsDeltaPercent, 10); // 1100 vs 1000

  const buckets = buildPeriodBuckets(rangeExpenses, rangeSavings, start, end);
  assert.equal(buckets.granularity, "week");
  assert.ok(buckets.points.length >= 10);
  assert.equal(buckets.points[buckets.points.length - 1].cumulativeSavings, 110000);
});

test("getPreviousPeriodRange returns the exact prior month or N-day window", () => {
  assert.deepEqual(getPreviousPeriodRange("month", "2026-03-01", "2026-03-31"), {
    start: "2026-02-01",
    end: "2026-02-28",
  });
  assert.deepEqual(getPreviousPeriodRange("custom", "2026-09-10", "2026-09-19"), {
    start: "2026-08-31",
    end: "2026-09-09",
  });
});

test("normalizeAiReportPlan validates section order, appends missing sections, and preserves alerts", () => {
  const available: ReportSectionId[] = [
    "summary_kpis",
    "spending_vs_savings",
    "spend_trajectory",
    "category_breakdown",
    "budget_variance",
  ];

  const normalized = normalizeAiReportPlan(
    {
      headline: "Dining Over Budget This Month",
      summary: "Dining exceeded target by 35%, reducing monthly savings.",
      overallStatus: "caution",
      sectionOrder: ["budget_variance", "invalid_id", "budget_variance", "category_breakdown"],
      globalAlerts: [
        {
          id: "dining-alert",
          severity: "danger",
          title: "Budget Overrun",
          message: "Eating out is $140 over limit.",
          metric: "+35%",
          relatedSection: "budget_variance",
        },
      ],
      sectionAnnotations: {
        budget_variance: {
          highlight: "danger",
          badge: "#1 Priority",
          message: "Focus on trimming dining expenses this week.",
        },
        initial_capital: {
          highlight: "info",
          message: "Should be ignored because not in available sections",
        },
      },
      recommendations: ["Cook 3 more dinners at home"],
    },
    available,
  );

  assert.deepEqual(normalized.sectionOrder, [
    "budget_variance",
    "category_breakdown",
    "summary_kpis",
    "spending_vs_savings",
    "spend_trajectory",
  ]);
  assert.equal(normalized.globalAlerts.length, 1);
  assert.equal(normalized.globalAlerts[0].relatedSection, "budget_variance");
  assert.equal(normalized.sectionAnnotations.budget_variance?.badge, "#1 Priority");
  assert.equal(normalized.sectionAnnotations.initial_capital, undefined);
  assert.ok(DEFAULT_REPORT_SECTION_ORDER.includes("spending_vs_savings"));
});
