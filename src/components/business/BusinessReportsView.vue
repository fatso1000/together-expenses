<template>
  <div class="grid gap-4 sm:gap-5 min-w-0">
    <!-- Period Controls + Accountant Export Toolbar -->
    <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3.5 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div
          class="flex flex-nowrap sm:flex-wrap gap-1 p-1 rounded-xl bg-[var(--input-bg)] border border-[var(--border)] overflow-x-auto"
          role="group"
        >
          <Button
            v-for="p in periodOptions"
            :key="p.value"
            type="button"
            size="small"
            class="shrink-0 whitespace-nowrap"
            :severity="period === p.value ? 'primary' : 'secondary'"
            :variant="period === p.value ? undefined : 'text'"
            @click="period = p.value"
          >
            {{ p.label }}
          </Button>
        </div>

        <span class="text-xs font-semibold text-muted tabular-nums">
          {{ activeRange.label }}
        </span>
      </div>

      <!-- Accountant CSV Exports -->
      <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-white/8">
        <span class="text-xs font-semibold text-muted mr-1">
          {{ t("business.reports.accountantExports") }}:
        </span>
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          size="small"
          class="inline-flex items-center gap-1.5"
          @click="downloadPnL"
        >
          <Download :size="14" />
          <span>{{ t("business.reports.exportPnL") }}</span>
        </Button>
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          size="small"
          class="inline-flex items-center gap-1.5"
          @click="downloadSales"
        >
          <Download :size="14" />
          <span>{{ t("business.reports.exportSales") }}</span>
        </Button>
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          size="small"
          class="inline-flex items-center gap-1.5"
          @click="downloadExpenses"
        >
          <Download :size="14" />
          <span>{{ t("business.reports.exportExpenses") }}</span>
        </Button>
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          size="small"
          class="inline-flex items-center gap-1.5"
          @click="downloadStockValuation"
        >
          <Download :size="14" />
          <span>{{ t("business.reports.exportStock") }}</span>
        </Button>
      </div>
    </section>

    <!-- P&L Lite KPI Strip -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
      <Card class="highlighted col-span-2 lg:col-span-1">
        <template #subtitle>{{ t("business.reports.netProfit") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong
              class="text-2xl sm:text-3xl font-bold font-heading tabular-nums"
              :class="pnl.netProfitCents < 0 ? 'text-red-400' : ''"
            >
              {{ money(pnl.netProfitCents, "NZD") }}
            </strong>
            <small class="text-xs opacity-80 tabular-nums">
              {{
                pnl.netMarginPercent !== null
                  ? `${pnl.netMarginPercent}% ${t("business.reports.netMargin")}`
                  : "—"
              }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("business.reports.revenue") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-accent">
              {{ money(pnl.grossRevenueCents, "NZD") }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ pnl.salesCount }} {{ t("business.sales.countLabel") }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("business.reports.grossProfit") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-text">
              {{ money(pnl.grossProfitCents, "NZD") }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              COGS: {{ money(pnl.cogsCents, "NZD") }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("business.reports.operatingExpenses") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-text">
              {{ money(pnl.operatingExpensesCents, "NZD") }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ pnl.expensesCount }} {{ t("dashboard.expensesCount") }}
            </small>
          </div>
        </template>
      </Card>
    </div>

    <!-- NZ IRD GST Summary -->
    <section
      v-if="store.profile.gstRegistered"
      class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 md:p-6 shadow-sm space-y-3.5"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <Landmark :size="18" class="text-accent" />
          <div>
            <h2 class="text-base sm:text-lg font-bold text-text m-0">
              {{ t("business.gst.summaryTitle") }}
            </h2>
            <p class="text-xs text-muted m-0">{{ activeRange.label }}</p>
          </div>
        </div>
        <Tag :value="`NZ GST ${store.profile.gstRatePercent ?? 15}%`" severity="info" />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.gst.collected") }}
          </span>
          <strong class="text-xl font-bold font-heading tabular-nums text-text">
            {{ money(pnl.gstCollectedCents, "NZD") }}
          </strong>
        </article>
        <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.gst.paid") }}
          </span>
          <strong class="text-xl font-bold font-heading tabular-nums text-text">
            {{ money(pnl.gstPaidCents, "NZD") }}
          </strong>
        </article>
        <article class="rounded-xl border border-[var(--accent)]/40 bg-[var(--surface-card)] p-3.5 grid gap-1">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.gst.netPayable") }}
          </span>
          <strong class="text-xl font-bold font-heading tabular-nums text-accent">
            {{ money(pnl.netGstPayableCents, "NZD") }}
          </strong>
        </article>
      </div>
    </section>

    <!-- Visual Charts Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3 min-w-0">
        <h2 class="text-base font-bold text-text m-0">
          {{ t("business.reports.pnlChartTitle") }}
        </h2>
        <div class="h-64">
          <Bar :data="pnlBarData" :options="barOptions" />
        </div>
      </section>

      <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3 min-w-0">
        <h2 class="text-base font-bold text-text m-0">
          {{ t("business.reports.paymentMethodsTitle") }}
        </h2>
        <div class="h-64">
          <Doughnut :data="methodDoughnutData" :options="doughnutOptions" />
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Business financial reports view featuring NZ GST periods (2-monthly, 6-monthly,
 * NZ FY), P&L Lite KPIs, Chart.js visualizations, and accountant CSV exports.
 *
 * Connected to:
 * - Rendered inside `Reports.vue` when `store.isBusinessMode` is true.
 * - Delegates P&L, GST, NZ tax range, and CSV formatting to `src/lib/finance-business.ts`.
 * - Reads `sales`, `expenses`, `products`, and `profile` from `useExpenses` (`src/stores/expenses.ts`).
 */
import { computed, shallowRef } from "vue";
import { Bar, Doughnut } from "vue-chartjs";
import { Download, Landmark } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Tag from "primevue/tag";
import { useExpenses } from "@/stores/expenses";
import {
  csv,
  filterByDateRange,
  getMonthRange,
  money,
  today,
} from "@/lib/finance";
import {
  buildPnLCsv,
  buildSalesCsv,
  buildStockValuationCsv,
  calculateBusinessPnL,
  getNzFinancialYearRange,
  getNzGstPeriodRange,
} from "@/lib/finance-business";
import {
  baseTooltipOptions,
  centsToDollars,
  CHART_PALETTE,
} from "@/lib/charts";
import { useI18n } from "@/lib/i18n";

const store = useExpenses();
const { t } = useI18n();

// --- Reporting Period & Date Range ---
type BizPeriod = "month" | "gst2" | "gst6" | "nzfy" | "all";
const period = shallowRef<BizPeriod>("month");

const periodOptions = computed(() => [
  { value: "month" as const, label: t("reports.periods.month") },
  { value: "gst2" as const, label: t("business.reports.periodGst2") },
  { value: "gst6" as const, label: t("business.reports.periodGst6") },
  { value: "nzfy" as const, label: t("business.reports.periodNzFy") },
  { value: "all" as const, label: t("reports.periods.all") },
]);

const activeRange = computed(() => {
  if (period.value === "month") {
    const r = getMonthRange(store.month);
    return { start: r.start, end: r.end, label: `${store.month} (${r.start} – ${r.end})` };
  }
  if (period.value === "gst2") {
    return getNzGstPeriodRange(today(), 2);
  }
  if (period.value === "gst6") {
    return getNzGstPeriodRange(today(), 6);
  }
  if (period.value === "nzfy") {
    return getNzFinancialYearRange(today());
  }
  return { start: "0000-01-01", end: "9999-12-31", label: t("reports.periods.all") };
});

const periodSales = computed(() =>
  period.value === "all"
    ? store.sales
    : filterByDateRange(store.sales, activeRange.value.start, activeRange.value.end),
);

const periodExpenses = computed(() =>
  period.value === "all"
    ? store.currencyExpenses
    : filterByDateRange(
        store.currencyExpenses,
        activeRange.value.start,
        activeRange.value.end,
      ),
);

// --- P&L & NZ GST Calculations ---
const pnl = computed(() =>
  calculateBusinessPnL({
    sales: periodSales.value,
    expenses: periodExpenses.value,
    gstRegistered: Boolean(store.profile.gstRegistered),
    gstRatePercent: store.profile.gstRatePercent ?? 15,
    gstInclusive: store.profile.gstInclusive ?? true,
  }),
);

// --- Chart.js Datasets & Options ---
const pnlBarData = computed(() => ({
  labels: [
    t("business.reports.revenue"),
    t("business.reports.cogs"),
    t("business.reports.operatingExpenses"),
    t("business.reports.netProfit"),
  ],
  datasets: [
    {
      label: "NZD",
      data: [
        centsToDollars(pnl.value.grossRevenueCents),
        centsToDollars(pnl.value.cogsCents),
        centsToDollars(pnl.value.operatingExpensesCents),
        centsToDollars(pnl.value.netProfitCents),
      ],
      backgroundColor: [
        CHART_PALETTE.accent,
        CHART_PALETTE.warning,
        CHART_PALETTE.danger,
        pnl.value.netProfitCents >= 0 ? CHART_PALETTE.green : CHART_PALETTE.danger,
      ],
      borderRadius: 8,
    },
  ],
}));

const barOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: baseTooltipOptions<"bar">((c) => money(c, "NZD")),
  },
  scales: {
    x: {
      ticks: { color: CHART_PALETTE.muted },
      grid: { display: false },
    },
    y: {
      ticks: { color: CHART_PALETTE.muted },
      grid: { color: CHART_PALETTE.grid },
    },
  },
}));

const methodDoughnutData = computed(() => {
  const m = pnl.value.revenueByMethod;
  return {
    labels: [
      t("business.sales.methods.eftpos"),
      t("business.sales.methods.cash"),
      t("business.sales.methods.transfer"),
      t("business.sales.methods.online"),
      t("business.sales.methods.other"),
    ],
    datasets: [
      {
        data: [
          centsToDollars(m.eftpos),
          centsToDollars(m.cash),
          centsToDollars(m.transfer),
          centsToDollars(m.online),
          centsToDollars(m.other),
        ],
        backgroundColor: [
          CHART_PALETTE.accent,
          CHART_PALETTE.info,
          CHART_PALETTE.warning,
          "#a78bfa",
          CHART_PALETTE.muted,
        ],
        borderWidth: 0,
      },
    ],
  };
});

const doughnutOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: "bottom" as const,
      labels: { color: CHART_PALETTE.text, boxWidth: 12 },
    },
    tooltip: baseTooltipOptions<"doughnut">((c) => money(c, "NZD")),
  },
}));

// --- Accountant CSV Exports ---
function triggerCsvDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadPnL() {
  triggerCsvDownload(
    `pnl-${period.value}.csv`,
    buildPnLCsv(activeRange.value.label, pnl.value),
  );
}

function downloadSales() {
  triggerCsvDownload(`sales-${period.value}.csv`, buildSalesCsv(periodSales.value));
}

function downloadExpenses() {
  triggerCsvDownload(`expenses-${period.value}.csv`, csv(periodExpenses.value));
}

function downloadStockValuation() {
  triggerCsvDownload(
    `stock-valuation-${today()}.csv`,
    buildStockValuationCsv(store.products),
  );
}
</script>
