<template>
  <div class="space-y-2">
    <div
      class="relative h-52 w-full max-w-full min-w-0 overflow-hidden"
      role="img"
      :aria-label="
        weeks
          .map((week) => `Days ${week.label}: ${store.displayMoney(week.amount)}`)
          .join('; ')
      "
    >
      <Bar :data="chartData" :options="chartOptions" class="block max-w-full!" />
    </div>
    <p class="text-center text-xs text-muted m-0">Day of month · {{ currency }}</p>
  </div>
</template>

<script setup lang="ts">
/**
 * Weekly spending bar chart grouping a month's expenses into 7-day buckets.
 *
 * Connected to:
 * - Rendered on `Dashboard.vue` and `Reports.vue`.
 * - Uses `total` (`src/lib/finance.ts`), `CHART_PALETTE` / `baseTooltipOptions` (`src/lib/charts.ts`),
 *   and `useExpenses().displayMoney`.
 */
import { computed } from "vue";
import { Bar } from "vue-chartjs";
import type { ChartData, ChartOptions } from "chart.js";
import { useExpenses } from "@/stores/expenses";
import { total } from "@/lib/finance";
import { CHART_PALETTE, baseTooltipOptions, centsToDollars } from "@/lib/charts";
import type { Expense } from "@/lib/types";

const store = useExpenses();
const props = defineProps<{
  expenses: Expense[];
  month: string;
  currency: string;
}>();

const weeks = computed(() =>
  [0, 1, 2, 3, 4]
    .map((index) => {
      const start = index * 7 + 1;
      const [year, month] = props.month.split("-").map(Number);
      const end = Math.min(start + 6, new Date(year, month, 0).getDate());
      const amount = total(
        props.expenses.filter((expense) => {
          const day = Number(expense.date.slice(-2));
          return (
            expense.date.startsWith(props.month) && day >= start && day <= end
          );
        }),
      );
      return { label: `${start}–${end}`, amount, valid: start <= end };
    })
    .filter((week) => week.valid),
);

const chartData = computed<ChartData<"bar">>(() => ({
  labels: weeks.value.map((w) => w.label),
  datasets: [
    {
      label: "Weekly Spending",
      data: weeks.value.map((w) => centsToDollars(w.amount)),
      backgroundColor: weeks.value.map((_w, idx) =>
        idx % 2 === 1 ? CHART_PALETTE.green : CHART_PALETTE.accent,
      ),
      borderRadius: 8,
      maxBarThickness: 44,
    },
  ],
}));

const chartOptions = computed<ChartOptions<"bar">>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: baseTooltipOptions((cents) => store.displayMoney(cents)),
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: { color: CHART_PALETTE.muted, font: { size: 11 } },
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
