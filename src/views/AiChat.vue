<template>
  <div class="flex flex-col gap-4">
    <!-- Provider Not Configured Callout -->
    <Card
      v-if="!providerInfo.ready"
      class="border-l-4! border-l-accent!"
      role="alert"
    >
      <template #content>
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-start gap-3 min-w-0">
            <ShieldAlert :size="22" class="text-accent shrink-0 mt-0.5" />
            <div class="grid gap-1">
              <h3 class="text-base font-bold text-text m-0">{{ t("aiSettings.setupRequiredTitle") }}</h3>
              <p class="text-xs text-muted m-0 leading-relaxed">
                {{ t("aiSettings.setupRequiredDesc") }}
              </p>
            </div>
          </div>

          <Button asChild v-slot="slotProps" severity="primary" size="small">
            <RouterLink
              to="/settings/ai"
              :class="[slotProps.class, 'inline-flex items-center gap-1.5 text-xs! font-bold! no-underline shrink-0']"
            >
              <SlidersHorizontal :size="14" />
              <span>{{ t("aiSettings.setupNow") }}</span>
            </RouterLink>
          </Button>
        </div>
      </template>
    </Card>

    <template v-else>
      <!-- Compact Active AI Provider & Model Status Strip -->
      <Card class="card-compact" aria-label="AI Service Status">
        <template #content>
          <div class="flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-8 h-8 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
                <AiProviderIcon :provider="providerInfo.provider" :size="18" />
              </div>
              <p class="text-xs text-muted m-0 truncate">
                {{ providerInfo.providerName }} ·
                <strong class="text-text font-semibold">{{ providerInfo.model }}</strong>
              </p>
            </div>

            <div class="flex items-center gap-1.5 ml-auto">
              <Button
                asChild
                v-slot="slotProps"
                severity="secondary"
                variant="outlined"
                size="small"
                rounded
              >
                <RouterLink
                  to="/settings/ai"
                  :class="[slotProps.class, 'inline-flex items-center gap-1.5 text-xs! font-semibold! no-underline']"
                >
                  <SlidersHorizontal :size="13" />
                  <span>{{ t("aiSettings.switchProvider") }}</span>
                </RouterLink>
              </Button>

              <template v-if="providerInfo.isLocal">
                <Button
                  type="button"
                  size="small"
                  rounded
                  :severity="status?.ok ? 'success' : 'danger'"
                  variant="outlined"
                  :title="status?.ok ? 'Connected to local Ollama daemon' : 'Click to see Ollama setup guide'"
                  class="inline-flex items-center gap-1.5 text-xs!"
                  @click="showSetupGuide = !showSetupGuide"
                >
                  <span
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="status?.ok ? 'bg-[var(--success-colour)]' : 'bg-[var(--danger-colour)]'"
                  />
                  <span>{{ status?.ok ? `${status.model} Ready` : "Ollama Offline" }}</span>
                  <ChevronDown v-if="!showSetupGuide" :size="13" />
                  <ChevronUp v-else :size="13" />
                </Button>
                <Button
                  type="button"
                  variant="text"
                  severity="secondary"
                  rounded
                  size="small"
                  title="Refresh Ollama connection"
                  aria-label="Refresh Ollama connection"
                  :disabled="checkingStatus"
                  @click="refreshStatus"
                >
                  <RefreshCw :size="14" :class="{ 'animate-spin': checkingStatus }" />
                </Button>
              </template>
              <Tag
                v-else
                :value="`${providerInfo.shortName} Ready`"
                severity="success"
              />
            </div>
          </div>
        </template>
      </Card>

      <!-- Collapsible Setup Guide for Local Ollama -->
      <Card v-if="showSetupGuide && providerInfo.isLocal" class="card-compact">
        <template #content>
          <div class="grid gap-2 text-xs">
            <strong class="text-text">Running Locally with Ollama:</strong>
            <ol class="m-0 pl-5 grid gap-1 text-muted">
              <li>
                Install Ollama from
                <a href="https://ollama.com" target="_blank" rel="noopener" class="text-accent underline">ollama.com</a>.
              </li>
              <li>
                Pull the model:
                <code class="px-1.5 py-0.5 rounded bg-[var(--input-bg)] text-text font-mono text-[11px]">
                  ollama pull {{ providerInfo.model }}
                </code>
              </li>
              <li>
                Start Ollama allowing browser requests:
                <code class="px-1.5 py-0.5 rounded bg-[var(--input-bg)] text-text font-mono text-[11px]">
                  OLLAMA_ORIGINS="*" ollama serve
                </code>
              </li>
              <li>Tap the refresh button above to connect, or switch to Gemini/Claude/OpenAI in AI Settings.</li>
            </ol>
            <p v-if="status?.error" class="text-xs text-[var(--danger-colour)] m-0">
              {{ status.error }}
            </p>
          </div>
        </template>
      </Card>

      <!-- Main Chat Component (fits above mobile dock so input stays visible) -->
      <AiSpendingChat class="h-[calc(100dvh-315px)]! min-h-[320px]! sm:h-[calc(100dvh-200px)]! sm:min-h-[480px]! max-h-none! mt-0!" />
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * AI Chat route view (`/chat`): displays active provider/model status, local Ollama
 * daemon check & setup instructions, and mounts the conversational advisor.
 *
 * Connected to:
 * - Reads provider metadata & runs health checks via `src/lib/ai-provider.ts`.
 * - Renders `src/components/AiSpendingChat.vue` and `src/components/icons/AiProviderIcon.vue`.
 */
import { ref, shallowRef, onMounted } from "vue";
import { RouterLink } from "vue-router";
import {
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Tag from "primevue/tag";
import AiProviderIcon from "@/components/icons/AiProviderIcon.vue";
import {
  checkAiConnection,
  getActiveProviderDisplay,
  type AiConnectionStatus,
} from "@/lib/ai-provider";
import AiSpendingChat from "@/components/AiSpendingChat.vue";
import { t } from "@/lib/i18n";

const providerInfo = ref(getActiveProviderDisplay());
const status = shallowRef<AiConnectionStatus | null>(null);
const checkingStatus = shallowRef(false);
const showSetupGuide = shallowRef(false);

async function refreshStatus() {
  providerInfo.value = getActiveProviderDisplay();
  // Only probe the local Ollama daemon; cloud providers (Gemini/Claude/OpenAI) validate per request.
  if (!providerInfo.value.isLocal || !providerInfo.value.ready) return;
  checkingStatus.value = true;
  try {
    status.value = await checkAiConnection("ollama");
  } catch {
    status.value = {
      ok: false,
      provider: "ollama",
      model: providerInfo.value.model,
      availableModels: [],
      isModelPresent: false,
    };
  } finally {
    checkingStatus.value = false;
  }
}

onMounted(() => {
  providerInfo.value = getActiveProviderDisplay();
  if (providerInfo.value.isLocal && providerInfo.value.ready) {
    void refreshStatus();
  }
});
</script>
