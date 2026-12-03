<template>
  <div class="space-y-5">
    <div class="flex items-start gap-3">
      <div class="w-10 h-10 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
        <Package :size="20" />
      </div>
      <div class="space-y-1">
        <h2 class="text-lg sm:text-xl font-bold text-text m-0">
          {{ t("onboarding.businessCatalogTitle") }}
        </h2>
        <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
          {{ t("onboarding.businessCatalogSubtitle") }}
        </p>
      </div>
    </div>

    <!-- Starter Catalog Toggle -->
    <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-3">
      <div class="flex items-center justify-between gap-3">
        <div class="space-y-0.5">
          <span class="block text-sm font-bold text-text">
            {{ t("onboarding.includeStarterCatalog") }}
          </span>
          <span class="block text-xs text-muted">
            {{ t("onboarding.includeStarterCatalogHint") }}
          </span>
        </div>
        <ToggleSwitch v-model="setup.businessForm.includeStarterCatalog" />
      </div>

      <div
        v-if="setup.businessForm.includeStarterCatalog && setup.starterBusinessProducts.value.length"
        class="grid gap-2 pt-3 border-t border-white/8"
      >
        <div
          v-for="item in setup.starterBusinessProducts.value"
          :key="item.id"
          class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs"
        >
          <div class="min-w-0">
            <span class="font-semibold text-text">{{ item.title }}</span>
            <span class="text-muted ml-2">
              {{ item.trackStock ? `${t("business.inventory.stock")}: ${item.stockQuantity ?? 0}` : t("business.inventory.serviceItem") }}
            </span>
          </div>
          <div class="flex items-center gap-3 tabular-nums">
            <span class="text-muted">
              {{ t("business.inventory.cost") }}: {{ money(item.defaultCost ?? 0, "NZD") }}
            </span>
            <span class="font-semibold text-accent">
              {{ t("business.inventory.sell") }}: {{ money(item.sellingPrice ?? 0, "NZD") }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Optional One-Tap NZ Demo Data Toggle -->
    <div class="rounded-xl border border-[var(--accent)]/35 bg-[var(--success-bg)]/30 p-4 flex items-center justify-between gap-3">
      <div class="flex items-start gap-2.5 min-w-0">
        <Sparkles :size="18" class="text-accent shrink-0 mt-0.5" />
        <div class="space-y-0.5">
          <span class="block text-sm font-bold text-text">
            {{ t("onboarding.loadBusinessDemo") }}
          </span>
          <span class="block text-xs text-muted leading-relaxed">
            {{ t("onboarding.loadBusinessDemoHint") }}
          </span>
        </div>
      </div>
      <ToggleSwitch v-model="setup.businessForm.loadBusinessDemo" />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Business onboarding step 3: toggles starter catalog seeding by business type and optional one-tap NZ café demo data.
 * Rendered by `OnboardingFlow.vue` when `setup.currentStepId === "business_catalog"`.
 * Connects to `useOnboardingSetup.ts` (`businessForm`, `starterBusinessProducts`) and `src/lib/finance.ts`.
 */
import { Package, Sparkles } from "lucide-vue-next";
import ToggleSwitch from "primevue/toggleswitch";
import { money } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import type { OnboardingSetupContext } from "@/composables/useOnboardingSetup";

defineProps<{
  setup: OnboardingSetupContext;
}>();

const { t } = useI18n();
</script>
