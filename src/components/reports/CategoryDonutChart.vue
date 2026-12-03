<template>
  <div class="w-full">
    <div
      v-if="rows.length"
      class="grid grid-cols-1 md:grid-cols-[minmax(220px,260px)_1fr] items-center justify-items-center md:justify-items-stretch gap-5 md:gap-7"
    >
      <div class="relative w-full max-w-[240px] aspect-square">
        <Doughnut :data="chartData" :options="chartOptions" />

        <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none p-6">
          <span class="text-xs font-semibold text-muted max-w-[120px] truncate">
            {{ activeCategory ? categoryLabel(activeCategory.category) : t("reports.donutTotal") }}
          </span>
          <strong class="text-lg font-extrabold font-heading text-text tabular-nums my-0.5">
            {{ store.displayMoney(activeCategory ? activeCategory.amount : sum) }}
          </strong>
          <span class="text-[11px] text-muted tabular-nums">
            {{ activeCategory ? t("reports.donutOfTotal", { percent: Math.round(activeCategory.percent) }) : "" }}
          </span>
        </div>
      </div>

      <div class="grid grid-cols-[repeat(auto-fill,minmax(175px,1fr))] gap-2.5 w-full">
        <Button
          v-for="row in rows"
          :key="row.category"
          type="button"
          variant="text"
          severity="secondary"
          class="flex! items-center! justify-start! gap-2.5! px-3! py-2.5! rounded-xl! border! text-left! transition-all! duration-150! w-full!"
          :style="categorySurfaceStyle(categoryColor(row.category), { selected: (hoveredCategory ?? selectedCategory) === row.category })"
          @mouseenter="hoveredCategory = row.category"
          @mouseleave="hoveredCategory = null"
          @click="toggleCategory(row.category)"
        >
          <CategoryIcon :category="row.category" :size="18" bare />
          <div class="flex-1 min-w-0 grid gap-0.5">
            <div class="flex items-baseline justify-between gap-1.5">
              <span class="text-xs font-semibold text-text truncate">{{ categoryLabel(row.category) }}</span>
              <span class="text-[11px] font-bold text-muted tabular-nums">{{ Math.round(row.percent) }}%</span>
            </div>
            <span class="text-xs text-text tabular-nums font-normal">{{ store.displayMoney(row.amount) }}</span>
          </div>
        </Button>
      </div>
    </div>

    <div
      v-else
      class="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-card)]/40 p-8 text-center"
    >
      <p class="text-sm text-muted m-0">{{ t("reports.noExpensesPeriod") }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Interactive doughnut chart and category breakdown grid with hover/click selection synced to the center readout.
 * Rendered by `Reports.vue` to inspect category spend shares.
 * Connects to `useExpenses`, `categoryTotals` (`src/lib/finance.ts`), `src/lib/category-style.ts`, and `src/lib/charts.ts`.
 */
import { computed, shallowRef } from "vue";
import { Doughnut } from "vue-chartjs";
import type { ChartData, ChartOptions } from "chart.js";
import Button from "primevue/button";
import { useExpenses } from "@/stores/expenses";
import { categoryTotals } from "@/lib/finance";
import {
  categorySurfaceStyle,
  resolveCategoryColor,
} from "@/lib/category-style";
import { CHART_PALETTE, centsToDollars } from "@/lib/charts";
import CategoryIcon from "@/components/CategoryIcon.vue";
import { useI18n } from "@/lib/i18n";
import type { Expense } from "@/lib/types";

const props = defineProps<{
  expenses: Expense[];
  currency?: string;
}>();

const store = useExpenses();
const { t, categoryLabel } = useI18n();
const hoveredCategory = shallowRef<string | null>(null);
const selectedCategory = shallowRef<string | null>(null);

function toggleCategory(cat: string) {
  selectedCategory.value = selectedCategory.value === cat ? null : cat;
}

const rows = computed(() => categoryTotals(props.expenses));
const sum = computed(() => rows.value.reduce((acc, r) => acc + r.amount, 0));

function categoryColor(catName: string): string {
  return resolveCategoryColor(catName, store.categoryDefinitions);
}

const activeCategory = computed(() => {
  const target = hoveredCategory.value ?? selectedCategory.value;
  if (target) {
    const found = rows.value.find((r) => r.category === target);
    if (found) return found;
  }
  return null;
});

const chartData = computed<ChartData<"doughnut">>(() => ({
  labels: rows.value.map((row) => categoryLabel(row.category)),
  datasets: [
    {
      data: rows.value.map((row) => centsToDollars(row.amount)),
      backgroundColor: rows.value.map((row) => categoryColor(row.category)),
      borderColor: "rgba(12, 20, 18, 0.72)",
      borderWidth: 2,
      hoverOffset: 8,
    },
  ],
}));

const chartOptions = computed<ChartOptions<"doughnut">>(() => ({
  responsive: true,
  maintainAspectRatio: true,
  cutout: "70%",
  onHover(_event, elements) {
    if (elements.length > 0) {
      const idx = elements[0].index;
      hoveredCategory.value = rows.value[idx]?.category ?? null;
    } else {
      hoveredCategory.value = null;
    }
  },
  onClick(_event, elements) {
    if (elements.length > 0) {
      const idx = elements[0].index;
      const cat = rows.value[idx]?.category;
      if (cat) toggleCategory(cat);
    }
  },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: CHART_PALETTE.tooltipBg,
      titleColor: CHART_PALETTE.text,
      bodyColor: CHART_PALETTE.text,
      borderColor: CHART_PALETTE.tooltipBorder,
      borderWidth: 1,
      padding: 10,
      cornerRadius: 10,
      callbacks: {
        label(context) {
          const row = rows.value[context.dataIndex];
          if (!row) return "";
          return ` ${store.displayMoney(row.amount)} (${Math.round(row.percent)}%)`;
        },
      },
    },
  },
}));
</script>
