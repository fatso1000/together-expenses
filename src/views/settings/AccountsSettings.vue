<template>
  <BusinessSettingsPanel v-if="store.isBusinessMode" />
  <Card v-else>
    <template #content>
      <div class="space-y-5">
        <div class="space-y-1">
          <div class="flex items-center gap-2.5 text-[var(--text-color)]">
            <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
              <Wallet :size="18" />
            </div>
            <div class="min-w-0">
              <h2 class="text-lg font-bold text-text m-0">{{ t("settings.accountsSetup") }}</h2>
              <p class="text-xs text-muted m-0">
                {{ t("settings.accountsDescription") }}
              </p>
            </div>
          </div>
        </div>

        <!-- Visual Accounts Snapshot Strip -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <Card class="card-inner">
            <template #content>
              <div class="grid gap-1">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("accounts.globalShort") }}
                </span>
                <strong class="text-lg font-bold font-heading tabular-nums text-text">
                  {{ store.displayMoney(store.globalBalance) }}
                </strong>
                <small class="text-[11px] text-muted">{{ t("accounts.everydayPurchases") }}</small>
              </div>
            </template>
          </Card>
          <Card class="card-inner">
            <template #content>
              <div class="grid gap-1">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("accounts.nzShort") }}
                </span>
                <strong class="text-lg font-bold font-heading tabular-nums text-accent">
                  {{ store.displayMoney(store.nzBalance) }}
                </strong>
                <small class="text-[11px] text-muted">{{ t("accounts.salarySavings") }}</small>
              </div>
            </template>
          </Card>
          <Card class="card-inner">
            <template #content>
              <div class="grid gap-1">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("weeklyLimit.salaryLabel") }}
                </span>
                <strong class="text-lg font-bold font-heading tabular-nums text-text">
                  {{ store.displayMoney(store.salary.weeklyAverageNZD) }}
                </strong>
                <small class="text-[11px] text-muted">{{ t(`days.${store.payDayOfWeek}`) }}</small>
              </div>
            </template>
          </Card>
        </div>

        <form class="space-y-4" @submit.prevent="saveAccountsSetup">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label class="flex flex-col gap-1.5 text-xs font-medium text-muted">
              <span>{{ t("settings.globalUsd") }}</span>
              <InputText
                v-model="usdInitial"
                inputmode="decimal"
                placeholder="e.g. 5000.00"
                fluid
                @input="convertUsdToNzd"
              />
            </label>
            <label class="flex flex-col gap-1.5 text-xs font-medium text-muted">
              <span>{{ t("settings.globalNzd") }}</span>
              <InputText
                v-model="nzdInitial"
                inputmode="decimal"
                placeholder="e.g. 8200.00"
                fluid
              />
            </label>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-black/20 border border-[var(--border)] rounded-xl text-xs text-muted">
            <span>
              Reference rate: 1 NZD = {{ store.rates.rate ?? "..." }} USD ({{ store.rates.status }})
            </span>
            <Button
              type="button"
              variant="text"
              size="small"
              class="inline-flex items-center gap-1.5 text-xs py-1 px-2"
              @click="refreshRateAndConvert"
            >
              <RefreshCw :size="13" />
              <span>{{ t("settings.updateConversion") }}</span>
            </Button>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label class="flex flex-col gap-1.5 text-xs font-medium text-muted">
              <span>{{ t("settings.nzAccountNzd") }}</span>
              <InputText
                v-model="nzSavingsInitial"
                inputmode="decimal"
                placeholder="e.g. 2000.00"
                fluid
              />
            </label>
            <label class="flex flex-col gap-1.5 text-xs font-medium text-muted">
              <span>{{ t("settings.salaryNzd") }}</span>
              <InputText
                v-model="weeklySalaryInput"
                inputmode="decimal"
                placeholder="e.g. 1200.00"
                fluid
              />
            </label>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="flex flex-col gap-1.5 text-xs font-medium text-muted">
              <label for="accounts-pay-day">{{ t("settings.salaryPaymentDay") }}</label>
              <Select
                v-model="payDayOfWeekInput"
                inputId="accounts-pay-day"
                :options="dayOptions"
                optionLabel="label"
                optionValue="value"
                fluid
              />
            </div>
            <div class="flex flex-col gap-1.5 text-xs font-medium text-muted">
              <label for="accounts-pay-date">{{ t("weeklyLimit.pickFromDate") }}</label>
              <DatePicker
                v-model="selectedPayDate"
                inputId="accounts-pay-date"
                dateFormat="yy-mm-dd"
                showIcon
                iconDisplay="input"
                fluid
              />
            </div>
          </div>

          <p class="text-xs text-muted -mt-2 mb-3">
            {{ t("settings.salaryPaymentDayHint") }}
          </p>

          <Message v-if="error" severity="error" :closable="false">
            {{ error }}
          </Message>

          <div class="flex justify-start pt-1">
            <Button
              type="submit"
              severity="primary"
              :disabled="accountsBusy"
              class="inline-flex items-center gap-2"
            >
              <Check v-if="accountsSaved" :size="16" />
              <span>{{ accountsSaved ? t("common.saved") || "Saved" : t("settings.saveAccounts") }}</span>
            </Button>
          </div>
        </form>
      </div>
    </template>
  </Card>
</template>

<script setup lang="ts">
/**
 * Accounts & Salary settings view (`/settings/accounts`): configures Personal starting
 * account balances (Global USD/NZD + NZ Savings) and weekly salary pay-day cycle,
 * or delegates to `BusinessSettingsPanel.vue` when in Business mode.
 *
 * Connected to:
 * - Persists via `store.saveAccountsAndSalary` (`src/stores/expenses.ts`).
 * - Reads live FX rate from `store.rates` (`src/stores/rates.ts`) for USD->NZD conversion.
 */
import { shallowRef, ref, computed, watch } from "vue";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { parseOptionalMoney, parseIsoDate, formatIsoDate } from "@/lib/finance";
import { Wallet, RefreshCw, Check } from "lucide-vue-next";
import BusinessSettingsPanel from "@/components/business/BusinessSettingsPanel.vue";
import { t } from "@/lib/i18n";
import Button from "primevue/button";
import Card from "primevue/card";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import DatePicker from "primevue/datepicker";
import Message from "primevue/message";
import type { DayOfWeek } from "@/lib/types";

// --- Form State & Pay-Day Options ---
const store = useExpenses();
const error = shallowRef("");
const accountsBusy = shallowRef(false);
const accountsSaved = shallowRef(false);

const usdInitial = shallowRef("");
const nzdInitial = shallowRef("");
const nzSavingsInitial = shallowRef("");
const weeklySalaryInput = shallowRef("");
const payDayOfWeekInput = ref<DayOfWeek>(1);
const payDateInput = ref<string>("");

const dayOptions = computed(() => [
  { value: 1 as DayOfWeek, label: t("days.1") },
  { value: 2 as DayOfWeek, label: t("days.2") },
  { value: 3 as DayOfWeek, label: t("days.3") },
  { value: 4 as DayOfWeek, label: t("days.4") },
  { value: 5 as DayOfWeek, label: t("days.5") },
  { value: 6 as DayOfWeek, label: t("days.6") },
  { value: 0 as DayOfWeek, label: t("days.0") },
]);

const selectedPayDate = computed<Date | null>({
  get() {
    return parseIsoDate(payDateInput.value);
  },
  set(val: Date | null) {
    payDateInput.value = formatIsoDate(val);
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
      payDayOfWeekInput.value = val.getDay() as DayOfWeek;
    }
  },
});

// --- Store Sync & Currency Conversion ---
watch(
  [() => store.accounts, () => store.salary],
  ([newAccounts, newSalary]) => {
    if (accountsBusy.value) return;
    usdInitial.value = newAccounts.globalInitialUSD
      ? (newAccounts.globalInitialUSD / 100).toFixed(2)
      : "";
    nzdInitial.value = newAccounts.globalInitialNZD
      ? (newAccounts.globalInitialNZD / 100).toFixed(2)
      : "";
    nzSavingsInitial.value = newAccounts.nzInitialNZD
      ? (newAccounts.nzInitialNZD / 100).toFixed(2)
      : "";
    weeklySalaryInput.value = newSalary.weeklyAverageNZD
      ? (newSalary.weeklyAverageNZD / 100).toFixed(2)
      : "";
    payDayOfWeekInput.value = (newSalary.payDayOfWeek ?? 1) as DayOfWeek;
    payDateInput.value = newSalary.payDate ?? "";
  },
  { immediate: true, deep: true },
);

function convertUsdToNzd() {
  if (!usdInitial.value.trim() || !store.rates.rate) return;
  try {
    const usdCents = parseOptionalMoney(usdInitial.value);
    if (!usdCents) return;
    const nzdCents = Math.round(usdCents / store.rates.rate);
    nzdInitial.value = (nzdCents / 100).toFixed(2);
  } catch {
    // waiting for complete input
  }
}

async function refreshRateAndConvert() {
  await store.rates.refresh();
  convertUsdToNzd();
}

// --- Save Accounts & Salary Setup ---
async function saveAccountsSetup() {
  accountsBusy.value = true;
  error.value = "";
  accountsSaved.value = false;
  try {
    // All balances are stored as integer cents (`parseOptionalMoney`).
    const globalNZD = parseOptionalMoney(nzdInitial.value);
    const globalUSD = usdInitial.value.trim()
      ? parseOptionalMoney(usdInitial.value)
      : undefined;
    const nzNZD = parseOptionalMoney(nzSavingsInitial.value);
    const salaryNZD = parseOptionalMoney(weeklySalaryInput.value);

    // `globalManualNZD: true` preserves the user's explicit NZD starting balance instead of auto-recomputing from USD.
    await store.saveAccountsAndSalary(
      {
        globalInitialNZD: globalNZD,
        globalInitialUSD: globalUSD,
        nzInitialNZD: nzNZD,
        globalManualNZD: true,
      },
      salaryNZD,
      payDayOfWeekInput.value,
      payDateInput.value.trim() || undefined,
    );

    accountsSaved.value = true;
    setTimeout(() => {
      accountsSaved.value = false;
    }, 3000);
  } catch (reason) {
    error.value = friendlyError(reason);
  } finally {
    accountsBusy.value = false;
  }
}
</script>
