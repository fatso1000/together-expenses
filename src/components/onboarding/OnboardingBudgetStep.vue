<template>
  <div class="space-y-5">
    <div class="space-y-1">
      <div class="flex items-center gap-2.5">
        <Target :size="20" class="text-accent shrink-0" />
        <h2 class="text-xl font-bold text-text m-0">
          {{ t("onboarding.budgetTitle") }}
        </h2>
      </div>
      <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
        {{ t("onboarding.budgetSubtitle") }}
      </p>
    </div>

    <!-- Live Weekly Pacing & Savings Preview -->
    <Card
      v-if="setup.effectiveWeeklyLimitCents.value > 0"
      class="card-inner card-success"
    >
      <template #content>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="grid gap-0.5">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {{ t("weeklyLimit.limit") }}
            </span>
            <strong class="text-base font-bold tabular-nums text-text">
              {{ store.displayMoney(setup.effectiveWeeklyLimitCents.value) }}
            </strong>
          </div>
          <div class="grid gap-0.5">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {{ t("onboarding.budgetDailyAllowance") }}
            </span>
            <strong class="text-base font-bold tabular-nums text-text">
              {{ store.displayMoney(setup.dailyAllowanceCents.value) }}
            </strong>
          </div>
          <div v-if="setup.weeklySalaryCents.value > 0" class="grid gap-0.5">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {{ t("weeklyLimit.salaryLabel") }}
            </span>
            <strong class="text-base font-bold tabular-nums text-text">
              {{ store.displayMoney(setup.weeklySalaryCents.value) }}
            </strong>
          </div>
          <div v-if="setup.weeklySalaryCents.value > 0" class="grid gap-0.5">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {{ t("weeklyLimit.targetSavings") }}
            </span>
            <strong class="text-base font-bold tabular-nums text-accent inline-flex items-baseline gap-1.5">
              <span>{{ store.displayMoney(setup.targetWeeklySavingsCents.value) }}</span>
              <span class="text-xs font-semibold text-muted">({{ setup.savingsRatePercent.value }}%)</span>
            </strong>
          </div>
        </div>
      </template>
    </Card>
    <Message v-else severity="secondary" :closable="false">
      {{ t("onboarding.budgetNoLimitYet") }}
    </Message>

    <!-- Mode Segmented Switch -->
    <SelectButton
      v-model="setup.budgetMode.value"
      :options="budgetModeOptions"
      optionLabel="label"
      optionValue="value"
      :allowEmpty="false"
      aria-label="Budget Mode"
      fluid
    />

    <!-- Structured Category Limits -->
    <div v-if="setup.budgetMode.value === 'structured'" class="space-y-3">
      <p class="text-xs text-muted m-0">
        {{ t("weeklyLimit.structuredHint") }}
      </p>

      <div class="grid gap-2">
        <div
          v-for="row in setup.categoryLimitRows.value"
          :key="row.id"
          class="grid grid-cols-[1fr_110px_40px] sm:grid-cols-[1fr_150px_40px] gap-2 items-center"
        >
          <Select
            v-model="row.category"
            :options="categoryOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />

          <InputText
            v-model="row.amountText"
            inputmode="decimal"
            placeholder="0.00"
            fluid
          />

          <Button
            type="button"
            variant="text"
            severity="danger"
            rounded
            size="small"
            aria-label="Remove category limit"
            @click="setup.removeBudgetCategoryRow(row.id)"
          >
            <Trash2 :size="15" />
          </Button>
        </div>
      </div>

      <!-- Quick Starter Chips + Add Row -->
      <div class="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          severity="secondary"
          size="small"
          class="inline-flex items-center gap-1.5"
          @click="setup.addBudgetCategoryRow()"
        >
          <Plus :size="14" />
          <span>{{ t("weeklyLimit.addCategoryLimit") }}</span>
        </Button>

        <template v-if="unusedStarterCategories.length">
          <span class="text-[11px] text-muted ml-1">
            {{ t("onboarding.budgetStarterLabel") }}
          </span>
          <Button
            v-for="cat in unusedStarterCategories"
            :key="cat"
            type="button"
            severity="secondary"
            variant="outlined"
            size="small"
            class="text-xs py-1! px-2.5! text-text! inline-flex items-center gap-1.5"
            :style="categorySurfaceStyle(resolveCategoryColor(cat, store.categoryDefinitions))"
            @click="setup.addBudgetCategoryRow(cat)"
          >
            <CategoryIcon :category="cat" :size="14" bare />
            <span>+ {{ categoryLabel(cat) }}</span>
          </Button>
        </template>
      </div>
    </div>

    <!-- Single Overall Limit -->
    <div v-else class="space-y-2">
      <label class="flex flex-col gap-1.5 text-xs font-medium text-muted">
        <span>{{ t("weeklyLimit.limit") }} · NZD</span>
        <InputText
          v-model="setup.singleWeeklyLimit.value"
          inputmode="decimal"
          placeholder="e.g. 500.00"
          fluid
        />
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Personal onboarding step 2: configures either structured per-category weekly limits or a single overall weekly limit.
 * Rendered by `OnboardingFlow.vue` when `setup.currentStepId === "budget"`.
 * Connects to `useOnboardingSetup.ts`, `useExpenses` (`displayMoney`, `categoryDefinitions`), and `src/lib/category-style.ts`.
 */
import { computed } from "vue";
import { Plus, Target, Trash2 } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import { useExpenses } from "@/stores/expenses";
import { useI18n } from "@/lib/i18n";
import {
  categorySurfaceStyle,
  resolveCategoryColor,
} from "@/lib/category-style";
import CategoryIcon from "@/components/CategoryIcon.vue";
import type { OnboardingSetupContext } from "@/composables/useOnboardingSetup";

const props = defineProps<{
  setup: OnboardingSetupContext;
}>();

const store = useExpenses();
const { t, categoryLabel } = useI18n();

const budgetModeOptions = computed(() => [
  { value: "structured" as const, label: t("weeklyLimit.structuredTab") },
  { value: "quick" as const, label: t("weeklyLimit.singleTab") },
]);

const starterSuggestions = [
  "Rent",
  "Groceries",
  "Bills",
  "Petrol",
  "Eating out",
  "Shopping",
  "Other",
];

const categoryOptions = computed(() =>
  props.setup.availableCategories.value.map((cat) => ({
    value: cat,
    label: categoryLabel(cat),
  })),
);

const unusedStarterCategories = computed(() => {
  const used = new Set(
    props.setup.categoryLimitRows.value.map((row) =>
      row.category.toLowerCase(),
    ),
  );
  return starterSuggestions.filter((cat) => !used.has(cat.toLowerCase()));
});
</script>
