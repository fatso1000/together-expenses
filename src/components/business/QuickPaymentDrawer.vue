<template>
  <Drawer
    v-model:visible="visible"
    position="right"
    class="w-full! sm:w-[460px]! max-w-full!"
    :dismissable="!busy"
    :closeOnEscape="!busy"
  >
    <template #header>
      <div class="flex items-center gap-2.5 min-w-0">
        <div
          class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          :class="
            direction === 'out'
              ? 'bg-[var(--warning-bg)] text-[var(--warning-colour)]'
              : 'bg-[var(--success-bg)] text-accent'
          "
        >
          <ArrowUpRight v-if="direction === 'out'" :size="18" />
          <ArrowDownLeft v-else :size="18" />
        </div>
        <div class="min-w-0">
          <h3 class="text-base sm:text-lg font-bold text-text m-0 truncate">
            {{ t("quickPayment.title") }}
          </h3>
          <p class="text-xs text-muted m-0 truncate">
            {{ t("quickPayment.subtitle") }}
          </p>
        </div>
      </div>
    </template>

    <form class="space-y-4 pt-2 pb-6" @submit.prevent="submit(false)">
      <SelectButton
        v-model="direction"
        :options="directionOptions"
        optionLabel="label"
        optionValue="value"
        :allowEmpty="false"
        fluid
      />

      <Message v-if="failure" severity="error" :closable="false">
        {{ failure }}
      </Message>

      <!-- 1-Tap Quick-Pick Overheads (Pay Out) -->
      <div v-if="direction === 'out' && activeOverheads.length" class="space-y-1.5">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("quickPayment.dueOverheads") }}
        </span>
        <div class="flex flex-wrap gap-1.5">
          <Button
            v-for="item in activeOverheads.slice(0, 6)"
            :key="item.id"
            type="button"
            size="small"
            :severity="selectedOverheadId === item.id ? 'primary' : 'secondary'"
            :variant="selectedOverheadId === item.id ? undefined : 'outlined'"
            class="text-xs! py-1! px-2.5!"
            @click="pickOverhead(item)"
          >
            <span>{{ item.name }} · {{ money(item.amount, "NZD") }}</span>
          </Button>
        </div>
      </div>

      <!-- 1-Tap Quick-Pick Unpaid Sales (Receive In) -->
      <div v-if="direction === 'in' && store.unpaidSales.length" class="space-y-1.5">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("quickPayment.pendingSales") }}
        </span>
        <div class="flex flex-wrap gap-1.5">
          <Button
            v-for="sale in store.unpaidSales.slice(0, 6)"
            :key="sale.id"
            type="button"
            size="small"
            :severity="selectedSaleId === sale.id ? 'primary' : 'secondary'"
            :variant="selectedSaleId === sale.id ? undefined : 'outlined'"
            class="text-xs! py-1! px-2.5!"
            @click="pickPendingSale(sale)"
          >
            <span>{{ sale.customerName || sale.category }} · {{ money(sale.amount, "NZD") }}</span>
          </Button>
        </div>
      </div>

      <!-- Fast Amount Input -->
      <div class="flex flex-col gap-1.5">
        <label for="qp-amount" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("expenses.amount") }} (NZD)
        </label>
        <InputText
          id="qp-amount"
          v-model="amountText"
          inputmode="decimal"
          placeholder="0.00"
          required
          autofocus
          class="text-xl! font-bold! font-heading! tabular-nums!"
          fluid
        />
      </div>

      <!-- Paid From / Received Into Account + Category -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label for="qp-account" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{
              direction === "out"
                ? t("business.overhead.paidFromAccount")
                : t("quickPayment.receivedIntoAccount")
            }}
          </label>
          <Select
            v-model="accountId"
            inputId="qp-account"
            :options="accountOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="qp-category" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("expenses.category") }}
          </label>
          <Select
            v-model="category"
            inputId="qp-category"
            :options="categoryOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>
      </div>

      <!-- Payee / Payer + Date -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label for="qp-counterparty" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{
              direction === "out"
                ? t("quickPayment.paidToLabel")
                : t("quickPayment.receivedFromLabel")
            }}
          </label>
          <InputText
            id="qp-counterparty"
            v-model="counterparty"
            :placeholder="
              direction === 'out'
                ? t('quickPayment.paidToPlaceholder')
                : t('quickPayment.receivedFromPlaceholder')
            "
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="qp-date" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("expenses.date") }}
          </label>
          <DatePicker
            v-model="selectedDate"
            inputId="qp-date"
            dateFormat="yy-mm-dd"
            showIcon
            iconDisplay="input"
            fluid
          />
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="qp-note" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("expenses.note") }}
        </label>
        <InputText
          id="qp-note"
          v-model="note"
          :placeholder="t('quickPayment.notePlaceholder')"
          fluid
        />
      </div>

      <div class="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          class="min-h-11"
          :disabled="busy"
          @click="submit(true)"
        >
          {{ t("quickPayment.saveAndAddAnother") }}
        </Button>
        <Button
          type="submit"
          severity="primary"
          class="min-h-11 inline-flex items-center gap-1.5"
          :disabled="busy"
        >
          <Check :size="16" />
          <span>
            {{
              selectedSaleId && direction === "in"
                ? t("quickPayment.markSalePaid")
                : t("quickPayment.saveButton")
            }}
          </span>
        </Button>
      </div>
    </form>
  </Drawer>
</template>

<script setup lang="ts">
/**
 * Fast-entry slide-over drawer for recording ad-hoc or preset money-out
 * overhead payments and money-in customer/sale receipts.
 *
 * Connected to:
 * - Rendered globally in `App.vue`, controlled by `store.quickPaymentOpen`.
 * - Dispatches `saveSale`, `markSalePaid`, `logFrequentPaymentAsExpense`, or `saveExpense`
 *   on `useExpenses` (`src/stores/expenses.ts`).
 */
import { computed, shallowRef, watch } from "vue";
import { ArrowDownLeft, ArrowUpRight, Check } from "lucide-vue-next";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import Drawer from "primevue/drawer";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import { useExpenses, friendlyError } from "@/stores/expenses";
import {
  formatIsoDate,
  money,
  parseIsoDate,
  parseMoney,
  today,
} from "@/lib/finance";
import {
  defaultAccountIdForMode,
  resolveAccountOptionsForMode,
} from "@/lib/business-presets";
import { useI18n } from "@/lib/i18n";
import {
  businessSaleCategories,
  type AccountId,
  type FrequentPayment,
  type PaymentMethod,
  type SaleEntry,
} from "@/lib/types";

const store = useExpenses();
const { t, categoryLabel } = useI18n();

const visible = computed<boolean>({
  get: () => store.quickPaymentOpen,
  set: (val) => {
    store.quickPaymentOpen = val;
  },
});

const direction = shallowRef<"out" | "in">("out");
const amountText = shallowRef("");
const accountId = shallowRef<AccountId>(
  defaultAccountIdForMode(true, store.activeAccountsList),
);
const category = shallowRef<string>("Rent & Lease");
const counterparty = shallowRef("");
const note = shallowRef("");
const dateIso = shallowRef(today());
const selectedOverheadId = shallowRef("");
const selectedSaleId = shallowRef("");
const failure = shallowRef("");
const busy = shallowRef(false);

const directionOptions = computed(() => [
  { value: "out" as const, label: t("quickPayment.directionOut") },
  { value: "in" as const, label: t("quickPayment.directionIn") },
]);

const activeOverheads = computed(() =>
  store.frequentPayments.filter((p) => p.active),
);

const accountOptions = computed(() =>
  resolveAccountOptionsForMode(store.isBusinessMode, store.activeAccountsList, t),
);

const categoryOptions = computed(() => {
  if (direction.value === "in") {
    return businessSaleCategories.map((cat) => ({ value: cat, label: cat }));
  }
  return store.allCategories.map((cat) => ({
    value: cat,
    label: categoryLabel(cat),
  }));
});

const selectedDate = computed<Date | null>({
  get: () => parseIsoDate(dateIso.value),
  set: (val) => {
    dateIso.value = formatIsoDate(val) || today();
  },
});

function resetForm(nextDirection?: "out" | "in") {
  if (nextDirection) {
    direction.value = nextDirection;
  }
  amountText.value = "";
  counterparty.value = "";
  note.value = "";
  dateIso.value = today();
  selectedOverheadId.value = "";
  selectedSaleId.value = "";
  failure.value = "";
  accountId.value = defaultAccountIdForMode(
    store.isBusinessMode,
    store.activeAccountsList,
  );
  category.value =
    direction.value === "in"
      ? businessSaleCategories[0]
      : store.allCategories[0] ?? "Other";
}

watch(
  () => store.quickPaymentOpen,
  (isOpen) => {
    if (isOpen) {
      resetForm(store.quickPaymentDirection);
    }
  },
);

watch(direction, () => {
  selectedOverheadId.value = "";
  selectedSaleId.value = "";
  failure.value = "";
  category.value =
    direction.value === "in"
      ? businessSaleCategories[0]
      : store.allCategories[0] ?? "Other";
});

function pickOverhead(item: FrequentPayment) {
  selectedOverheadId.value = item.id;
  amountText.value = (item.amount / 100).toFixed(2);
  category.value = item.category;
  counterparty.value = item.name;
  note.value = item.note ?? "";
  const validAcc = store.activeAccountsList.some((a) => a.id === item.accountId);
  if (validAcc) {
    accountId.value = item.accountId;
  }
  failure.value = "";
}

function pickPendingSale(sale: SaleEntry) {
  selectedSaleId.value = sale.id;
  amountText.value = (sale.amount / 100).toFixed(2);
  category.value = sale.category;
  counterparty.value = sale.customerName ?? "";
  note.value = sale.note ?? "";
  const validAcc = store.activeAccountsList.some((a) => a.id === sale.accountId);
  if (validAcc) {
    accountId.value = sale.accountId;
  }
  failure.value = "";
}

function inferPaymentMethod(accId: AccountId): PaymentMethod {
  const acc = store.activeAccountsList.find((a) => a.id === accId);
  if (acc?.kind === "cash") return "cash";
  if (acc?.kind === "digital") return "eftpos";
  if (acc?.kind === "bank") return "transfer";
  return "other";
}

async function submit(keepOpen: boolean) {
  if (busy.value) return;
  failure.value = "";
  busy.value = true;
  try {
    const cents = parseMoney(amountText.value);

    if (direction.value === "in") {
      if (selectedSaleId.value) {
        await store.markSalePaid(
          selectedSaleId.value,
          inferPaymentMethod(accountId.value),
          accountId.value,
        );
      } else {
        await store.saveSale({
          amount: cents,
          currency: "NZD",
          paymentMethod: inferPaymentMethod(accountId.value),
          accountId: accountId.value,
          status: "paid",
          customerName: counterparty.value.trim() || undefined,
          category: category.value || businessSaleCategories[0],
          date: dateIso.value || today(),
          note: note.value.trim() || t("quickPayment.defaultInNote"),
        });
      }
    } else {
      const matchedOverhead = selectedOverheadId.value
        ? store.frequentPayments.find((p) => p.id === selectedOverheadId.value)
        : undefined;

      if (
        matchedOverhead &&
        matchedOverhead.amount === cents &&
        matchedOverhead.accountId === accountId.value &&
        counterparty.value.trim() === matchedOverhead.name
      ) {
        await store.logFrequentPaymentAsExpense(
          matchedOverhead.id,
          dateIso.value || today(),
        );
      } else {
        await store.saveExpense({
          amount: cents,
          currency: "NZD",
          category: category.value || "Other",
          merchant: counterparty.value.trim() || t("quickPayment.defaultMerchant"),
          note: note.value.trim(),
          date: dateIso.value || today(),
          accountId: accountId.value,
          expenseType: "operating",
          status: "paid",
        });
      }
    }

    if (keepOpen) {
      resetForm(direction.value);
    } else {
      visible.value = false;
    }
  } catch (reason) {
    failure.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}
</script>
