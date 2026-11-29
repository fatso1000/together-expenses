<template>
  <div class="space-y-5">
    <div class="flex items-start gap-3">
      <div class="w-10 h-10 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
        <Building2 :size="20" />
      </div>
      <div class="space-y-1">
        <h2 class="text-lg sm:text-xl font-bold text-text m-0">
          {{ t("onboarding.businessProfileTitle") }}
        </h2>
        <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
          {{ t("onboarding.businessProfileSubtitle") }}
        </p>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="flex flex-col gap-1.5">
        <label for="ob-biz-name" class="text-xs font-semibold uppercase tracking-wider text-muted">
          {{ t("business.setup.businessName") }}
        </label>
        <InputText
          id="ob-biz-name"
          v-model="setup.businessForm.name"
          :placeholder="t('business.setup.businessNamePlaceholder')"
          maxlength="100"
          fluid
        />
      </div>

      <!-- Region & Currency Template Selector (NZ / NZD active, extensible) -->
      <div class="flex flex-col gap-1.5">
        <label for="ob-biz-region" class="text-xs font-semibold uppercase tracking-wider text-muted">
          {{ t("region.label") }}
        </label>
        <Select
          id="ob-biz-region"
          v-model="setup.regionCode.value"
          :options="regionOptions"
          optionLabel="label"
          optionValue="value"
          optionDisabled="disabled"
          fluid
        />
        <small class="text-[11px] text-muted">
          {{ t("region.nzOnlyHint") }}
        </small>
      </div>
    </div>

    <!-- Business Type Preset Grid -->
    <div class="space-y-2">
      <span class="block text-xs font-semibold uppercase tracking-wider text-muted">
        {{ t("business.setup.businessType") }}
      </span>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        <Button
          v-for="preset in BUSINESS_TYPE_PRESETS"
          :key="preset.id"
          type="button"
          variant="text"
          severity="secondary"
          :aria-pressed="setup.businessForm.businessType === preset.id"
          class="flex! flex-col! items-start! justify-between! gap-1.5! p-3.5! rounded-xl! border! text-left! min-h-[84px]!"
          :class="
            setup.businessForm.businessType === preset.id
              ? 'border-accent! bg-[var(--success-bg)]/40! ring-1! ring-accent/40!'
              : 'border-[var(--border)]! bg-[var(--surface-card)]! hover:border-white/20!'
          "
          @click="setup.businessForm.businessType = preset.id"
        >
          <span class="text-sm font-bold text-text">{{ t(preset.labelKey) }}</span>
          <span class="text-xs text-muted font-normal leading-snug">
            {{ t(preset.descKey) }}
          </span>
        </Button>
      </div>
    </div>

    <!-- NZ GST Configuration -->
    <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-3.5">
      <div class="flex items-center justify-between gap-3">
        <div class="space-y-0.5">
          <span class="block text-sm font-bold text-text">
            {{ t("business.setup.gstRegistered") }}
          </span>
          <span class="block text-xs text-muted">
            {{ t("business.setup.gstRegisteredHint") }}
          </span>
        </div>
        <ToggleSwitch v-model="setup.businessForm.gstRegistered" />
      </div>

      <div
        v-if="setup.businessForm.gstRegistered"
        class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/8"
      >
        <div class="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
          <div class="space-y-0.5">
            <span class="block text-xs font-semibold text-text">
              {{ t("business.setup.gstInclusive") }}
            </span>
            <span class="block text-[11px] text-muted">15% NZ GST</span>
          </div>
          <ToggleSwitch v-model="setup.businessForm.gstInclusive" />
        </div>

        <div class="flex flex-col gap-1">
          <label for="ob-gst-cycle" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.setup.gstFilingCycle") }}
          </label>
          <Select
            id="ob-gst-cycle"
            v-model="setup.businessForm.gstFilingMonths"
            :options="gstCycleOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Building2 } from "lucide-vue-next";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import ToggleSwitch from "primevue/toggleswitch";
import { BUSINESS_TYPE_PRESETS } from "@/lib/modes";
import { getAllRegionTemplates } from "@/lib/regions";
import { useI18n } from "@/lib/i18n";
import type { OnboardingSetupContext } from "@/composables/useOnboardingSetup";

defineProps<{
  setup: OnboardingSetupContext;
}>();

const { t } = useI18n();

const regionOptions = computed(() =>
  getAllRegionTemplates().map((preset) => ({
    value: preset.code,
    label: preset.enabled
      ? `${preset.name} (${preset.currency})`
      : `${preset.name} (${preset.currency}) · ${t("region.comingSoon")}`,
    disabled: !preset.enabled,
  })),
);

const gstCycleOptions = computed(() => [
  { value: 2 as const, label: t("business.setup.gstTwoMonthly") },
  { value: 6 as const, label: t("business.setup.gstSixMonthly") },
]);
</script>
