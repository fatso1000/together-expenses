<template>
  <div class="grid min-w-0">
    <template v-for="widgetId in ui.visibleWidgets" :key="widgetId">
      <!-- 1. Business Quick Actions -->
      <div
        v-if="widgetId === 'biz_quick_actions'"
        class="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5 mb-5"
        data-testid="biz-quick-actions"
      >
        <RectangleButton
          :icon="Plus"
          :label="t('business.recordSale')"
          iconPos="top"
          fluid
          severity="primary"
          @click="store.openSale()"
        />
        <RectangleButton
          :icon="ArrowLeftRight"
          :label="t('quickPayment.button')"
          iconPos="top"
          fluid
          severity="secondary"
          variant="outlined"
          @click="store.openQuickPayment('out')"
        />
        <RectangleButton
          :icon="Receipt"
          :label="t('business.logExpense')"
          iconPos="top"
          fluid
          severity="secondary"
          variant="outlined"
          @click="store.openExpense('quick')"
        />
        <RectangleButton
          :icon="Bolt"
          :label="t('business.till.closeTill')"
          iconPos="top"
          fluid
          severity="secondary"
          variant="outlined"
          @click="store.openDailyClose()"
        />
        <RectangleButton
          :icon="Receipt"
          :label="t('dashboard.scanReceipt')"
          iconPos="top"
          fluid
          severity="secondary"
          variant="outlined"
          @click="store.openExpense('receipt')"
        />
      </div>

      <!-- 2. Today's Sales & Daily Break-Even Target -->
      <section
        v-else-if="widgetId === 'biz_today_sales'"
        class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 md:p-6 shadow-sm space-y-4 mb-4"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-start gap-3 min-w-0">
            <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
              <BadgeDollarSign :size="18" />
            </div>
            <div class="min-w-0 space-y-0.5">
              <h2 class="text-base sm:text-lg font-bold text-text m-0">
                {{ t("business.dashboard.todayTitle") }}
              </h2>
              <p class="text-xs text-muted m-0">
                {{ store.profile.name }} · {{ t("business.dashboard.todaySubtitle") }}
              </p>
            </div>
          </div>
          <RouterLink
            to="/sales"
            class="inline-flex items-center gap-0.5 text-xs font-semibold text-accent no-underline hover:underline"
          >
            <span>{{ t("business.nav.sales") }}</span>
            <ChevronRight :size="14" />
          </RouterLink>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
          <Card class="highlighted">
            <template #subtitle>{{ t("business.sales.todaySales") }}</template>
            <template #content>
              <div class="grid gap-1">
                <strong class="text-2xl sm:text-3xl font-bold font-heading tabular-nums">
                  {{ money(store.todaySalesTotal, "NZD") }}
                </strong>
                <small class="text-xs opacity-80 tabular-nums">
                  {{ store.todaySales.length }} {{ t("business.sales.countLabel") }}
                </small>
              </div>
            </template>
          </Card>

          <Card>
            <template #subtitle>{{ t("business.dashboard.dailyBreakEven") }}</template>
            <template #content>
              <div class="grid gap-1">
                <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-text">
                  {{
                    store.dailyBreakEven.dailyRevenueTargetCents > 0
                      ? money(store.dailyBreakEven.dailyRevenueTargetCents, "NZD")
                      : "—"
                  }}
                </strong>
                <small class="text-xs text-muted tabular-nums">
                  {{
                    breakEvenPercent !== null
                      ? t("business.dashboard.breakEvenProgress", { pct: breakEvenPercent })
                      : t("business.dashboard.addOverheadHint")
                  }}
                </small>
              </div>
            </template>
          </Card>

          <Card>
            <template #subtitle>{{ t("business.dashboard.totalCashOnHand") }}</template>
            <template #content>
              <div class="grid gap-1">
                <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-accent">
                  {{ money(store.businessTotalCash, "NZD") }}
                </strong>
                <small class="text-xs text-muted">
                  {{ store.businessAccountBalances.length }} {{ t("business.accounts.activeCount") }}
                </small>
              </div>
            </template>
          </Card>
        </div>

        <ProgressBar
          v-if="breakEvenPercent !== null"
          :value="Math.min(100, breakEvenPercent)"
          :showValue="false"
          class="h-2!"
        />
      </section>

      <!-- 3. Monthly Profit & Margin Summary -->
      <section
        v-else-if="widgetId === 'biz_profit_summary'"
        class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 md:p-6 shadow-sm space-y-4 mb-4"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
              <TrendingUp :size="18" />
            </div>
            <div>
              <h2 class="text-base sm:text-lg font-bold text-text m-0">
                {{ t("business.dashboard.profitTitle") }}
              </h2>
              <p class="text-xs text-muted m-0">{{ store.month }}</p>
            </div>
          </div>
          <RouterLink
            to="/reports"
            class="inline-flex items-center gap-0.5 text-xs font-semibold text-accent no-underline hover:underline"
          >
            <span>{{ t("business.nav.reports") }}</span>
            <ChevronRight :size="14" />
          </RouterLink>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.reports.revenue") }}
            </span>
            <strong class="text-lg sm:text-xl font-bold font-heading tabular-nums text-text">
              {{ money(store.monthBusinessPnL.grossRevenueCents, "NZD") }}
            </strong>
          </article>

          <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.reports.cogs") }}
            </span>
            <strong class="text-lg sm:text-xl font-bold font-heading tabular-nums text-text">
              {{ money(store.monthBusinessPnL.cogsCents, "NZD") }}
            </strong>
          </article>

          <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.reports.operatingExpenses") }}
            </span>
            <strong class="text-lg sm:text-xl font-bold font-heading tabular-nums text-text">
              {{ money(store.monthBusinessPnL.operatingExpensesCents, "NZD") }}
            </strong>
          </article>

          <article class="rounded-xl border border-[var(--accent)]/40 bg-[var(--surface-card)] p-3.5 grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.reports.netProfit") }}
            </span>
            <strong
              class="text-lg sm:text-xl font-bold font-heading tabular-nums"
              :class="store.monthBusinessPnL.netProfitCents >= 0 ? 'text-accent' : 'text-red-400'"
            >
              {{ money(store.monthBusinessPnL.netProfitCents, "NZD") }}
            </strong>
            <small v-if="store.monthBusinessPnL.netMarginPercent !== null" class="text-[11px] text-muted tabular-nums">
              {{ store.monthBusinessPnL.netMarginPercent }}% {{ t("business.reports.margin") }}
            </small>
          </article>
        </div>
      </section>

      <!-- 4. Cash & Bank Accounts -->
      <section
        v-else-if="widgetId === 'biz_accounts'"
        class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 md:p-6 shadow-sm space-y-3.5 mb-4"
      >
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base font-bold text-text m-0">
            {{ t("business.accounts.sectionTitle") }}
          </h2>
          <RouterLink
            to="/settings/accounts"
            class="inline-flex items-center gap-0.5 text-xs font-semibold text-accent no-underline hover:underline"
          >
            <span>{{ t("common.edit") }}</span>
            <ChevronRight :size="14" />
          </RouterLink>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <article
            v-for="row in store.businessAccountBalances"
            :key="row.account.id"
            class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1.5"
          >
            <div class="flex items-center justify-between gap-2">
              <strong class="text-sm font-semibold text-text truncate">{{ row.account.name }}</strong>
              <Tag :value="row.account.kind" severity="secondary" class="text-[10px]! uppercase" />
            </div>
            <strong class="text-xl font-bold font-heading tabular-nums text-text">
              {{ money(row.currentBalanceCents, "NZD") }}
            </strong>
            <div class="flex justify-between text-[11px] text-muted pt-1 border-t border-white/8 tabular-nums">
              <span>+{{ money(row.salesInCents, "NZD") }}</span>
              <span>−{{ money(row.expensesOutCents, "NZD") }}</span>
            </div>
          </article>
        </div>
      </section>

      <!-- 5. NZ GST Reserve Card -->
      <section
        v-else-if="widgetId === 'biz_gst_reserve' && store.profile.gstRegistered"
        class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3 mb-4"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Landmark :size="18" class="text-accent" />
            <h2 class="text-base font-bold text-text m-0">
              {{ t("business.gst.reserveTitle") }}
            </h2>
          </div>
          <Tag value="IRD 15% GST" severity="info" />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.gst.collected") }}
            </span>
            <strong class="text-lg font-bold font-heading tabular-nums text-text">
              {{ money(store.monthBusinessPnL.gstCollectedCents, "NZD") }}
            </strong>
          </article>
          <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.gst.paid") }}
            </span>
            <strong class="text-lg font-bold font-heading tabular-nums text-text">
              {{ money(store.monthBusinessPnL.gstPaidCents, "NZD") }}
            </strong>
          </article>
          <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.gst.netPayable") }}
            </span>
            <strong class="text-lg font-bold font-heading tabular-nums text-accent">
              {{ money(store.monthBusinessPnL.netGstPayableCents, "NZD") }}
            </strong>
          </article>
        </div>
      </section>

      <!-- 6. Low-Stock Alerts -->
      <section
        v-else-if="widgetId === 'biz_low_stock'"
        class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3 mb-4"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Package :size="18" class="text-amber-400" />
            <h2 class="text-base font-bold text-text m-0">
              {{ t("business.inventory.lowStockTitle") }}
            </h2>
            <Tag
              v-if="store.lowStockProducts.length"
              :value="String(store.lowStockProducts.length)"
              severity="warn"
            />
          </div>
          <RouterLink
            to="/products"
            class="inline-flex items-center gap-0.5 text-xs font-semibold text-accent no-underline hover:underline"
          >
            <span>{{ t("business.nav.inventory") }}</span>
            <ChevronRight :size="14" />
          </RouterLink>
        </div>

        <p v-if="!store.lowStockProducts.length" class="text-xs text-muted m-0">
          {{ t("business.inventory.allStockedHealthy") }}
        </p>

        <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div
            v-for="item in store.lowStockProducts.slice(0, 6)"
            :key="item.id"
            class="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[var(--warning-bg)] border border-[var(--warning-border)] text-xs"
          >
            <span class="font-semibold text-text truncate">{{ item.title }}</span>
            <span class="font-mono tabular-nums text-amber-300 shrink-0">
              {{ item.stockQuantity ?? 0 }} / {{ item.reorderLevel ?? 0 }} {{ item.unit }}
            </span>
          </div>
        </div>
      </section>

      <!-- 7. Unpaid Customer Tabs / Invoices -->
      <section
        v-else-if="widgetId === 'biz_unpaid_tabs' && store.unpaidSales.length"
        class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3 mb-4"
      >
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base font-bold text-text m-0">
            {{ t("business.sales.unpaidTabsTitle") }}
          </h2>
          <Tag :value="String(store.unpaidSales.length)" severity="warn" />
        </div>

        <div class="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden">
          <div
            v-for="sale in store.unpaidSales.slice(0, 5)"
            :key="sale.id"
            class="p-3 flex items-center justify-between gap-2 text-xs"
          >
            <div class="min-w-0">
              <strong class="block text-sm text-text truncate">
                {{ sale.customerName || sale.category }}
              </strong>
              <span class="text-muted tabular-nums">
                {{ sale.date }} <template v-if="sale.dueDate">· {{ t("business.sales.dueLabel") }} {{ sale.dueDate }}</template>
              </span>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <strong class="text-sm font-bold font-heading tabular-nums text-amber-400">
                {{ money(sale.amount, "NZD") }}
              </strong>
              <Button
                v-if="!workspace.isWriteBlocked"
                type="button"
                severity="success"
                variant="outlined"
                size="small"
                :disabled="markingPaidSaleId === sale.id"
                @click="handleMarkSalePaid(sale.id)"
              >
                {{ t("business.sales.markPaid") }}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <!-- 8. Recent Sales -->
      <section
        v-else-if="widgetId === 'biz_recent_sales'"
        class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3 mb-4"
      >
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base font-bold text-text m-0">
            {{ t("business.dashboard.recentSales") }}
          </h2>
          <RouterLink
            to="/sales"
            class="inline-flex items-center gap-0.5 text-xs font-semibold text-accent no-underline hover:underline"
          >
            <span>{{ t("common.all") }}</span>
            <ChevronRight :size="14" />
          </RouterLink>
        </div>

        <p v-if="!store.sales.length" class="text-xs text-muted m-0">
          {{ t("business.sales.emptyList") }}
        </p>

        <div
          v-else
          class="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden"
        >
          <div
            v-for="sale in store.sales.slice(0, 5)"
            :key="sale.id"
            class="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
          >
            <div class="min-w-0">
              <strong class="block text-sm text-text truncate">
                {{ sale.customerName || sale.category }}
              </strong>
              <span class="text-muted tabular-nums">
                {{ sale.date }} · {{ t(`business.sales.methods.${sale.paymentMethod}`) }}
              </span>
            </div>
            <strong class="text-sm font-bold font-heading tabular-nums text-accent shrink-0">
              +{{ money(sale.amount, "NZD") }}
            </strong>
          </div>
        </div>
      </section>

      <!-- 9. Fixed Overhead Summary -->
      <FrequentPayments v-else-if="widgetId === 'biz_overhead'" />
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Configurable widget stack for Business mode dashboards: quick POS actions,
 * today's sales vs. break-even, monthly P&L, account balances, NZ GST reserve,
 * low-stock alerts, unpaid tabs, recent sales, and fixed overhead.
 *
 * Connected to:
 * - Rendered by `Dashboard.vue` when `store.isBusinessMode` is true.
 * - Widget order/visibility comes from `useUiPreferences().visibleWidgets` (`src/stores/ui-preferences.ts`).
 * - Reads KPIs and triggers drawers via `useExpenses` (`src/stores/expenses.ts`).
 */
import { computed, shallowRef } from "vue";
import { RouterLink } from "vue-router";
import {
  ArrowLeftRight,
  BadgeDollarSign,
  ChevronRight,
  Landmark,
  Package,
  TrendingUp,
} from "lucide-vue-next";
import Plus from "@primeicons/vue/plus";
import Receipt from "@primeicons/vue/receipt";
import Bolt from "@primeicons/vue/bolt";
import Button from "primevue/button";
import Card from "primevue/card";
import ProgressBar from "primevue/progressbar";
import Tag from "primevue/tag";
import RectangleButton from "@/components/inputs/RectangleButton.vue";
import FrequentPayments from "@/components/FrequentPayments.vue";
import { friendlyError, useExpenses } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import { useUiPreferences } from "@/stores/ui-preferences";
import { money } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";

const store = useExpenses();
const workspace = useWorkspace();
const ui = useUiPreferences();
const { t } = useI18n();
const markingPaidSaleId = shallowRef<string | null>(null);

async function handleMarkSalePaid(saleId: string) {
  if (markingPaidSaleId.value) return;
  markingPaidSaleId.value = saleId;
  try {
    await store.markSalePaid(saleId);
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    markingPaidSaleId.value = null;
  }
}

const breakEvenPercent = computed<number | null>(() => {
  const target = store.dailyBreakEven.dailyRevenueTargetCents;
  if (target <= 0) return null;
  return Math.round((store.todaySalesTotal / target) * 100);
});
</script>
