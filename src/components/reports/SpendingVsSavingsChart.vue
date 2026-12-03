<template>
  <div class="w-full space-y-4">
    <!-- Period Savings Highlights -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      <Card class="card-inner">
        <template #content>
          <div class="grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("reports.savedInPeriod") }}
            </span>
            <strong class="text-xl font-bold font-heading tabular-nums text-accent">
              {{ store.displayMoney(summary.recordedSavings) }}
            </strong>
            <small class="text-xs text-muted">
              {{ t("reports.depositsInPeriod", { count: summary.savingsCount }) }}
            </small>
          </div>
        </template>
      </Card>

      <Card class="card-inner">
        <template #content>
          <div class="grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("reports.spentInPeriod") }}
            </span>
            <strong class="text-xl font-bold font-heading tabular-nums text-text">
              {{ store.displayMoney(summary.totalSpent) }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ t("reports.dailyAvg", { amount: store.displayMoney(summary.dailyAverageSpend) }) }}
            </small>
          </div>
        </template>
      </Card>

      <Card
        class="card-inner"
        :class="
          highlightValue >= 0
            ? 'card-success text-[var(--success-colour)]'
            : 'card-danger text-[var(--danger-colour)]'
        "
      >
        <template #content>
          <div class="grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider opacity-90">
              {{
                summary.estimatedIncome > 0 && summary.recordedSavings === 0
                  ? t("reports.estimatedSurplus")
                  : t("reports.netPeriodSavings")
              }}
            </span>
            <strong class="text-xl font-bold font-heading tabular-nums">
              {{ highlightValue >= 0 ? "+" : "-" }}{{ store.displayMoney(Math.abs(highlightValue)) }}
            </strong>
            <small class="text-xs opacity-90 tabular-nums">
              <template v-if="summary.savingsRatePercent !== null">
                {{ t("reports.savingsRate", { percent: summary.savingsRatePercent }) }}
              </template>
              <template v-else>
                {{ t("reports.daysWindow", { count: summary.daysCount }) }}
              </template>
            </small>
          </div>
        </template>
      </Card>
    </div>

    <!-- Grouped Spending vs Savings Bar + Net Trend Chart -->
    <div v-if="hasPoints" class="relative w-full max-w-full min-w-0 h-64 sm:h-72 overflow-hidden">
      <Chart type="bar" :data="chartData" :options="chartOptions" class="block max-w-full!" />
    </div>

    <div
      v-else
      class="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-card)]/40 p-6 text-center"
    >
      <p class="text-xs text-muted m-0">
        {{ t("reports.noSavingsOrSpendPeriod") }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Period summary cards plus a combined bar/line chart comparing money spent against savings deposits.
 * Rendered by `Reports.vue` using a pre-computed `PeriodSavingsSummary` from `src/lib/finance.ts`.
 * Connects to `useExpenses`, `buildPeriodBuckets` (`src/lib/finance.ts`), and `src/lib/charts.ts`.
 */
import { computed } from "vue";
import { Chart } from "vue-chartjs";
import type { ChartData, ChartOptions } from "chart.js";
import Card from "primevue/card";
import { useExpenses } from "@/stores/expenses";
import { buildPeriodBuckets, type PeriodSavingsSummary } from "@/lib/finance";
import { CHART_PALETTE, baseTooltipOptions, centsToDollars } from "@/lib/charts";
import { t } from "@/lib/i18n";
import type { Expense, SavingsRecord } from "@/lib/types";

const props = defineProps<{
  expenses: Expense[];
  savingsRecords: SavingsRecord[];
  summary: PeriodSavingsSummary;
  rangeStart?: string;
  rangeEnd?: string;
}>();

const store = useExpenses();

const buckets = computed(() =>
  buildPeriodBuckets(
    props.expenses,
    props.savingsRecords,
    props.rangeStart,
    props.rangeEnd,
  ),
);

const hasPoints = computed(() =>
  buckets.value.points.some((p) => p.spent > 0 || p.savings > 0),
);

// Fall back to estimated salary surplus when no explicit savings deposits were recorded.
const highlightValue = computed(() => {
  if (props.summary.recordedSavings > 0 || props.summary.estimatedIncome <= 0) {
    return props.summary.netCashflow;
  }
  return props.summary.estimatedSurplus;
});

const chartData = computed<ChartData<"bar" | "line">>(() => {
  const pts = buckets.value.points;
  return {
    labels: pts.map((p) => p.label),
    datasets: [
      {
        type: "bar",
        label: t("reports.spentInPeriod"),
        data: pts.map((p) => centsToDollars(p.spent)),
        backgroundColor: "rgba(239, 83, 80, 0.55)",
        hoverBackgroundColor: CHART_PALETTE.danger,
        borderRadius: 6,
        maxBarThickness: 28,
      },
      {
        type: "bar",
        label: t("reports.savedInPeriod"),
        data: pts.map((p) => centsToDollars(p.savings)),
        backgroundColor: "rgba(56, 226, 171, 0.7)",
        hoverBackgroundColor: CHART_PALETTE.accent,
        borderRadius: 6,
        maxBarThickness: 28,
      },
      {
        type: "line",
        label: t("reports.cumulativeSavings"),
        data: pts.map((p) => centsToDollars(p.cumulativeSavings)),
        borderColor: CHART_PALETTE.info,
        backgroundColor: CHART_PALETTE.infoSoft,
        borderWidth: 2,
        pointRadius: pts.length > 20 ? 2 : 3,
        tension: 0.3,
        fill: false,
      },
    ],
  };
});

const chartOptions = computed<ChartOptions<"bar" | "line">>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: {
    mode: "index",
    intersect: false,
  },
  plugins: {
    legend: {
      position: "top",
      align: "end",
      labels: {
        color: CHART_PALETTE.muted,
        boxWidth: 10,
        boxHeight: 10,
        usePointStyle: true,
        font: { size: 11 },
      },
    },
    tooltip: baseTooltipOptions<"bar" | "line">((cents) => store.displayMoney(cents)),
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: {
        color: CHART_PALETTE.muted,
        font: { size: 11 },
        maxRotation: 0,
        autoSkip: true,
        maxTicksLimit: 8,
      },
      border: { color: CHART_PALETTE.grid },
    },
    y: {
      beginAtZero: true,
      grid: { color: CHART_PALETTE.grid },
      ticks: {
        color: CHART_PALETTE.muted,
        font: { size: 11 },
        callback(value) {
          return `$${Number(value).toLocaleString()}`;
        },
      },
      border: { display: false },
    },
  },
}));
</script>
