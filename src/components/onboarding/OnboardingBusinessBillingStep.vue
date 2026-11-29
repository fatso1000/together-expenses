<template>
  <div class="space-y-5">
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

    <!-- Plan Cards -->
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
        @click="setup.businessForm.billingPlanId = plan.id"
      >
        <div class="flex items-center justify-between gap-2 w-full">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-base font-bold text-text truncate">{{ plan.name }}</span>
            <span
              v-if="plan.recommended"
              class="text-[10px] font-semibold uppercase tracking-widest text-accent shrink-0"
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
            {{ money(plan.monthlyPriceCents, "NZD") }}
          </strong>
          <span class="text-xs text-muted font-normal">
            / {{ t("billing.perMonth") }} · {{ t("billing.inclGst") }}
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

    <!-- Trial & Billing Contact Summary -->
    <Card class="card-inner">
      <template #content>
        <div class="space-y-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-semibold text-text">
              {{
                requiresUpfrontPayment
                  ? t("billing.paymentRequiredBeforeActivation")
                  : t("billing.trialIncluded", { days: selectedPlan.trialDays })
              }}
            </span>
            <span
              class="text-[11px] font-semibold uppercase tracking-wider"
              :class="requiresUpfrontPayment ? 'text-[var(--warning-colour)]' : 'text-accent'"
            >
              {{
                requiresUpfrontPayment
                  ? t("billing.status.pending_payment")
                  : t("billing.noCardNeededToday")
              }}
            </span>
          </div>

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
                {{ t("billing.paymentTermsBody", { graceDays: workspace.platformConfig.defaultGraceDays }) }}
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
import { computed } from "vue";
import { Check, CheckCircle2, CreditCard, MessageCircle } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import InputText from "primevue/inputtext";
import { useWorkspace } from "@/stores/workspace";
import { useAuth } from "@/stores/auth";
import { buildWhatsappSupportUrl, DEFAULT_PRICING_PLANS } from "@/lib/saas-types";
import { money } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import type { OnboardingSetupContext } from "@/composables/useOnboardingSetup";

const props = defineProps<{
  setup: OnboardingSetupContext;
}>();

const workspace = useWorkspace();
const auth = useAuth();
const { t } = useI18n();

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

const whatsappUrl = computed(() =>
  buildWhatsappSupportUrl({
    phoneDigits: workspace.platformConfig.supportWhatsappNumber,
    workspaceName: props.setup.businessForm.name || "New Business",
    userEmail: props.setup.businessForm.billingEmail || auth.user.email,
    topic: "Business Onboarding & Pricing",
  }),
);
</script>
