<template>
  <Drawer
    :visible="true"
    position="right"
    :dismissable="!busy"
    :closeOnEscape="!busy"
    class="w-full! sm:w-[460px]! max-w-full!"
    @update:visible="onVisibleChange"
  >
    <template #header>
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
          <TrendingUp :size="18" />
        </div>
        <div class="min-w-0">
          <h3 class="text-base sm:text-lg font-bold text-text m-0 truncate">
            {{ existing ? t("plan.editIncome") : t("plan.logIncome") }}
          </h3>
          <p class="text-xs text-muted m-0 truncate">
            {{ t("plan.logIncomeSubtitle") }}
          </p>
        </div>
      </div>
    </template>

    <form class="space-y-4 pt-2 pb-6" @submit.prevent="submit">
      <Message v-if="failure" severity="error" :closable="false">
        {{ failure }}
      </Message>

      <div class="flex flex-col gap-1.5">
        <label for="income-amount" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("expenses.amount") }} (NZD)
        </label>
        <InputText
          id="income-amount"
          v-model="amountText"
          inputmode="decimal"
          placeholder="0.00"
          required
          fluid
        />
      </div>

      <div v-if="!isLegacyDeposit" class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div class="flex flex-col gap-1.5">
          <label for="income-source" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("plan.incomeSource") }}
          </label>
          <Select
            id="income-source"
            v-model="source"
            :options="sourceOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="income-account" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("expenses.account") }}
          </label>
          <Select
            id="income-account"
            v-model="accountId"
            :options="accountOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="income-date" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("expenses.date") }}
        </label>
        <DatePicker
          v-model="selectedDate"
          inputId="income-date"
          dateFormat="yy-mm-dd"
          showIcon
          iconDisplay="input"
          fluid
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="income-note" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("expenses.note") }}
        </label>
        <Textarea
          id="income-note"
          v-model="note"
          rows="2"
          :placeholder="t('plan.incomeNotePlaceholder')"
          fluid
        />
      </div>

      <div class="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          class="min-h-11"
          @click="emit('close')"
        >
          {{ t("common.cancel") }}
        </Button>
        <Button
          type="submit"
          severity="primary"
          class="min-h-11"
          :disabled="busy"
        >
          {{ busy ? t("common.saving") : t("common.save") }}
        </Button>
      </div>
    </form>
  </Drawer>
</template>

<script setup lang="ts">
/**
 * Slide-over drawer for logging or editing personal income entries and
 * legacy NZ savings deposits.
 *
 * Connected to:
 * - Opened from `PlanView.vue` and `AccountsOverview.vue` via `store.openIncome`.
 * - Persists through `useExpenses().saveIncome` and `saveSavingsRecord` (`src/stores/expenses.ts`).
 */
import { computed, shallowRef } from "vue";
import { TrendingUp } from "lucide-vue-next";
import Drawer from "primevue/drawer";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import DatePicker from "primevue/datepicker";
import Textarea from "primevue/textarea";
import Message from "primevue/message";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { formatIsoDate, parseIsoDate, parseMoney, today } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import type { IncomeEntry, IncomeSource, SavingsRecord } from "@/lib/types";

const props = defineProps<{
  // A legacy savings deposit has no `source`; it is edited in place so older
  // data keeps its original shape.
  existing?: IncomeEntry | SavingsRecord;
  defaultAccountId?: string;
}>();

const emit = defineEmits<{
  close: [];
}>();

const store = useExpenses();
const { t } = useI18n();

const amountText = shallowRef(
  props.existing ? (props.existing.amount / 100).toFixed(2) : "",
);
const existingIncome = computed<IncomeEntry | undefined>(() =>
  props.existing && "source" in props.existing ? props.existing : undefined,
);
const existingDeposit = computed<SavingsRecord | undefined>(() =>
  props.existing && !("source" in props.existing) ? props.existing : undefined,
);
const isLegacyDeposit = computed(() => Boolean(existingDeposit.value));

function resolveDefaultAccountId(): string {
  const requested = props.defaultAccountId;
  const isKnownAccount = store.activeAccountsList.some(
    (acc) => acc.id === requested,
  );
  if (requested && isKnownAccount) return requested;
  return store.activeAccountsList[0]?.id ?? "nz";
}

const source = shallowRef<IncomeSource>(existingIncome.value?.source ?? "salary");
const accountId = shallowRef<string>(
  existingIncome.value?.accountId ?? resolveDefaultAccountId(),
);
const selectedDate = shallowRef<Date | null>(
  parseIsoDate(props.existing?.date ?? today()),
);
const note = shallowRef(props.existing?.note ?? "");
const busy = shallowRef(false);
const failure = shallowRef("");

const sourceOptions = computed(() => [
  { value: "salary" as const, label: t("plan.sources.salary") },
  { value: "freelance" as const, label: t("plan.sources.freelance") },
  { value: "bonus" as const, label: t("plan.sources.bonus") },
  { value: "refund" as const, label: t("plan.sources.refund") },
  { value: "investment" as const, label: t("plan.sources.investment") },
  { value: "other" as const, label: t("plan.sources.other") },
]);

const accountOptions = computed(() =>
  store.activeAccountsList.map((acc) => ({
    value: acc.id,
    label: acc.name,
  })),
);

function onVisibleChange(visible: boolean) {
  if (!visible && !busy.value) emit("close");
}

async function submit() {
  if (busy.value) return;
  failure.value = "";
  busy.value = true;
  try {
    const amount = parseMoney(amountText.value);
    const date = formatIsoDate(selectedDate.value) || today();

    if (existingDeposit.value) {
      await store.saveSavingsRecord({
        ...existingDeposit.value,
        amount,
        date,
        note: note.value.trim(),
      });
      emit("close");
      return;
    }

    await store.saveIncome(
      {
        amount,
        currency: "NZD",
        source: source.value,
        accountId: accountId.value,
        date,
        note: note.value.trim(),
      },
      existingIncome.value,
    );
    emit("close");
  } catch (reason) {
    failure.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}
</script>
