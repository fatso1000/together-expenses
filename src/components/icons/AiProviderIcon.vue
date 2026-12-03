<template>
  <!-- Ollama: minimalist llama silhouette badge -->
  <svg
    v-if="provider === 'ollama'"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    class="shrink-0"
  >
    <path
      d="M7.5 4.2C6.8 4.2 6.2 5 6.4 6.1L7 8.5C5.6 9.7 5 11.4 5 13.3C5 17 7.9 19.8 12 19.8C16.1 19.8 19 17 19 13.3C19 11.4 18.4 9.7 17 8.5L17.6 6.1C17.8 5 17.2 4.2 16.5 4.2C15.7 4.2 15 5.1 14.5 6.5C13.7 6.2 12.9 6.1 12 6.1C11.1 6.1 10.3 6.2 9.5 6.5C9 5.1 8.3 4.2 7.5 4.2Z"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linejoin="round"
    />
    <circle cx="9.6" cy="12.4" r="1.15" fill="currentColor" />
    <circle cx="14.4" cy="12.4" r="1.15" fill="currentColor" />
    <path
      d="M10.4 15.4C10.9 16 11.4 16.2 12 16.2C12.6 16.2 13.1 16 13.6 15.4"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
    />
  </svg>

  <!-- Google Gemini: four-point luminous star -->
  <svg
    v-else-if="provider === 'gemini'"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    class="shrink-0"
  >
    <defs>
      <linearGradient :id="geminiGradId" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#60a5fa" />
        <stop offset="50%" stop-color="#818cf8" />
        <stop offset="100%" stop-color="#c084fc" />
      </linearGradient>
    </defs>
    <path
      d="M12 2C12.6 7.4 16.6 11.4 22 12C16.6 12.6 12.6 16.6 12 22C11.4 16.6 7.4 12.6 2 12C7.4 11.4 11.4 7.4 12 2Z"
      :fill="colored ? `url(#${geminiGradId})` : 'currentColor'"
    />
  </svg>

  <!-- Anthropic Claude: starburst rays emblem -->
  <svg
    v-else-if="provider === 'claude'"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    class="shrink-0"
  >
    <g
      :stroke="colored ? '#e08b67' : 'currentColor'"
      stroke-width="2"
      stroke-linecap="round"
    >
      <line x1="12" y1="3" x2="12" y2="8.5" />
      <line x1="12" y1="15.5" x2="12" y2="21" />
      <line x1="3" y1="12" x2="8.5" y2="12" />
      <line x1="15.5" y1="12" x2="21" y2="12" />
      <line x1="5.6" y1="5.6" x2="9.4" y2="9.4" />
      <line x1="14.6" y1="14.6" x2="18.4" y2="18.4" />
      <line x1="18.4" y1="5.6" x2="14.6" y2="9.4" />
      <line x1="9.4" y1="14.6" x2="5.6" y2="18.4" />
    </g>
    <circle cx="12" cy="12" r="2.2" :fill="colored ? '#f0a786' : 'currentColor'" />
  </svg>

  <!-- OpenAI: hexagonal interwoven knot -->
  <svg
    v-else
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    class="shrink-0"
  >
    <g
      :stroke="colored ? '#34d399' : 'currentColor'"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M12 3.2A4.2 4.2 0 0 1 16.1 6.4L12 8.8L7.9 6.4A4.2 4.2 0 0 1 12 3.2Z" />
      <path d="M19.6 7.6A4.2 4.2 0 0 1 18.8 12.8L14.7 10.4L14.7 5.7A4.2 4.2 0 0 1 19.6 7.6Z" />
      <path d="M19.6 16.4A4.2 4.2 0 0 1 14.7 18.3L14.7 13.6L18.8 11.2A4.2 4.2 0 0 1 19.6 16.4Z" />
      <path d="M12 20.8A4.2 4.2 0 0 1 7.9 17.6L12 15.2L16.1 17.6A4.2 4.2 0 0 1 12 20.8Z" />
      <path d="M4.4 16.4A4.2 4.2 0 0 1 5.2 11.2L9.3 13.6L9.3 18.3A4.2 4.2 0 0 1 4.4 16.4Z" />
      <path d="M4.4 7.6A4.2 4.2 0 0 1 9.3 5.7L9.3 10.4L5.2 12.8A4.2 4.2 0 0 1 4.4 7.6Z" />
    </g>
  </svg>
</template>

<script setup lang="ts">
/**
 * Inline SVG brand emblem for supported AI providers (Ollama, Gemini, Claude, OpenAI).
 *
 * Connected to:
 * - Rendered by `AiMoneyAdvisor.vue` and `AiSettings.vue`.
 * - Accepts `AiProviderId` from `src/lib/ai-provider.ts`.
 */
import { useId } from "vue";
import type { AiProviderId } from "@/lib/ai-provider";

withDefaults(
  defineProps<{
    provider: AiProviderId;
    size?: number;
    colored?: boolean;
  }>(),
  {
    size: 20,
    colored: true,
  },
);

const geminiGradId = `gemini-grad-${useId()}`;
</script>
