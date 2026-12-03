<template>
  <div class="space-y-5">
    <div class="flex items-start gap-3">
      <div class="w-10 h-10 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
        <Landmark :size="20" />
      </div>
      <div class="space-y-1">
        <h2 class="text-lg sm:text-xl font-bold text-text m-0">
          {{ t("onboarding.businessAccountsTitle") }}
        </h2>
        <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
          {{ t("onboarding.businessAccountsSubtitle") }}
        </p>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
      <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-3">
        <div class="flex items-center gap-2">
          <Banknote :size="18" class="text-accent shrink-0" />
          <h3 class="text-sm font-bold text-text m-0">
            {{ t("business.accounts.cashTill") }}
          </h3>
        </div>
        <p class="text-xs text-muted m-0">
          {{ t("business.accounts.cashTillHint") }}
        </p>
        <div class="flex flex-col gap-1">
          <label for="ob-cash-float" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.accounts.openingFloat") }} (NZD)
          </label>
          <InputText
            id="ob-cash-float"
            v-model="setup.businessForm.cashTillFloat"
            inputmode="decimal"
            placeholder="300.00"
            fluid
          />
        </div>
      </article>

      <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-3">
        <div class="flex items-center gap-2">
          <Landmark :size="18" class="text-accent shrink-0" />
          <h3 class="text-sm font-bold text-text m-0">
            {{ t("business.accounts.businessBank") }}
          </h3>
        </div>
        <p class="text-xs text-muted m-0">
          {{ t("business.accounts.businessBankHint") }}
        </p>
        <div class="flex flex-col gap-1">
          <label for="ob-bank-initial" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.accounts.openingBalance") }} (NZD)
          </label>
          <InputText
            id="ob-bank-initial"
            v-model="setup.businessForm.bankInitial"
            inputmode="decimal"
            placeholder="0.00"
            fluid
          />
        </div>
      </article>

      <article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-3">
        <div class="flex items-center gap-2">
          <CreditCard :size="18" class="text-accent shrink-0" />
          <h3 class="text-sm font-bold text-text m-0">
            {{ t("business.accounts.eftposOnline") }}
          </h3>
        </div>
        <p class="text-xs text-muted m-0">
          {{ t("business.accounts.eftposOnlineHint") }}
        </p>
        <div class="flex flex-col gap-1">
          <label for="ob-eftpos-initial" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.accounts.openingBalance") }} (NZD)
          </label>
          <InputText
            id="ob-eftpos-initial"
            v-model="setup.businessForm.eftposInitial"
            inputmode="decimal"
            placeholder="0.00"
            fluid
          />
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Business onboarding step 2: captures opening balances for Cash Till float, Business Bank, and EFTPOS/Online accounts.
 * Rendered by `OnboardingFlow.vue` when `setup.currentStepId === "business_accounts"`.
 * Connects to `useOnboardingSetup.ts` (`businessForm`).
 */
import { Banknote, CreditCard, Landmark } from "lucide-vue-next";
import InputText from "primevue/inputtext";
import { useI18n } from "@/lib/i18n";
import type { OnboardingSetupContext } from "@/composables/useOnboardingSetup";

defineProps<{
  setup: OnboardingSetupContext;
}>();

const { t } = useI18n();
</script>
