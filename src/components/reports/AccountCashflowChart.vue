<template>
  <div class="space-y-4 w-full min-w-0">
    <div class="relative w-full max-w-full min-w-0 h-56 sm:h-64 overflow-hidden">
      <Bar :data="chartData" :options="chartOptions" class="block max-w-full!" />
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 min-w-0">
      <Card class="card-inner">
        <template #content>
          <div class="grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("reports.globalOutflow") }}
            </span>
            <strong class="text-lg font-bold font-heading tabular-nums text-text">
              {{ store.displayMoney(globalSpent) }}
            </strong>
            <span class="text-xs text-muted">{{ t("reports.globalOutflowHint") }}</span>
          </div>
        </template>
      </Card>

      <Card class="card-inner">
        <template #content>
          <div class="grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("reports.nzSavingsDeposits") }}
            </span>
            <strong class="text-lg font-bold font-heading tabular-nums text-accent">
              {{ store.displayMoney(periodSavings) }}
            </strong>
            <span class="text-xs text-muted">
              {{ t("reports.depositsInPeriod", { count: activeSavingsRecords.length }) }}
            </span>
          </div>
        </template>
      </Card>

      <Card class="card-inner">
        <template #content>
          <div class="grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("reports.nzAccountSpend") }}
            </span>
            <strong class="text-lg font-bold font-heading tabular-nums text-text">
              {{ store.displayMoney(nzSpent) }}
            </strong>
            <span class="text-xs text-muted">
              {{ t("reports.netNzLabel", { amount: store.displayMoney(periodSavings - nzSpent) }) }}
            </span>
          </div>
        </template>
      </Card>
    </div>

    <!-- Net Cashflow Banner -->
    <Message
      :severity="isNetPositive ? 'success' : 'error'"
      :closable="false"
    >
      <div class="flex flex-wrap items-center justify-between gap-2.5 w-full">
        <div class="grid gap-0.5">
          <span class="text-xs">{{ t("reports.netCashflowLabel") }}</span>
          <strong class="text-base font-bold font-heading tabular-nums">
            {{
              isNetPositive
                ? `+${store.displayMoney(netPosition)} ${t("reports.netSavingsTag")}`
                : `-${store.displayMoney(Math.abs(netPosition))} ${t("reports.netDrawdownTag")}`
            }}
          </strong>
        </div>
        <span class="text-xs font-medium">
          {{
            isNetPositive
              ? t("reports.netPositiveHint")
              : t("reports.netNegativeHint")
          }}
        </span>
      </div>
    </Message>
  </div>
</template>

<script setup lang="ts">
/**
 * Account cashflow bar chart and summary cards comparing Global outflow, NZ Account spend, and NZ savings deposits.
 * Rendered by `Reports.vue` in Personal mode.
 * Connects to `useExpenses` (`reportCredits`, `displayMoney`), `src/lib/finance.ts`, and `src/lib/charts.ts`.
 */
import { computed } from "vue";
import { Bar } from "vue-chartjs";
import type { ChartData, ChartOptions } from "chart.js";
import Card from "primevue/card";
import Message from "primevue/message";
import { useExpenses } from "@/stores/expenses";
import { total } from "@/lib/finance";
import { CHART_PALETTE, baseTooltipOptions, centsToDollars } from "@/lib/charts";
import { t } from "@/lib/i18n";
import type { Expense, SavingsRecord } from "@/lib/types";

const props = defineProps<{
  expenses: Expense[];
  savingsRecords?: SavingsRecord[];
}>();

const store = useExpenses();

const activeSavingsRecords = computed(() =>
  props.savingsRecords !== undefined ? props.savingsRecords : store.reportCredits,
);

// Split NZD outflows between the Global everyday account and the NZ savings account.
const globalSpent = computed(() =>
  total(props.expenses.filter((e) => e.currency === "NZD" && e.accountId !== "nz")),
);

const nzSpent = computed(() =>
  total(props.expenses.filter((e) => e.currency === "NZD" && e.accountId === "nz")),
);

const totalPeriodSpent = computed(() => globalSpent.value + nzSpent.value);

const periodSavings = computed(() =>
  activeSavingsRecords.value.reduce((acc, s) => acc + s.amount, 0),
);

const netPosition = computed(() => periodSavings.value - totalPeriodSpent.value);
const isNetPositive = computed(() => netPosition.value >= 0);

// Wrap long translated bar labels into two lines so X-axis ticks stay horizontal on narrow screens.
function wrapAxisLabel(label: string): string | string[] {
  const words = label.trim().split(/\s+/);
  if (words.length <= 2) return label;
  const splitIdx = Math.ceil(words.length / 2);
  return [words.slice(0, splitIdx).join(" "), words.slice(splitIdx).join(" ")];
}

const chartData = computed<ChartData<"bar">>(() => ({
  labels: [
    wrapAxisLabel(t("reports.globalOutflow")),
    wrapAxisLabel(t("reports.nzAccountSpend")),
    wrapAxisLabel(t("reports.nzSavingsDeposits")),
  ],
  datasets: [
    {
      label: t("reports.amount"),
      data: [
        centsToDollars(globalSpent.value),
        centsToDollars(nzSpent.value),
        centsToDollars(periodSavings.value),
      ],
      backgroundColor: [
        CHART_PALETTE.mutedBar,
        CHART_PALETTE.warningSoft,
        CHART_PALETTE.accent,
      ],
      borderColor: [
        CHART_PALETTE.muted,
        CHART_PALETTE.warning,
        CHART_PALETTE.accent,
      ],
      borderWidth: 1,
      borderRadius: 10,
      maxBarThickness: 56,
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
      ticks: {
        color: CHART_PALETTE.text,
        font: { size: 11 },
        maxRotation: 0,
        minRotation: 0,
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
