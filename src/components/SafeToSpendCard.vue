<template>
  <section
    class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 md:p-6 shadow-sm space-y-4 mb-4 sm:mb-5 min-w-0"
    :aria-label="t('plan.safeToSpendTitle')"
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex items-start gap-3 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
          <Compass :size="18" />
        </div>
        <div class="min-w-0 space-y-0.5">
          <h2 class="text-base sm:text-lg font-bold text-text m-0 leading-snug">
            {{ t("plan.safeToSpendTitle") }}
          </h2>
          <p class="text-xs text-muted m-0 leading-relaxed">
            {{ t("plan.safeToSpendSubtitle") }}
          </p>
        </div>
      </div>

      <RouterLink
        to="/plan"
        class="inline-flex items-center gap-1 text-xs font-semibold text-accent no-underline hover:underline shrink-0"
      >
        <span>{{ t("plan.openPlan") }}</span>
        <ChevronRight :size="14" />
      </RouterLink>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
      <Card class="highlighted sm:col-span-1">
        <template #subtitle>{{ t("plan.safeThisWeek") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong
              class="text-2xl sm:text-3xl font-bold font-heading tabular-nums"
              :class="store.safeToSpend.status === 'over' ? 'text-red-400' : ''"
            >
              {{ store.displayMoney(store.safeToSpend.safeToSpendCents) }}
            </strong>
            <small class="text-xs opacity-80 tabular-nums">
              {{
                t("plan.dailyPace", {
                  amount: store.displayMoney(store.safeToSpend.dailySafeToSpendCents),
                  days: store.safeToSpend.daysLeftInWeek,
                })
              }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("plan.reservedBillsAndGoals") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-text">
              {{
                store.displayMoney(
                  store.safeToSpend.reservedBillsCents +
                    store.safeToSpend.reservedGoalsCents,
                )
              }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ t("plan.billsShort") }}: {{ store.displayMoney(store.safeToSpend.reservedBillsCents) }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("plan.runwayLabel") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-accent">
              {{
                store.runwayMonths !== null
                  ? t("plan.runwayMonths", { months: store.runwayMonths })
                  : "—"
              }}
            </strong>
            <small class="text-xs text-muted">
              {{ t("plan.goalsActiveCount", { count: activeGoalsCount }) }}
            </small>
          </div>
        </template>
      </Card>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * Personal dashboard summary card showing weekly safe-to-spend balance,
 * reserved bills/goals, and financial runway.
 *
 * Connected to:
 * - Rendered on `Dashboard.vue` in Personal mode and links to `/plan` (`PlanView.vue`).
 * - Reads derived `safeToSpend`, `runwayMonths`, and `goals` from `useExpenses` (`src/stores/expenses.ts`).
 */
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { ChevronRight, Compass } from "lucide-vue-next";
import Card from "primevue/card";
import { useExpenses } from "@/stores/expenses";
import { useI18n } from "@/lib/i18n";

const store = useExpenses();
const { t } = useI18n();

const activeGoalsCount = computed(
  () => store.goals.filter((g) => !g.archived).length,
);
</script>
