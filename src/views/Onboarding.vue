<template>
  <OnboardingFlow :background-style="resolvedBackgroundStyle" />
</template>

<script setup lang="ts">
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
