<template>
  <div class="w-full space-y-4">
    <template v-if="varianceRows.length">
      <!-- Grouped Horizontal Bar Chart -->
      <div class="relative w-full max-w-full min-w-0 overflow-hidden" :style="{ height: `${Math.max(180, varianceRows.length * 46)}px` }">
        <Bar :data="chartData" :options="chartOptions" class="block max-w-full!" />
      </div>

      <!-- Concise Variance Status Pills -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div
          v-for="row in varianceRows"
          :key="row.category"
          class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs"
          :class="
            row.isOver
              ? 'bg-[var(--danger-bg)] border-[var(--danger-border)]'
              : ''
          "
          :style="
            row.isOver
              ? undefined
              : categorySurfaceStyle(resolveCategoryColor(row.category, store.categoryDefinitions))
          "
        >
          <div class="flex items-center gap-2 min-w-0">
            <CategoryIcon :category="row.category" :size="16" bare />
            <div class="min-w-0">
              <strong class="block text-text truncate">{{ categoryLabel(row.category) }}</strong>
              <span class="text-[11px] text-muted tabular-nums">
                {{ store.displayMoney(row.spent) }} / {{ store.displayMoney(row.allocated) }}
              </span>
            </div>
          </div>

          <Tag
            :value="
              row.isOver
                ? t('weeklyLimit.overBudget', { amount: store.displayMoney(row.diff) })
                : t('weeklyLimit.leftBudget', { amount: store.displayMoney(row.diff) })
            "
            :severity="row.isOver ? 'danger' : 'success'"
            class="shrink-0"
          />
        </div>
      </div>
    </template>

    <div
      v-else
      class="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-card)]/40 p-6 text-center"
    >
      <p class="text-xs text-muted m-0">
        {{ t("reports.configureLimitsPrompt") }} <strong>{{ t("weeklyLimit.title") }}</strong>.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Horizontal grouped bar chart and variance pills comparing category limits against actual NZD spend.
 * Rendered by `Reports.vue` inside the Personal Reports view.
 * Connects to `useExpenses` for `categoryLimits`/`categoryDefinitions`, `src/lib/finance.ts`, and `src/lib/charts.ts`.
 */
import { computed } from "vue";
import { Bar } from "vue-chartjs";
import type { ChartData, ChartOptions } from "chart.js";
import Tag from "primevue/tag";
import { useExpenses } from "@/stores/expenses";
import { total } from "@/lib/finance";
import { CHART_PALETTE, baseTooltipOptions, centsToDollars } from "@/lib/charts";
import {
  categorySurfaceStyle,
  resolveCategoryColor,
} from "@/lib/category-style";
import type { Expense } from "@/lib/types";
import CategoryIcon from "@/components/CategoryIcon.vue";
import { useI18n } from "@/lib/i18n";

const props = defineProps<{
  expenses: Expense[];
  multiplier?: number;
  periodTitle?: string;
}>();

const store = useExpenses();
const { t, categoryLabel } = useI18n();

// Convert each configured category limit into a variance row scaled by the selected period multiplier.
const varianceRows = computed(() => {
  const mult = props.multiplier ?? 1;
  const limits = store.categoryLimits;
  if (!limits.length) return [];

  return limits.map((lim) => {
    const allocated = Math.round(lim.amount * mult);
    const matchingNzdExpenses = props.expenses.filter(
      (e) =>
        e.currency === "NZD" &&
        e.category.toLowerCase() === lim.category.toLowerCase(),
    );
    const spent = total(matchingNzdExpenses);
    const diff = allocated - spent;
    const isOver = spent > allocated;
    const percent = allocated > 0 ? (spent / allocated) * 100 : 0;

    return {
      category: lim.category,
      allocated,
      spent,
      diff: Math.abs(diff),
      isOver,
      percent: Math.min(100, percent),
      rawPercent: percent,
    };
  });
});

const chartData = computed<ChartData<"bar">>(() => ({
  labels: varianceRows.value.map((row) => categoryLabel(row.category)),
  datasets: [
    {
      label: t("weeklyLimit.limit"),
      data: varianceRows.value.map((row) => centsToDollars(row.allocated)),
      backgroundColor: "rgba(142, 163, 153, 0.35)",
      borderColor: "rgba(142, 163, 153, 0.7)",
      borderWidth: 1,
      borderRadius: 6,
      barPercentage: 0.75,
    },
    {
      label: t("weeklyLimit.spent"),
      data: varianceRows.value.map((row) => centsToDollars(row.spent)),
      backgroundColor: varianceRows.value.map((row) =>
        row.isOver ? CHART_PALETTE.danger : CHART_PALETTE.accent,
      ),
      borderRadius: 6,
      barPercentage: 0.75,
    },
  ],
}));

const chartOptions = computed<ChartOptions<"bar">>(() => ({
  indexAxis: "y",
  responsive: true,
  maintainAspectRatio: false,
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
    tooltip: baseTooltipOptions((cents) => store.displayMoney(cents)),
  },
  scales: {
    x: {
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
    y: {
      grid: { display: false },
      ticks: {
        color: CHART_PALETTE.text,
        font: { size: 12 },
      },
      border: { color: CHART_PALETTE.grid },
    },
  },
}));
</script>
