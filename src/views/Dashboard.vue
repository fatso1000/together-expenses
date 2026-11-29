<template>
  <!-- Business Mode Dashboard -->
  <BusinessDashboardWidgets v-if="store.isBusinessMode" />

  <!-- Personal Mode Dashboard -->
  <template v-else>
    <!-- Compact Weekly Limit Alert when Exceeded -->
    <Message
      v-if="isOverWeeklyLimit"
      severity="error"
      :closable="false"
      class="mb-3"
    >
      <div class="flex items-center gap-2 text-xs">
        <AlertCircle :size="16" class="shrink-0" />
        <span>
          {{
            t("dashboard.overWeeklyLimit", {
              amount: store.displayMoney(store.weekTotal - store.weeklyLimit),
            })
          }}
        </span>
      </div>
    </Message>

    <!-- User-customizable Homepage Widget Stack -->
    <div class="grid min-w-0">
      <template v-for="widgetId in ui.visibleWidgets" :key="widgetId">
        <!-- Quick Entry Actions -->
        <div
          v-if="widgetId === 'quick_actions'"
          class="grid grid-cols-3 gap-2 sm:gap-2.5 mb-5"
          data-testid="quick-entry-actions"
        >
          <RectangleButton
            :icon="Bolt"
            :label="t('dashboard.quickAmount')"
            iconPos="top"
            fluid
            severity="secondary"
            variant="outlined"
            @click="store.openExpense('quick')"
          />
          <RectangleButton
            :icon="Plus"
            :label="t('dashboard.addItems')"
            iconPos="top"
            fluid
            severity="secondary"
            variant="outlined"
            @click="store.openExpense('items')"
          />
          <RectangleButton
            :icon="Receipt"
            :label="t('dashboard.scanReceipt')"
            iconPos="top"
            fluid
            severity="primary"
            @click="store.openExpense('receipt')"
          />
        </div>

        <!-- Safe-to-Spend & Money Focus Hero -->
        <SafeToSpendCard v-else-if="widgetId === 'safe_to_spend'" />

        <!-- Weekly Limit & Structured Budgets -->
        <WeeklyLimit v-else-if="widgetId === 'weekly_limit'" />

      <!-- Accounts & Total Money Overview -->
      <AccountsOverview v-else-if="widgetId === 'accounts_overview'" />

      <!-- Frequent Payments & Bills -->
      <FrequentPayments v-else-if="widgetId === 'frequent_payments'" />

      <!-- AI Money Advisor (Supports Ollama, Gemini, Claude, OpenAI) -->
      <AiMoneyAdvisor v-else-if="widgetId === 'ai_advisor'" />

      <!-- Monthly Summary KPI Strip -->
      <section
        v-else-if="widgetId === 'monthly_summary'"
        class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4 mb-5"
        :aria-label="t('dashboard.monthlySummary')"
      >
        <Card class="highlighted col-span-2 sm:col-span-1">
          <template #subtitle>
            {{ t("dashboard.thisMonthSimple") }} · {{ store.currency }}
          </template>
          <template #content>
            <span class="text-3xl sm:text-4xl font-bold font-heading tabular-nums">
              {{ store.displayMoney(store.monthTotal) }}
            </span>
          </template>
        </Card>
        <Card>
          <template #subtitle>
            {{ t("dashboard.expensesCount") }}
          </template>
          <template #content>
            <span class="text-xl sm:text-2xl font-bold font-heading tabular-nums">
              {{ store.monthExpenses.length }}
            </span>
          </template>
        </Card>
        <Card>
          <template #subtitle>
            {{ t("dashboard.previousMonth") }}
          </template>
          <template #content>
            <span class="text-xl sm:text-2xl font-bold font-heading tabular-nums">
              {{ store.displayMoney(lastTotal) }}
            </span>
          </template>
        </Card>
      </section>

      <!-- Recent Expenses -->
      <Card v-else-if="widgetId === 'recent_expenses'" class="mb-4">
        <template #content>
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-base font-bold text-text m-0">{{ t("dashboard.recentExpenses") }}</h2>
              <RouterLink
                to="/expenses"
                class="inline-flex items-center gap-0.5 text-xs font-semibold text-accent no-underline hover:underline"
              >
                <span>{{ t("dashboard.viewAllExpenses") }}</span>
                <ChevronRight :size="14" />
              </RouterLink>
            </div>
            <ExpenseList :expenses="store.monthExpenses.slice(0, 5)" compact />
          </div>
        </template>
      </Card>

      <!-- Category Breakdown -->
      <Card v-else-if="widgetId === 'category_breakdown'" class="mb-4">
        <template #content>
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-base font-bold text-text m-0">{{ t("dashboard.byCategory") }}</h2>
              <RouterLink
                to="/reports"
                class="inline-flex items-center gap-0.5 text-xs font-semibold text-accent no-underline hover:underline"
              >
                <span>{{ t("nav.reports") }}</span>
                <ChevronRight :size="14" />
              </RouterLink>
            </div>
            <CategoryBreakdown
              :expenses="store.monthExpenses"
              :currency="store.currency"
            />
          </div>
        </template>
      </Card>

      <!-- Weekly Spending Trend Chart -->
      <Card v-else-if="widgetId === 'weekly_spending'" class="mb-4">
        <template #content>
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-base font-bold text-text m-0">{{ t("dashboard.weeklySpending") }}</h2>
              <RouterLink
                to="/reports"
                class="inline-flex items-center gap-0.5 text-xs font-semibold text-accent no-underline hover:underline"
              >
                <span>{{ t("nav.reports") }}</span>
                <ChevronRight :size="14" />
              </RouterLink>
            </div>
            <TrendChart
              :expenses="store.monthExpenses"
              :month="store.month"
              :currency="store.currency"
            />
          </div>
        </template>
      </Card>
    </template>
  </div>
  </template>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { useExpenses } from "@/stores/expenses";
import { useUiPreferences } from "@/stores/ui-preferences";
import { total, previousMonth } from "@/lib/finance";
import { t } from "@/lib/i18n";
import BusinessDashboardWidgets from "@/components/business/BusinessDashboardWidgets.vue";
import SafeToSpendCard from "@/components/SafeToSpendCard.vue";
import ExpenseList from "@/components/ExpenseList.vue";
import CategoryBreakdown from "@/components/CategoryBreakdown.vue";
import WeeklyLimit from "@/components/WeeklyLimit.vue";
import AccountsOverview from "@/components/AccountsOverview.vue";
import FrequentPayments from "@/components/FrequentPayments.vue";
import AiMoneyAdvisor from "@/components/AiMoneyAdvisor.vue";
import { AlertCircle, ChevronRight } from "lucide-vue-next";
import TrendChart from "@/components/TrendChart.vue";
import Plus from "@primeicons/vue/plus";
import Receipt from "@primeicons/vue/receipt";
import Bolt from "@primeicons/vue/bolt";
import RectangleButton from "@/components/inputs/RectangleButton.vue";
import Card from "primevue/card";
import Message from "primevue/message";

const store = useExpenses();
const ui = useUiPreferences();

const lastTotal = computed(() =>
  total(
    store.currencyExpenses.filter((item) =>
      item.date.startsWith(previousMonth(store.month)),
    ),
  ),
);

const isOverWeeklyLimit = computed(
  () => store.weeklyLimit > 0 && store.weekTotal >= store.weeklyLimit,
);
</script>
