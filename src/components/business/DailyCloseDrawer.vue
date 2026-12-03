<template>
  <Drawer
    v-model:visible="store.dailyCloseOpen"
    position="right"
    :dismissable="!busy"
    :closeOnEscape="!busy"
    class="w-full! sm:w-[460px]! max-w-full!"
  >
    <template #header>
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
          <Calculator :size="18" />
        </div>
        <div class="min-w-0">
          <h3 class="text-base sm:text-lg font-bold text-text m-0 truncate">
            {{ t("business.till.title") }}
          </h3>
          <p class="text-xs text-muted m-0 truncate">
            {{ t("business.till.subtitle") }}
          </p>
        </div>
      </div>
    </template>

    <form class="space-y-4 pt-2 pb-6" @submit.prevent="submitClose">
      <Message v-if="failure" severity="error" :closable="false">
        {{ failure }}
      </Message>

      <div class="flex flex-col gap-1.5">
        <label for="till-date" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("expenses.date") }}
        </label>
        <DatePicker
          v-model="selectedDate"
          inputId="till-date"
          dateFormat="yy-mm-dd"
          showIcon
          iconDisplay="input"
          fluid
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="till-float" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("business.till.openingFloat") }} (NZD)
        </label>
        <InputText
          id="till-float"
          v-model="openingFloatText"
          inputmode="decimal"
          placeholder="300.00"
          fluid
        />
      </div>

      <!-- Expected Cash Breakdown -->
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-2 text-xs">
        <div class="flex justify-between gap-2">
          <span class="text-muted">{{ t("business.till.openingFloat") }}</span>
          <span class="font-mono tabular-nums text-text">{{ money(openingFloatCents, "NZD") }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span class="text-muted">+ {{ t("business.till.cashSales") }}</span>
          <span class="font-mono tabular-nums text-accent">+{{ money(cashSalesCents, "NZD") }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span class="text-muted">− {{ t("business.till.cashPaidOuts") }}</span>
          <span class="font-mono tabular-nums text-red-400">−{{ money(cashExpensesCents, "NZD") }}</span>
        </div>
        <div class="flex justify-between gap-2 pt-2 border-t border-white/10 text-sm font-bold">
          <span class="text-text">{{ t("business.till.expectedCash") }}</span>
          <span class="font-heading tabular-nums text-text">{{ money(expectedCashCents, "NZD") }}</span>
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="till-counted" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("business.till.countedCash") }} (NZD)
        </label>
        <InputText
          id="till-counted"
          v-model="countedCashText"
          inputmode="decimal"
          placeholder="0.00"
          required
          fluid
        />
      </div>

      <!-- Live Over/Short Variance Banner -->
      <div
        v-if="countedCashText.trim().length > 0"
        class="rounded-xl border px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold"
        :class="
          varianceCents === 0
            ? 'bg-[var(--success-bg)] border-[var(--success-border)] text-[var(--success-colour)]'
            : varianceCents > 0
              ? 'bg-[var(--info-bg)] border-[var(--info-border)] text-[var(--info-colour)]'
              : 'bg-[var(--danger-bg)] border-[var(--danger-border)] text-[var(--danger-colour)]'
        "
      >
        <span>
          {{
            varianceCents === 0
              ? t("business.till.balanced")
              : varianceCents > 0
                ? t("business.till.overBy")
                : t("business.till.shortBy")
          }}
        </span>
        <strong class="font-heading tabular-nums text-sm">
          {{ varianceCents >= 0 ? "+" : "−" }}{{ money(Math.abs(varianceCents), "NZD") }}
        </strong>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="till-note" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("expenses.note") }}
        </label>
        <Textarea
          id="till-note"
          v-model="note"
          rows="2"
          :placeholder="t('business.till.notePlaceholder')"
          fluid
        />
      </div>

      <div class="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          class="min-h-11"
          :disabled="busy"
          @click="store.dailyCloseOpen = false"
        >
          {{ t("common.cancel") }}
        </Button>
        <Button type="submit" severity="primary" class="min-h-11" :disabled="busy">
          {{ t("business.till.saveClose") }}
        </Button>
      </div>
    </form>
  </Drawer>
</template>

<script setup lang="ts">
/**
 * End-of-day till cash-up drawer calculating expected cash (opening float +
 * paid cash sales - cash expenses) and live over/short variance.
 *
 * Connected to:
 * - Rendered in `App.vue` / `Dashboard.vue`, controlled by `store.dailyCloseOpen`.
 * - Computes till math via `src/lib/finance-business.ts` and saves via `useExpenses().saveDailyClose`.
 */
import { computed, shallowRef, watch } from "vue";
import { Calculator } from "lucide-vue-next";
import Drawer from "primevue/drawer";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import DatePicker from "primevue/datepicker";
import Textarea from "primevue/textarea";
import Message from "primevue/message";
import { useExpenses, friendlyError } from "@/stores/expenses";
import {
  formatIsoDate,
  money,
  parseIsoDate,
  parseOptionalMoney,
  today,
} from "@/lib/finance";
import {
  buildDailyCloseRecord,
  calculateExpectedTillCash,
} from "@/lib/finance-business";
import { useI18n } from "@/lib/i18n";

const store = useExpenses();
const { t } = useI18n();

const defaultFloat = computed(() => {
  const cashAcc = store.activeAccountsList.find((a) => a.kind === "cash");
  return cashAcc && cashAcc.initialBalance > 0
    ? (cashAcc.initialBalance / 100).toFixed(2)
    : "300.00";
});

const selectedDate = shallowRef<Date | null>(parseIsoDate(today()));
const openingFloatText = shallowRef(defaultFloat.value);
const countedCashText = shallowRef("");
const note = shallowRef("");
const busy = shallowRef(false);
const failure = shallowRef("");

// Reset date, float, and error state whenever the drawer reopens (e.g. after midnight or account edits).
watch(
  () => store.dailyCloseOpen,
  (isOpen) => {
    if (isOpen) {
      selectedDate.value = parseIsoDate(today());
      openingFloatText.value = defaultFloat.value;
      countedCashText.value = "";
      note.value = "";
      failure.value = "";
    }
  },
);

const targetDateIso = computed(
  () => formatIsoDate(selectedDate.value) || today(),
);

const openingFloatCents = computed(() => {
  try {
    return parseOptionalMoney(openingFloatText.value);
  } catch {
    return 0;
  }
});

const cashAccountIds = computed(
  () =>
    new Set(
      store.activeAccountsList
        .filter((a) => a.kind === "cash")
        .map((a) => a.id),
    ),
);

const cashSalesCents = computed(() =>
  store.sales
    .filter(
      (s) =>
        s.date === targetDateIso.value &&
        s.status === "paid" &&
        s.paymentMethod === "cash",
    )
    .reduce((sum, s) => sum + s.amount, 0),
);

const cashExpensesCents = computed(() =>
  store.expenses
    .filter(
      (e) =>
        e.date === targetDateIso.value &&
        e.status !== "pending" &&
        cashAccountIds.value.has(e.accountId ?? ""),
    )
    .reduce((sum, e) => sum + e.amount, 0),
);

const expectedCashCents = computed(() =>
  calculateExpectedTillCash(
    openingFloatCents.value,
    cashSalesCents.value,
    cashExpensesCents.value,
  ),
);

const countedCashCents = computed(() => {
  try {
    return parseOptionalMoney(countedCashText.value);
  } catch {
    return 0;
  }
});

const varianceCents = computed(
  () => countedCashCents.value - expectedCashCents.value,
);

async function submitClose() {
  if (busy.value) return;
  failure.value = "";
  busy.value = true;
  try {
    const openingFloat = parseOptionalMoney(openingFloatText.value);
    const countedCash = parseOptionalMoney(countedCashText.value);
    const record = buildDailyCloseRecord({
      date: targetDateIso.value,
      openingFloat,
      cashSales: cashSalesCents.value,
      cashExpenses: cashExpensesCents.value,
      countedCash,
      note: note.value,
    });
    await store.saveDailyClose(record);
    countedCashText.value = "";
    note.value = "";
    store.dailyCloseOpen = false;
  } catch (reason) {
    failure.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}
</script>
