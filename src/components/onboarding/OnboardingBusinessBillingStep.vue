<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex items-start gap-3">
        <div class="w-10 h-10 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
          <CreditCard :size="20" />
        </div>
        <div class="space-y-1">
          <h2 class="text-lg sm:text-xl font-bold text-text m-0">
            {{ t("billing.onboardingTitle") }}
          </h2>
          <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
            {{ t("billing.onboardingSubtitle") }}
          </p>
        </div>
      </div>

      <!-- Monthly / Annual Switcher -->
      <SelectButton
        v-model="setup.businessForm.billingInterval"
        :options="intervalOptions"
        optionLabel="label"
        optionValue="value"
        :allowEmpty="false"
        size="small"
      />
    </div>

    <!-- Matched Size Indicator -->
    <div class="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="text-muted">
        {{ t("business.sizes.matchedBanner", { size: t(`business.sizes.${setup.businessForm.businessSize}.label`), plan: selectedPlan.name }) }}
      </span>
      <span class="font-semibold text-accent">
        {{ t("billing.annualSaveHint") }}
      </span>
    </div>

    <!-- Plan Cards Grid (4 Business Size Tiers) -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
      <Button
        v-for="plan in plans"
        :key="plan.id"
        type="button"
        variant="text"
        severity="secondary"
        class="flex! flex-col! items-start! justify-between! gap-3! p-4! rounded-2xl! border! text-left! w-full! h-full!"
        :class="
          setup.businessForm.billingPlanId === plan.id
            ? 'border-accent! bg-[var(--success-bg)]/45! ring-1! ring-accent/40!'
            : 'border-[var(--border)]! bg-[var(--surface-card)]!'
        "
        :data-testid="`billing-plan-${plan.id}`"
        @click="setup.selectBillingPlan(plan.id)"
      >
        <div class="flex items-center justify-between gap-2 w-full">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-base font-bold text-text truncate">{{ plan.name }}</span>
            <span
              v-if="plan.businessSize === setup.businessForm.businessSize"
              class="text-[10px] font-semibold uppercase tracking-widest text-accent shrink-0"
            >
              {{ t("business.sizes.matchedBadge") }}
            </span>
            <span
              v-else-if="plan.recommended"
              class="text-[10px] font-semibold uppercase tracking-widest text-muted shrink-0"
            >
              {{ t("billing.recommended") }}
            </span>
          </div>
          <CheckCircle2
            v-if="setup.businessForm.billingPlanId === plan.id"
            :size="18"
            class="text-accent shrink-0"
          />
        </div>

        <p class="text-xs text-muted m-0 font-normal whitespace-normal">
          {{ plan.tagline }}
        </p>

        <div class="flex items-baseline gap-1.5 pt-1">
          <strong class="text-2xl font-bold font-heading tabular-nums text-text">
            {{ money(effectivePrice(plan), "NZD") }}
          </strong>
          <span class="text-xs text-muted font-normal">
            / {{ setup.businessForm.billingInterval === "year" ? t("billing.perYear") : t("billing.perMonth") }} · {{ t("billing.inclGst") }}
          </span>
        </div>

        <ul class="space-y-1.5 text-xs text-muted m-0 pl-0 list-none w-full pt-2 border-t border-white/8">
          <li
            v-for="feat in plan.features"
            :key="feat"
            class="flex items-start gap-1.5 font-normal whitespace-normal"
          >
            <Check :size="13" class="text-accent shrink-0 mt-0.5" />
            <span>{{ feat }}</span>
          </li>
        </ul>
      </Button>
    </div>

    <!-- Mandatory 30-Day Free Trial Disclaimer & Acknowledgment -->
    <div
      class="rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-bg)] p-4 sm:p-5 space-y-3.5"
      data-testid="trial-disclaimer-box"
    >
      <div class="flex items-start gap-3">
        <div class="w-9 h-9 rounded-xl bg-black/25 border border-[var(--warning-border)] text-[var(--warning-colour)] flex items-center justify-center shrink-0">
          <ShieldAlert :size="18" />
        </div>
        <div class="space-y-1 min-w-0">
          <h3 class="text-sm sm:text-base font-bold text-text m-0">
            {{
              requiresUpfrontPayment
                ? t("billing.paymentRequiredBeforeActivation")
                : t("billing.trialDisclaimerTitle", { days: selectedPlan.trialDays })
            }}
          </h3>
          <p class="text-xs text-text/90 m-0 leading-relaxed">
            {{
              t("billing.trialDisclaimerBody", {
                days: selectedPlan.trialDays,
                endDate: estimatedTrialEndDate,
                price: money(effectivePrice(selectedPlan), "NZD"),
                cycle: setup.businessForm.billingInterval === "year" ? t("billing.perYear") : t("billing.perMonth"),
                graceDays: workspace.platformConfig.defaultGraceDays,
              })
            }}
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-white/10 text-xs">
        <div class="rounded-xl bg-black/20 px-3 py-2">
          <span class="block text-[10px] uppercase tracking-wider text-muted">{{ t("billing.trialStartsLabel") }}</span>
          <strong class="text-text tabular-nums">{{ todayLabel }}</strong>
        </div>
        <div class="rounded-xl bg-black/20 px-3 py-2">
          <span class="block text-[10px] uppercase tracking-wider text-muted">{{ t("billing.trialEndsLabel") }}</span>
          <strong class="text-[var(--warning-colour)] tabular-nums">{{ estimatedTrialEndDate }}</strong>
        </div>
        <div class="rounded-xl bg-black/20 px-3 py-2">
          <span class="block text-[10px] uppercase tracking-wider text-muted">{{ t("billing.afterTrialLabel") }}</span>
          <strong class="text-accent tabular-nums">
            {{ money(effectivePrice(selectedPlan), "NZD") }} / {{ setup.businessForm.billingInterval === "year" ? t("billing.perYear") : t("billing.perMonth") }}
          </strong>
        </div>
      </div>

      <div class="flex items-start gap-2.5 pt-2 border-t border-white/10">
        <Checkbox
          v-model="setup.businessForm.trialTermsAccepted"
          inputId="ob-trial-disclaimer-accept"
          binary
          data-testid="trial-disclaimer-checkbox"
        />
        <label
          for="ob-trial-disclaimer-accept"
          class="text-xs font-medium text-text leading-relaxed cursor-pointer"
        >
          {{
            t("billing.trialDisclaimerCheckbox", {
              days: selectedPlan.trialDays,
              endDate: estimatedTrialEndDate,
              price: money(effectivePrice(selectedPlan), "NZD"),
              cycle: setup.businessForm.billingInterval === "year" ? t("billing.perYear") : t("billing.perMonth"),
            })
          }}
        </label>
      </div>
    </div>

    <!-- Billing Contact & Payment Methods Note -->
    <Card class="card-inner">
      <template #content>
        <div class="space-y-3.5">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div class="flex flex-col gap-1.5">
              <label for="ob-billing-email" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {{ t("billing.invoiceEmailLabel") }}
              </label>
              <InputText
                id="ob-billing-email"
                v-model="setup.businessForm.billingEmail"
                type="email"
                placeholder="accounts@yourbusiness.co.nz"
                fluid
              />
            </div>

            <div class="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-3 space-y-1 text-xs">
              <span class="block font-semibold text-text">{{ t("billing.paymentTermsHeading") }}</span>
              <p class="m-0 text-muted leading-relaxed">
                {{ t("billing.stripeAndBankTerms") }}
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8 text-xs text-muted">
            <span>{{ t("billing.questionsHint") }}</span>
            <a
              v-if="whatsappUrl"
              :href="whatsappUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 font-semibold text-accent no-underline hover:underline"
            >
              <MessageCircle :size="14" />
              <span>{{ t("support.chatOnWhatsapp") }}</span>
            </a>
          </div>
        </div>
      </template>
    </Card>
  </div>
</template>

<script setup lang="ts">
/**
 * Business onboarding step 4: selects billing plan/interval, displays the mandatory 30-day free trial disclaimer, and captures billing contact email.
 * Rendered by `OnboardingFlow.vue` when `setup.currentStepId === "business_billing"`.
 * Connects to `useOnboardingSetup.ts` (`businessForm`, `selectBillingPlan`), `useWorkspace`, `useAuth`, and `src/lib/saas-types.ts`.
 */
import { computed } from "vue";
import { Check, CheckCircle2, CreditCard, MessageCircle, ShieldAlert } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Checkbox from "primevue/checkbox";
import InputText from "primevue/inputtext";
import SelectButton from "primevue/selectbutton";
import { useWorkspace } from "@/stores/workspace";
import { useAuth } from "@/stores/auth";
import {
  buildWhatsappSupportUrl,
  DEFAULT_PRICING_PLANS,
  getPlanEffectivePriceCents,
  type BillingPlan,
} from "@/lib/saas-types";
import { formatIsoDate, money, today } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import type { OnboardingSetupContext } from "@/composables/useOnboardingSetup";

const props = defineProps<{
  setup: OnboardingSetupContext;
}>();

const workspace = useWorkspace();
const auth = useAuth();
const { t } = useI18n();

const intervalOptions = computed(() => [
  { value: "month" as const, label: t("billing.monthlyOption") },
  { value: "year" as const, label: t("billing.annualOption") },
]);

const plans = computed(() =>
  workspace.enabledPricingPlans.length
    ? workspace.enabledPricingPlans
    : [...DEFAULT_PRICING_PLANS],
);

const requiresUpfrontPayment = computed(
  () =>
    !workspace.isPlatformOwner &&
    workspace.businessModePolicy === "require_payment",
);

const selectedPlan = computed(
  () =>
    plans.value.find((p) => p.id === props.setup.businessForm.billingPlanId) ??
    plans.value[0],
);

function effectivePrice(plan: BillingPlan): number {
  return getPlanEffectivePriceCents(plan, props.setup.businessForm.billingInterval);
}

const todayLabel = computed(() => today());

// Preview the estimated end date of the trial; the authoritative `trialEndsAt` timestamp is set server-side on provisioning.
const estimatedTrialEndDate = computed(() => {
  const days = Math.max(0, selectedPlan.value.trialDays || 30);
  const end = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return formatIsoDate(end);
});

const whatsappUrl = computed(() =>
  buildWhatsappSupportUrl({
    phoneDigits: workspace.platformConfig.supportWhatsappNumber,
    workspaceName: props.setup.businessForm.name || "New Business",
    userEmail: props.setup.businessForm.billingEmail || auth.user.email,
    topic: "Business Onboarding & Pricing",
  }),
);
</script>
