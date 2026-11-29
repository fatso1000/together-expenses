<template>
  <div class="grid gap-4 sm:gap-5 min-w-0">
    <!-- Top KPI Strip -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
      <Card class="highlighted col-span-2 lg:col-span-1">
        <template #subtitle>{{ t("plan.safeThisWeek") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-2xl sm:text-3xl font-bold font-heading tabular-nums">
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
        <template #subtitle>{{ t("plan.monthIncome") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-accent">
              {{ store.displayMoney(store.monthIncomeTotal) }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ store.monthIncomes.length }} {{ t("plan.incomeEntries") }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("plan.runwayLabel") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-text">
              {{
                store.runwayMonths !== null
                  ? t("plan.runwayMonths", { months: store.runwayMonths })
                  : "—"
              }}
            </strong>
            <small class="text-xs text-muted">{{ t("plan.runwayHint") }}</small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("plan.goalsSavedTotal") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-text">
              {{ store.displayMoney(totalGoalsSavedCents) }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ t("plan.ofTarget", { target: store.displayMoney(totalGoalsTargetCents) }) }}
            </small>
          </div>
        </template>
      </Card>
    </div>

    <!-- Payday Allocation Split Section -->
    <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 md:p-6 shadow-sm space-y-4 min-w-0">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-start gap-3 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
            <PieChart :size="18" />
          </div>
          <div class="min-w-0 space-y-0.5">
            <h2 class="text-base sm:text-lg font-bold text-text m-0 leading-snug">
              {{ t("plan.paydaySplitTitle") }}
            </h2>
            <p class="text-xs text-muted m-0 leading-relaxed">
              {{ t("plan.paydaySplitSubtitle") }}
            </p>
          </div>
        </div>

        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          size="small"
          class="inline-flex items-center gap-1.5 min-h-11"
          @click="store.openIncome()"
        >
          <Plus :size="16" />
          <span>{{ t("plan.logIncome") }}</span>
        </Button>
      </div>

      <!-- Quick Presets -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <Button
          v-for="preset in ALLOCATION_PRESETS"
          :key="preset.id"
          type="button"
          variant="text"
          severity="secondary"
          class="flex! flex-col! items-start! gap-1! p-3.5! rounded-xl! border! text-left!"
          :class="
            isPresetActive(preset.plan)
              ? 'border-accent! bg-[var(--success-bg)]/35! ring-1! ring-accent/40!'
              : 'border-[var(--border)]! bg-[var(--surface-card)]!'
          "
          @click="applyPreset(preset.plan)"
        >
          <span class="text-sm font-bold text-text">{{ t(preset.labelKey) }}</span>
          <span class="text-xs text-muted font-normal">{{ t(preset.descKey) }}</span>
        </Button>
      </div>

      <!-- Live Breakdown Cards based on Weekly Salary or Monthly Income -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1.5">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("plan.bucketBills") }} ({{ planDraft.billsPercent }}%)
          </span>
          <strong class="text-lg sm:text-xl font-bold font-heading tabular-nums text-text">
            {{ store.displayMoney(allocationPreview.billsCents) }}
          </strong>
          <InputText
            v-model="billsPctText"
            inputmode="numeric"
            :aria-label="t('plan.bucketBills')"
            fluid
          />
        </article>

        <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1.5">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("plan.bucketSpending") }} ({{ planDraft.spendingPercent }}%)
          </span>
          <strong class="text-lg sm:text-xl font-bold font-heading tabular-nums text-text">
            {{ store.displayMoney(allocationPreview.spendingCents) }}
          </strong>
          <InputText
            v-model="spendingPctText"
            inputmode="numeric"
            :aria-label="t('plan.bucketSpending')"
            fluid
          />
        </article>

        <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1.5">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("plan.bucketSavings") }} ({{ planDraft.savingsPercent }}%)
          </span>
          <strong class="text-lg sm:text-xl font-bold font-heading tabular-nums text-accent">
            {{ store.displayMoney(allocationPreview.savingsCents) }}
          </strong>
          <InputText
            v-model="savingsPctText"
            inputmode="numeric"
            :aria-label="t('plan.bucketSavings')"
            fluid
          />
        </article>

        <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid gap-1.5">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("plan.bucketInvest") }} ({{ planDraft.investPercent }}%)
          </span>
          <strong class="text-lg sm:text-xl font-bold font-heading tabular-nums text-accent">
            {{ store.displayMoney(allocationPreview.investCents) }}
          </strong>
          <InputText
            v-model="investPctText"
            inputmode="numeric"
            :aria-label="t('plan.bucketInvest')"
            fluid
          />
        </article>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="text-xs text-muted">
          {{ t("plan.basedOnWeeklyPay", { amount: store.displayMoney(referenceWeeklyIncomeCents) }) }}
          ·
          <span
            class="font-semibold tabular-nums"
            :class="allocationPreview.totalPercent === 100 ? 'text-accent' : 'text-amber-400'"
          >
            {{ allocationPreview.totalPercent }}% / 100%
          </span>
        </div>

        <Button
          type="button"
          severity="primary"
          size="small"
          class="min-h-11"
          :disabled="allocationPreview.totalPercent !== 100 || savingPlan"
          @click="savePlan"
        >
          {{ t("plan.saveSplit") }}
        </Button>
      </div>
    </section>

    <!-- Savings Goal Buckets -->
    <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 md:p-6 shadow-sm space-y-4 min-w-0">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-start gap-3 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
            <Target :size="18" />
          </div>
          <div class="min-w-0 space-y-0.5">
            <h2 class="text-base sm:text-lg font-bold text-text m-0 leading-snug">
              {{ t("plan.goalsTitle") }}
            </h2>
            <p class="text-xs text-muted m-0 leading-relaxed">
              {{ t("plan.goalsSubtitle") }}
            </p>
          </div>
        </div>

        <Button
          type="button"
          severity="primary"
          size="small"
          class="inline-flex items-center gap-1.5 min-h-11"
          @click="openGoalDrawer()"
        >
          <Plus :size="16" />
          <span>{{ t("plan.addGoal") }}</span>
        </Button>
      </div>

      <div
        v-if="!goalProgressList.length"
        class="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/50 p-6 text-center flex flex-col items-center gap-2"
      >
        <Target :size="26" class="text-muted" />
        <p class="text-xs text-muted m-0">{{ t("plan.noGoalsYet") }}</p>
      </div>

      <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <article
          v-for="item in goalProgressList"
          :key="item.goal.id"
          class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-3"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <h3 class="text-sm sm:text-base font-bold text-text m-0 truncate">
                {{ item.goal.name }}
              </h3>
              <p class="text-xs text-muted m-0 tabular-nums">
                {{ store.displayMoney(item.goal.currentAmount) }} /
                {{ store.displayMoney(item.goal.targetAmount) }}
                <span v-if="item.goal.targetDate"> · {{ item.goal.targetDate }}</span>
              </p>
            </div>
            <Tag
              :value="`${item.percent}%`"
              :severity="item.isComplete ? 'success' : 'secondary'"
              class="tabular-nums"
            />
          </div>

          <ProgressBar :value="item.percent" :showValue="false" class="h-2!" />

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div class="flex items-center gap-1.5">
              <Button
                type="button"
                severity="secondary"
                variant="outlined"
                size="small"
                @click="quickContribute(item.goal.id, 5000)"
              >
                +$50
              </Button>
              <Button
                type="button"
                severity="secondary"
                variant="outlined"
                size="small"
                @click="quickContribute(item.goal.id, 10000)"
              >
                +$100
              </Button>
            </div>
            <div class="flex items-center gap-1">
              <Button
                type="button"
                variant="text"
                severity="secondary"
                size="small"
                rounded
                :aria-label="t('common.edit')"
                :title="t('common.edit')"
                @click="openGoalDrawer(item.goal)"
              >
                <Pencil :size="15" />
              </Button>
              <Button
                type="button"
                variant="text"
                severity="danger"
                size="small"
                rounded
                :aria-label="t('common.delete')"
                :title="t('common.delete')"
                @click="store.removeGoal(item.goal.id)"
              >
                <Trash2 :size="15" />
              </Button>
            </div>
          </div>
        </article>
      </div>
    </section>

    <!-- Recent Income Entries -->
    <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 md:p-6 shadow-sm space-y-4 min-w-0">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-start gap-3 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
            <TrendingUp :size="18" />
          </div>
          <div class="min-w-0 space-y-0.5">
            <h2 class="text-base sm:text-lg font-bold text-text m-0 leading-snug">
              {{ t("plan.recentIncomeTitle") }}
            </h2>
            <p class="text-xs text-muted m-0">
              {{ t("plan.recentIncomeSubtitle") }}
            </p>
          </div>
        </div>
      </div>

      <div
        v-if="!store.incomes.length"
        class="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/50 p-6 text-center flex flex-col items-center gap-2"
      >
        <TrendingUp :size="24" class="text-muted" />
        <p class="text-xs text-muted m-0">{{ t("plan.noIncomeYet") }}</p>
      </div>

      <div v-else class="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden">
        <div
          v-for="inc in store.incomes.slice(0, 10)"
          :key="inc.id"
          class="flex items-center justify-between gap-3 px-3.5 py-3"
        >
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <strong class="text-sm text-text">{{ t(`plan.sources.${inc.source}`) }}</strong>
              <span class="text-xs text-muted tabular-nums">{{ inc.date }}</span>
            </div>
            <p v-if="inc.note" class="text-xs text-muted m-0 truncate">{{ inc.note }}</p>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <strong class="text-sm sm:text-base font-bold font-heading tabular-nums text-accent">
              +{{ store.displayMoney(inc.amount) }}
            </strong>
            <Button
              type="button"
              variant="text"
              severity="danger"
              size="small"
              rounded
              :aria-label="t('common.delete')"
              :title="t('common.delete')"
              @click="store.removeIncome(inc.id)"
            >
              <Trash2 :size="15" />
            </Button>
          </div>
        </div>
      </div>
    </section>

    <!-- Add / Edit Goal Drawer -->
    <Drawer
      v-model:visible="goalDrawerOpen"
      position="right"
      class="w-full! sm:w-[440px]! max-w-full!"
    >
      <template #header>
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center">
            <Target :size="18" />
          </div>
          <h3 class="text-base sm:text-lg font-bold text-text m-0">
            {{ editingGoal ? t("plan.editGoal") : t("plan.addGoal") }}
          </h3>
        </div>
      </template>

      <form class="space-y-4 pt-2 pb-6" @submit.prevent="submitGoal">
        <Message v-if="goalError" severity="error" :closable="false">
          {{ goalError }}
        </Message>

        <div class="flex flex-col gap-1.5">
          <label for="goal-name" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("plan.goalName") }}
          </label>
          <InputText
            id="goal-name"
            v-model="goalName"
            :placeholder="t('plan.goalNamePlaceholder')"
            required
            fluid
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="flex flex-col gap-1.5">
            <label for="goal-target" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("plan.goalTarget") }} (NZD)
            </label>
            <InputText
              id="goal-target"
              v-model="goalTargetText"
              inputmode="decimal"
              placeholder="5000.00"
              required
              fluid
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label for="goal-current" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("plan.goalSaved") }} (NZD)
            </label>
            <InputText
              id="goal-current"
              v-model="goalCurrentText"
              inputmode="decimal"
              placeholder="0.00"
              fluid
            />
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="goal-date" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("plan.goalTargetDate") }}
          </label>
          <DatePicker
            v-model="goalTargetDate"
            inputId="goal-date"
            dateFormat="yy-mm-dd"
            showIcon
            iconDisplay="input"
            fluid
          />
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            class="min-h-11"
            @click="goalDrawerOpen = false"
          >
            {{ t("common.cancel") }}
          </Button>
          <Button type="submit" severity="primary" class="min-h-11">
            {{ t("common.save") }}
          </Button>
        </div>
      </form>
    </Drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { Pencil, PieChart, Plus, Target, Trash2, TrendingUp } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import DatePicker from "primevue/datepicker";
import Drawer from "primevue/drawer";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import ProgressBar from "primevue/progressbar";
import Tag from "primevue/tag";
import { useExpenses, friendlyError } from "@/stores/expenses";
import {
  ALLOCATION_PRESETS,
  calculateGoalProgress,
  calculatePaydayAllocation,
} from "@/lib/finance-personal";
import {
  formatIsoDate,
  parseIsoDate,
  parseMoney,
  parseOptionalMoney,
} from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import type { AllocationPlan, GoalBucket } from "@/lib/types";

const store = useExpenses();
const { t } = useI18n();

const billsPctText = shallowRef(String(store.allocationPlan.billsPercent));
const spendingPctText = shallowRef(String(store.allocationPlan.spendingPercent));
const savingsPctText = shallowRef(String(store.allocationPlan.savingsPercent));
const investPctText = shallowRef(String(store.allocationPlan.investPercent));
const savingPlan = shallowRef(false);

function toPct(value: string): number {
  const num = Number.parseInt(value.replace(/[^\d]/g, ""), 10);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

const planDraft = computed<AllocationPlan>(() => ({
  billsPercent: toPct(billsPctText.value),
  spendingPercent: toPct(spendingPctText.value),
  savingsPercent: toPct(savingsPctText.value),
  investPercent: toPct(investPctText.value),
}));

const referenceWeeklyIncomeCents = computed(() => {
  if (store.salary.weeklyAverageNZD > 0) return store.salary.weeklyAverageNZD;
  if (store.monthIncomeTotal > 0) return Math.round(store.monthIncomeTotal / 4.33);
  return 0;
});

const allocationPreview = computed(() =>
  calculatePaydayAllocation(referenceWeeklyIncomeCents.value, planDraft.value),
);

function isPresetActive(preset: AllocationPlan): boolean {
  return (
    planDraft.value.billsPercent === preset.billsPercent &&
    planDraft.value.spendingPercent === preset.spendingPercent &&
    planDraft.value.savingsPercent === preset.savingsPercent &&
    planDraft.value.investPercent === preset.investPercent
  );
}

function applyPreset(preset: AllocationPlan) {
  billsPctText.value = String(preset.billsPercent);
  spendingPctText.value = String(preset.spendingPercent);
  savingsPctText.value = String(preset.savingsPercent);
  investPctText.value = String(preset.investPercent);
}

async function savePlan() {
  savingPlan.value = true;
  try {
    await store.saveAllocationPlan(planDraft.value);
  } finally {
    savingPlan.value = false;
  }
}

const goalProgressList = computed(() =>
  store.goals
    .filter((g) => !g.archived)
    .map((g) => calculateGoalProgress(g)),
);

const totalGoalsSavedCents = computed(() =>
  goalProgressList.value.reduce((sum, item) => sum + item.goal.currentAmount, 0),
);

const totalGoalsTargetCents = computed(() =>
  goalProgressList.value.reduce((sum, item) => sum + item.goal.targetAmount, 0),
);

const goalDrawerOpen = shallowRef(false);
const editingGoal = ref<GoalBucket | null>(null);
const goalName = shallowRef("");
const goalTargetText = shallowRef("");
const goalCurrentText = shallowRef("");
const goalTargetDate = shallowRef<Date | null>(null);
const goalError = shallowRef("");

function openGoalDrawer(existing?: GoalBucket) {
  editingGoal.value = existing ?? null;
  goalName.value = existing?.name ?? "";
  goalTargetText.value = existing ? (existing.targetAmount / 100).toFixed(2) : "";
  goalCurrentText.value = existing ? (existing.currentAmount / 100).toFixed(2) : "0.00";
  goalTargetDate.value = existing?.targetDate ? parseIsoDate(existing.targetDate) : null;
  goalError.value = "";
  goalDrawerOpen.value = true;
}

async function submitGoal() {
  goalError.value = "";
  try {
    const targetAmount = parseMoney(goalTargetText.value);
    const currentAmount = parseOptionalMoney(goalCurrentText.value);
    const targetDate = formatIsoDate(goalTargetDate.value) || undefined;
    await store.saveGoal({
      ...(editingGoal.value ? { id: editingGoal.value.id } : {}),
      name: goalName.value.trim(),
      targetAmount,
      currentAmount,
      ...(targetDate ? { targetDate } : {}),
      color: editingGoal.value?.color ?? "#38e2ab",
      icon: editingGoal.value?.icon ?? "Target",
    });
    goalDrawerOpen.value = false;
  } catch (reason) {
    goalError.value = friendlyError(reason);
  }
}

async function quickContribute(goalId: string, cents: number) {
  await store.contributeToGoal(goalId, cents);
}
</script>
