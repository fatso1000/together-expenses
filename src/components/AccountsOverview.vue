<template>
  <Card class="mb-4 sm:mb-5" aria-label="Financial accounts and net worth">
    <template #content>
      <div class="grid gap-3.5 sm:gap-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
              <ArrowRightLeft :size="19" />
            </div>
            <div class="min-w-0 flex-1">
              <h2 class="text-base sm:text-lg font-bold text-text m-0 truncate">{{ t("accounts.title") }}</h2>
              <p class="text-[11px] sm:text-xs text-muted m-0 leading-snug">
                {{ t("accounts.subtitle") }}
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5 sm:shrink-0">
            <Button
              type="button"
              severity="secondary"
              size="small"
              rounded
              class="inline-flex items-center gap-1 text-xs!"
              @click="openLogIncome"
            >
              <Plus :size="14" />
              <span>{{ t("accounts.addSavings") }}</span>
            </Button>
            <Button
              v-if="store.incomeLog.length"
              type="button"
              severity="secondary"
              size="small"
              rounded
              :title="t('accounts.manageDeposits')"
              class="inline-flex items-center gap-1 text-xs!"
              @click="showManageDepositsModal = true"
            >
              <History :size="14" />
              <span>{{ t("accounts.manageDeposits") }}</span>
            </Button>
            <Button
              asChild
              v-slot="slotProps"
              variant="text"
              severity="secondary"
              rounded
              size="small"
            >
              <RouterLink
                to="/settings/accounts"
                :class="[
                  slotProps.class,
                  'inline-flex items-center justify-center w-9! h-9! p-0! no-underline',
                ]"
                aria-label="Configure accounts"
              >
                <Settings :size="17" />
              </RouterLink>
            </Button>
          </div>
        </div>

        <!-- Hero Combined Total Money Card -->
        <Card class="highlighted">
          <template #content>
            <div class="grid gap-1">
              <span class="text-[11px] uppercase tracking-wider text-accent font-semibold">
                {{ t("accounts.heroLabel") }}
              </span>
              <strong class="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-white font-heading">
                {{ store.displayMoney(store.totalMoney) }}
              </strong>
              <p
                v-if="netWorthComparison"
                class="text-xs font-sans tracking-normal inline-flex items-center gap-1.5 mt-1 mb-0 font-medium"
                :class="netWorthComparison.isPositive ? 'text-accent' : 'text-white/75'"
              >
                <TrendingUp v-if="netWorthComparison.isPositive" :size="14" />
                <TrendingDown v-else :size="14" />
                <span>{{ netWorthComparison.label }}</span>
              </p>
            </div>
          </template>
        </Card>

        <!-- Initial Global Baseline Status Callout -->
        <Message
          v-if="spendComparison.hasBaseline"
          :severity="spendComparison.isOver ? 'error' : 'success'"
          :closable="false"
        >
          <div class="flex items-start gap-2.5 text-xs">
            <div class="shrink-0 mt-0.5">
              <AlertCircle v-if="spendComparison.isOver" :size="17" />
              <CheckCircle2 v-else :size="17" />
            </div>
            <div class="grid gap-0.5">
              <strong class="text-xs sm:text-sm font-bold">
                {{
                  spendComparison.isOver
                    ? t("accounts.baselineOver")
                    : t("accounts.baselineUnder")
                }}
              </strong>
              <p class="text-[11px] sm:text-xs m-0 opacity-90">{{ spendComparison.label }}</p>
            </div>
          </div>
        </Message>
        <Message v-else severity="secondary" :closable="false">
          <div class="flex items-center gap-2 text-xs text-muted">
            <Sparkles :size="14" class="shrink-0 text-accent" />
            <span>{{ t("accounts.baselineEmpty") }}</span>
          </div>
        </Message>

        <!-- Dual Accounts Grid -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          <!-- Global Spending Account -->
          <Card class="card-inner">
            <template #content>
              <div class="grid gap-2.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 text-sm font-semibold text-text">
                    <Wallet :size="16" class="text-muted" />
                    <strong>Global Account</strong>
                  </div>
                  <Tag :value="t('accounts.everydayPurchases')" severity="secondary" class="text-[10px]!" />
                </div>

                <div class="grid gap-1.5">
                  <div class="grid">
                    <span class="text-[11px] text-muted">{{ t("accounts.currentBalance") }}</span>
                    <strong class="text-xl font-display sm:text-2xl font-bold tabular-nums text-text">
                      {{ store.displayMoney(store.globalBalance) }}
                    </strong>
                  </div>
                  <div class="flex justify-between items-baseline gap-2 pt-1.5 border-t border-white/8 text-xs">
                    <span class="text-muted">{{ t("accounts.everydaySpent") }}</span>
                    <span class="font-display text-text">{{ store.displayMoney(store.balances.globalSpent) }}</span>
                  </div>
                  <div
                    v-if="store.initialGlobalNZD"
                    class="flex flex-wrap justify-between items-baseline gap-x-3 gap-y-0.5 pt-1.5 border-t border-white/8 text-xs"
                  >
                    <span class="text-muted shrink-0">{{ t("accounts.initialBaseline") }}</span>
                    <span class="font-display text-text text-right">
                      {{ store.displayMoney(store.initialGlobalNZD) }}
                      <template v-if="store.initialGlobalUSD">
                        (${{ (store.initialGlobalUSD / 100).toFixed(2) }} USD)
                      </template>
                    </span>
                  </div>
                </div>
              </div>
            </template>
          </Card>

          <!-- NZ Savings Account -->
          <Card class="card-inner">
            <template #content>
              <div class="grid gap-2.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 text-sm font-semibold text-text">
                    <PiggyBank :size="16" class="text-accent" />
                    <strong>NZ Account</strong>
                  </div>
                  <Tag :value="t('accounts.salarySavings')" severity="success" class="text-[10px]!" />
                </div>

                <div class="grid gap-1.5">
                  <div class="grid">
                    <span class="text-[11px] text-muted">{{ t("accounts.currentSavings") }}</span>
                    <strong class="text-xl sm:text-2xl font-display font-bold tabular-nums text-accent">
                      {{ store.displayMoney(store.nzBalance) }}
                    </strong>
                  </div>
                  <div class="flex justify-between items-baseline gap-2 pt-1.5 border-t border-white/8 text-xs">
                    <span class="text-muted">{{ t("accounts.spentFromSavings") }}</span>
                    <span class="text-text font-display">{{ store.displayMoney(store.balances.nzSpent) }}</span>
                  </div>
                  <div class="flex justify-between items-baseline gap-2 pt-1.5 border-t border-white/8 text-xs">
                    <span class="text-muted">{{ t("accounts.savingsDeposits") }}</span>
                    <Button
                      type="button"
                      variant="link"
                      size="small"
                      class="p-0! h-auto! font-mono text-xs underline"
                      @click="showManageDepositsModal = true"
                    >
                      {{ t("accounts.recordedDeposits", { count: store.incomeLog.length }) }}
                    </Button>
                  </div>
                </div>
              </div>
            </template>
          </Card>
        </div>
      </div>

      <!-- Manage Savings Deposits Drawer -->
      <Drawer
        v-model:visible="showManageDepositsModal"
        position="bottom"
        class="w-full! max-w-full!"
        style="height: auto; max-height: 92dvh"
      >
        <template #header>
          <div class="grid gap-0.5">
            <h3 class="text-lg font-bold m-0">{{ t("accounts.depositsTitle") }}</h3>
            <span class="text-xs text-muted">
              {{ t("accounts.depositsCount", { count: store.incomeLog.length }) }}
            </span>
          </div>
        </template>

        <template #closebutton="{ closeCallback }">
          <div class="flex items-center gap-2">
            <Button
              type="button"
              severity="secondary"
              size="small"
              class="inline-flex items-center gap-1"
              @click="openLogIncome"
            >
              <Plus :size="14" />
              <span>{{ t("accounts.newDeposit") }}</span>
            </Button>
            <Button
              type="button"
              variant="text"
              severity="secondary"
              rounded
              aria-label="Close"
              @click="closeCallback"
            >
              <X :size="18" />
            </Button>
          </div>
        </template>

        <div class="pt-4 pb-2">
          <IncomeLogList :items="store.incomeLog" />
        </div>
      </Drawer>
    </template>
  </Card>
</template>

<script setup lang="ts">
/**
 * Personal dual-account overview (Global everyday capital vs. NZ Savings)
 * with baseline tracking and an inline savings-deposit history drawer.
 *
 * Connected to:
 * - Rendered on `Dashboard.vue` and `Settings.vue` / `AccountsSettings.vue`.
 * - Reads balances and opens `IncomeForm.vue` via `useExpenses` (`src/stores/expenses.ts`).
 * - Shares `IncomeLogList.vue` and `LEGACY_DEPOSIT_ACCOUNT_ID` (`src/lib/finance-personal.ts`).
 */
import { computed, shallowRef } from "vue";
import { RouterLink } from "vue-router";
import {
  Wallet,
  PiggyBank,
  ArrowRightLeft,
  Plus,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Settings,
  AlertCircle,
  CheckCircle2,
  History,
  X,
} from "lucide-vue-next";
import Card from "primevue/card";
import Button from "primevue/button";
import Drawer from "primevue/drawer";
import Tag from "primevue/tag";
import Message from "primevue/message";
import IncomeLogList from "@/components/IncomeLogList.vue";
import { useExpenses } from "@/stores/expenses";
import { LEGACY_DEPOSIT_ACCOUNT_ID } from "@/lib/finance-personal";
import { t } from "@/lib/i18n";

defineProps<{ compact?: boolean }>();

const store = useExpenses();
const showManageDepositsModal = shallowRef(false);

const spendComparison = computed(() => {
  const initial = store.initialGlobalNZD;
  const spent = store.balances.globalSpent;
  if (!initial) {
    return {
      hasBaseline: false,
      isOver: false,
      diff: 0,
      percent: 0,
      label: "No initial global baseline set",
    };
  }
  const isOver = spent > initial;
  const diff = Math.abs(initial - spent);
  const percent = Math.round((spent / initial) * 100);
  return {
    hasBaseline: true,
    isOver,
    diff,
    percent,
    label: isOver
      ? `Global everyday spending exceeds initial capital by ${store.displayMoney(diff)} (${percent}%)`
      : `Spent ${store.displayMoney(spent)} of ${store.displayMoney(initial)} initial funds (${percent}% · ${store.displayMoney(diff)} remaining)`,
  };
});

const netWorthComparison = computed(() => {
  const initial = store.initialGlobalNZD;
  const currentTotal = store.totalMoney;
  if (!initial) return null;
  const diff = currentTotal - initial;
  const isPositive = diff >= 0;
  return {
    isPositive,
    diff: Math.abs(diff),
    label: isPositive
      ? `+${store.displayMoney(diff)} total net gain vs initial global funds`
      : `-${store.displayMoney(Math.abs(diff))} total capital reduction`,
  };
});

function openLogIncome() {
  // Accounts has always been about the savings account, so default to it.
  store.openIncome(undefined, LEGACY_DEPOSIT_ACCOUNT_ID);
}
</script>
