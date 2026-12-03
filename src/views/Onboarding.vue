<template>
  <OnboardingFlow :background-style="resolvedBackgroundStyle" />
</template>

<script setup lang="ts">
/**
 * Onboarding route view: hosts the Personal/Business workspace setup wizard.
 *
 * Connected to:
 * - Renders `src/components/onboarding/OnboardingFlow.vue`.
 * - Injects `appBackgroundStyle` provided by `src/App.vue`.
 */
import { computed, inject, type ComputedRef } from "vue";
import OnboardingFlow from "@/components/onboarding/OnboardingFlow.vue";

const injectedBackground = inject<ComputedRef<Record<string, string>> | null>(
  "appBackgroundStyle",
  null,
);

const resolvedBackgroundStyle = computed<Record<string, string>>(
  () => injectedBackground?.value ?? { backgroundColor: "#141a18" },
);
</script>
