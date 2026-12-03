<template>
  <div class="w-full">
    <div v-if="hasActivity" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <div class="flex flex-wrap items-center gap-3.5">
          <span class="inline-flex items-center gap-1.5 font-medium">
            <span class="w-2.5 h-2.5 rounded-sm bg-muted inline-block" />
            <span>{{ bucketLabel }}</span>
          </span>
          <span class="inline-flex items-center gap-1.5 font-medium">
            <span class="w-2.5 h-2.5 rounded-sm bg-accent inline-block" />
            <span>{{ t("reports.cumulativeSpend") }}</span>
          </span>
          <span v-if="hasSavings" class="inline-flex items-center gap-1.5 font-medium">
            <span class="w-2.5 h-2.5 rounded-sm bg-info inline-block" />
            <span>{{ t("reports.savingsDeposits") }}</span>
          </span>
        </div>

        <span class="text-[11px] text-muted tabular-nums">
          {{ t("reports.peakBucket", { amount: store.displayMoney(peakSpend) }) }}
        </span>
      </div>

      <div class="relative w-full max-w-full min-w-0 h-64 sm:h-72 overflow-hidden">
        <Chart type="bar" :data="chartData" :options="chartOptions" class="block max-w-full!" />
      </div>
    </div>

    <div
      v-else
      class="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-card)]/40 p-6 text-center"
    >
      <p class="text-xs text-muted m-0">
        {{ t("reports.noExpensesPeriod") }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Dual-axis bar and cumulative line chart showing spending pace and optional savings deposits over a period.
 * Rendered by `Reports.vue` for daily, weekly, or monthly spend trajectories.
 * Connects to `buildPeriodBuckets` in `src/lib/finance.ts`, `src/lib/charts.ts`, and `useExpenses`.
 */
import { computed } from "vue";
import { Chart } from "vue-chartjs";
import type { ChartData, ChartOptions } from "chart.js";
import { useExpenses } from "@/stores/expenses";
import { buildPeriodBuckets } from "@/lib/finance";
import { CHART_PALETTE, baseTooltipOptions, centsToDollars } from "@/lib/charts";
import { t } from "@/lib/i18n";
import type { Expense, SavingsRecord } from "@/lib/types";

const props = defineProps<{
  expenses: Expense[];
  savingsRecords?: SavingsRecord[];
  rangeStart?: string;
  rangeEnd?: string;
}>();

const store = useExpenses();

const buckets = computed(() =>
  buildPeriodBuckets(
    props.expenses,
    props.savingsRecords ?? [],
    props.rangeStart,
    props.rangeEnd,
  ),
);

const hasActivity = computed(() =>
  buckets.value.points.some((p) => p.spent > 0 || p.savings > 0),
);

const hasSavings = computed(() =>
  buckets.value.points.some((p) => p.savings > 0),
);

const peakSpend = computed(() =>
  Math.max(0, ...buckets.value.points.map((p) => p.spent)),
);

const bucketLabel = computed(() => {
  if (buckets.value.granularity === "week") return t("reports.weeklySpend");
  if (buckets.value.granularity === "month") return t("reports.monthlySpend");
  return t("reports.dailySpend");
});

const chartData = computed<ChartData<"bar" | "line">>(() => {
  const pts = buckets.value.points;
  const datasets: ChartData<"bar" | "line">["datasets"] = [
    {
      type: "bar",
      label: bucketLabel.value,
      data: pts.map((p) => centsToDollars(p.spent)),
      backgroundColor: CHART_PALETTE.mutedBar,
      hoverBackgroundColor: CHART_PALETTE.accent,
      borderRadius: 6,
      maxBarThickness: 28,
      yAxisID: "y",
      order: 2,
    },
    {
      type: "line",
      label: t("reports.cumulativeSpend"),
      data: pts.map((p) => centsToDollars(p.cumulativeSpent)),
      borderColor: CHART_PALETTE.accent,
      backgroundColor: CHART_PALETTE.accentSoft,
      borderWidth: 2.5,
      pointRadius: pts.length > 20 ? 2 : 3.5,
      pointHoverRadius: 6,
      pointBackgroundColor: CHART_PALETTE.accent,
      tension: 0.3,
      fill: true,
      yAxisID: "yCumulative",
      order: 1,
    },
  ];

  if (hasSavings.value) {
    datasets.push({
      type: "bar",
      label: t("reports.savingsDeposits"),
      data: pts.map((p) => centsToDollars(p.savings)),
      backgroundColor: "rgba(56, 189, 248, 0.55)",
      hoverBackgroundColor: CHART_PALETTE.info,
      borderRadius: 6,
      maxBarThickness: 28,
      yAxisID: "y",
      order: 2,
    });
  }

  return {
    labels: pts.map((p) => p.label),
    datasets,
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
      display: false,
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
      position: "left",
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
    yCumulative: {
      beginAtZero: true,
      position: "right",
      grid: { drawOnChartArea: false },
      ticks: {
        color: CHART_PALETTE.accent,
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
