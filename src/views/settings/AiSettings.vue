<template>
  <div class="space-y-5">
    <!-- Included AI Status Notice (when Platform Owner enabled Managed AI for this store) -->
    <Message
      v-if="workspace.isManagedAiActive"
      severity="success"
      :closable="false"
    >
      <div class="flex items-start gap-2.5 text-xs">
        <ShieldCheck :size="16" class="shrink-0 mt-0.5" />
        <div class="space-y-0.5">
          <strong class="block font-semibold">{{ t("aiSettings.managedActiveTitle") }}</strong>
          <span>{{ t("aiSettings.managedActiveDesc") }}</span>
        </div>
      </div>
    </Message>

    <!-- Owner-Supported Managed AI Control (STRICTLY HIDDEN UNLESS PLATFORM OWNER) -->
    <Card
      v-if="workspace.isPlatformOwner && workspace.activeWorkspace"
      class="border-[var(--success-border)]!"
    >
      <template #content>
        <div class="space-y-3.5">
          <div class="flex items-center justify-between gap-3">
            <div>
              <strong class="block text-sm font-bold text-text">
                {{ t("admin.managedAiTitle") }}
              </strong>
              <p class="text-xs text-muted m-0">
                {{ t("admin.managedAiHint") }}
              </p>
            </div>
            <ToggleSwitch
              :modelValue="Boolean(workspace.activeWorkspace.managedAi?.enabled)"
              :disabled="togglingAi"
              @update:modelValue="toggleOwnerManagedAi"
            />
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted pt-2 border-t border-white/8">
            <span>
              {{ workspace.activeWorkspace.managedAi?.provider || "gemini" }} ·
              {{ workspace.activeWorkspace.managedAi?.model || "gemini-2.5-flash" }} ·
              Fee: ${{ ((workspace.activeWorkspace.managedAi?.extraMonthlyFeeCents ?? 0) / 100).toFixed(2) }}/mo
            </span>
            <RouterLink to="/admin" class="text-accent font-semibold no-underline hover:underline">
              {{ t("admin.manageInBackoffice") }}
            </RouterLink>
          </div>
        </div>
      </template>
    </Card>

    <!-- Provider Selection Hub -->
    <Card :aria-label="t('aiSettings.title')">
      <template #content>
        <div class="space-y-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-start gap-3 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
                <AiProviderIcon :provider="draft.activeProvider" :size="22" />
              </div>
              <div class="min-w-0 space-y-0.5">
                <h2 class="text-base sm:text-lg font-bold text-text m-0 leading-snug">
                  {{ t("aiSettings.title") }}
                </h2>
                <p class="text-xs text-muted m-0 leading-relaxed">
                  {{ t("aiSettings.description") }}
                </p>
              </div>
            </div>

            <Tag severity="secondary" class="px-3! py-1.5!">
              <span class="inline-flex items-center gap-2 text-xs font-normal">
                <AiProviderIcon :provider="savedActiveProvider" :size="15" />
                <span class="text-muted">{{ t("aiSettings.activeNow") }}:</span>
                <strong class="text-text font-semibold">{{ savedProviderMeta.shortName }}</strong>
              </span>
            </Tag>
          </div>

          <!-- Visual 4-Provider Card Grid -->
          <div
            class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
            role="radiogroup"
            :aria-label="t('aiSettings.chooseProvider')"
          >
            <Button
              v-for="provider in AI_PROVIDERS"
              :key="provider.id"
              type="button"
              variant="text"
              severity="secondary"
              :aria-pressed="draft.activeProvider === provider.id"
              class="flex! flex-col! items-start! justify-between! gap-3! p-4! rounded-2xl! border! text-left! transition-all! duration-150! min-h-[132px]! w-full!"
              :class="
                draft.activeProvider === provider.id
                  ? 'border-accent! bg-[var(--success-bg)]/45! ring-1! ring-accent/40!'
                  : 'border-[var(--border)]! bg-[var(--surface-card)]! hover:border-white/20!'
              "
              @click="selectProvider(provider.id)"
            >
              <div class="flex items-center justify-between gap-2 w-full">
                <div
                  class="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
                  :class="providerBadgeClass(provider.id)"
                >
                  <AiProviderIcon :provider="provider.id" :size="22" />
                </div>
                <Tag
                  :value="providerStatusBadge(provider.id).label"
                  :severity="providerStatusBadge(provider.id).severity"
                  class="text-[10px]!"
                />
              </div>

              <div class="space-y-1 w-full">
                <div class="flex items-center justify-between gap-1.5">
                  <span class="text-sm font-bold text-text">{{ provider.name }}</span>
                  <CheckCircle2
                    v-if="draft.activeProvider === provider.id"
                    :size="15"
                    class="text-accent shrink-0"
                  />
                </div>
                <span class="block text-xs text-muted leading-snug font-normal whitespace-normal">
                  {{ provider.tagline }}
                </span>
              </div>
            </Button>
          </div>
        </div>
      </template>
    </Card>

    <!-- Selected Provider Configuration Panel -->
    <Card>
      <template #content>
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
                :class="providerBadgeClass(activeMeta.id)"
              >
                <AiProviderIcon :provider="activeMeta.id" :size="22" />
              </div>
              <div class="min-w-0">
                <h3 class="text-base font-bold text-text m-0">
                  {{ activeMeta.name }}
                </h3>
                <p class="text-xs text-muted m-0">
                  {{ activeMeta.tagline }}
                </p>
              </div>
            </div>

            <a
              :href="activeMeta.docsUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 text-xs font-semibold text-accent no-underline hover:underline"
            >
              <span>{{ activeMeta.requiresKey ? t("aiSettings.getApiKey") : t("aiSettings.installOllama") }}</span>
              <ExternalLink :size="13" />
            </a>
          </div>

          <form class="space-y-5" @submit.prevent="saveSettings">
            <!-- Ollama Configuration -->
            <template v-if="draft.activeProvider === 'ollama'">
              <Message v-if="!isDesktop" severity="warn" :closable="false">
                <div class="flex items-start gap-2.5 text-xs">
                  <AlertTriangle :size="16" class="shrink-0 mt-0.5" />
                  <span>{{ t("aiSettings.ollamaHostedHint") }}</span>
                </div>
              </Message>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label class="flex flex-col gap-1.5 text-xs font-medium text-muted">
                  <span class="text-[11px] font-semibold uppercase tracking-wider">
                    {{ t("ollama.endpoint") }}
                  </span>
                  <InputText
                    v-model="draft.ollama.host"
                    placeholder="http://localhost:11434"
                    required
                    fluid
                  />
                </label>
                <label class="flex flex-col gap-1.5 text-xs font-medium text-muted">
                  <span class="text-[11px] font-semibold uppercase tracking-wider">
                    {{ t("ollama.model") }}
                  </span>
                  <InputText
                    v-model="draft.ollama.model"
                    placeholder="gemma4:e4b"
                    required
                    fluid
                  />
                </label>
              </div>
            </template>

            <!-- Cloud Provider Configuration (Gemini, Claude, OpenAI) -->
            <template v-else>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="flex flex-col gap-1.5 text-xs font-medium text-muted">
                  <label
                    for="ai-provider-api-key"
                    class="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                  >
                    <KeyRound :size="13" class="text-accent" />
                    <span>{{ t("aiSettings.apiKey") }}</span>
                  </label>
                  <Password
                    v-model="currentCloudApiKey"
                    inputId="ai-provider-api-key"
                    :placeholder="activeMeta.keyPlaceholder"
                    :feedback="false"
                    toggleMask
                    fluid
                    autocomplete="off"
                  />
                </div>

                <label class="flex flex-col gap-1.5 text-xs font-medium text-muted">
                  <span class="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5">
                    <Cpu :size="13" class="text-accent" />
                    <span>{{ t("aiSettings.modelName") }}</span>
                  </span>
                  <InputText
                    v-model="currentModel"
                    :placeholder="activeMeta.defaultModel"
                    required
                    fluid
                  />
                </label>
              </div>

              <!-- Device-Local Security Callout -->
              <Message severity="secondary" :closable="false">
                <div class="flex items-start gap-2.5 text-xs text-muted">
                  <ShieldCheck :size="16" class="text-accent shrink-0 mt-0.5" />
                  <span>{{ t("aiSettings.privacyNotice") }}</span>
                </div>
              </Message>
            </template>

            <!-- Quick Model Presets -->
            <div class="space-y-2">
              <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
                {{ t("aiSettings.recommendedModels") }}
              </span>
              <div class="flex flex-wrap gap-2">
                <Button
                  v-for="preset in activeMeta.models"
                  :key="preset.id"
                  type="button"
                  size="small"
                  :severity="currentModel === preset.id ? 'primary' : 'secondary'"
                  :variant="currentModel === preset.id ? undefined : 'outlined'"
                  class="inline-flex items-center gap-1.5 text-xs!"
                  @click="currentModel = preset.id"
                >
                  <span>{{ preset.label }}</span>
                  <span class="opacity-70 text-[10px] uppercase">{{ preset.tier }}</span>
                </Button>
              </div>
            </div>

            <!-- Actions Bar (Single Primary CTA) -->
            <div class="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--border)]">
              <Button
                v-if="draft.activeProvider === 'ollama'"
                type="button"
                severity="secondary"
                variant="outlined"
                size="small"
                :disabled="testing || !isDesktop"
                class="inline-flex items-center gap-2 min-h-10"
                @click="testOllama"
              >
                <RefreshCw :size="14" :class="{ 'animate-spin': testing }" />
                <span>{{ testing ? t("ollama.testing") : t("ollama.testConnection") }}</span>
              </Button>
              <Button
                v-else
                type="button"
                severity="secondary"
                variant="outlined"
                size="small"
                :disabled="testing || !currentCloudApiKey.trim()"
                class="inline-flex items-center gap-2 min-h-10"
                @click="testCloudProvider"
              >
                <RefreshCw :size="14" :class="{ 'animate-spin': testing }" />
                <span>{{ testing ? t("ollama.testing") : t("ollama.testConnection") }}</span>
              </Button>

              <Button
                v-if="draft.activeProvider !== 'ollama' && currentCloudApiKey.trim()"
                type="button"
                severity="danger"
                variant="text"
                size="small"
                class="inline-flex items-center gap-1.5 min-h-10"
                @click="clearCurrentKey"
              >
                <Trash2 :size="14" />
                <span>{{ t("aiSettings.clearKey") }}</span>
              </Button>

              <Button
                type="submit"
                severity="primary"
                size="small"
                class="inline-flex items-center gap-2 min-h-10 sm:ml-auto"
              >
                <Check v-if="saved" :size="15" />
                <span>{{ saved ? t("common.saved") : t("ollama.saveSettings") }}</span>
              </Button>
            </div>

            <!-- Connection Status Card -->
            <Message
              v-if="connectionStatus"
              :severity="connectionStatus.ok ? 'success' : 'error'"
              :closable="false"
            >
              <div class="flex items-start gap-2.5 text-xs">
                <CheckCircle2 v-if="connectionStatus.ok" :size="16" class="shrink-0 mt-0.5" />
                <AlertTriangle v-else :size="16" class="shrink-0 mt-0.5" />
                <div class="grid gap-1 min-w-0">
                  <template v-if="connectionStatus.ok">
                    <strong class="font-semibold">
                      {{ t("aiSettings.connectedTo", { provider: activeMeta.name }) }}
                    </strong>
                    <span class="opacity-90">
                      {{
                        connectionStatus.availableModels.length
                          ? t("ollama.availableModels", {
                              models: connectionStatus.availableModels.join(", "),
                            })
                          : `${connectionStatus.model} ready`
                      }}
                    </span>
                  </template>
                  <template v-else>
                    <strong class="font-semibold">{{ t("aiSettings.connectionFailed") }}</strong>
                    <span class="opacity-90 break-words">{{ connectionStatus.error }}</span>
                  </template>
                </div>
              </div>
            </Message>

            <p
              v-if="draft.activeProvider === 'ollama'"
              class="text-xs text-muted m-0"
            >
              To allow browser requests, start Ollama with
              <code class="px-1.5 py-0.5 rounded bg-[var(--input-bg)] text-text font-mono text-[11px]">
                OLLAMA_ORIGINS="*" ollama serve
              </code>.
            </p>
          </form>
        </div>
      </template>
    </Card>
  </div>
</template>

<script setup lang="ts">
/**
 * AI Provider settings view (`/settings/ai`): manages BYOK cloud provider credentials
 * (Gemini, Claude, OpenAI), local Ollama endpoint/model configuration, connection tests,
 * and Platform Owner-only Managed AI toggle.
 *
 * Connected to:
 * - Reads/writes localStorage provider settings via `src/lib/ai-provider.ts`.
 * - Owner Managed AI toggle calls `workspace.adminUpdateWorkspace` (`src/stores/workspace.ts` -> `src/lib/workspace-cloud.ts`).
 */
import { computed, reactive, shallowRef } from "vue";
import { RouterLink } from "vue-router";
import {
  RefreshCw,
  Check,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  KeyRound,
  Cpu,
  ShieldCheck,
  Trash2,
} from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Password from "primevue/password";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import AiProviderIcon from "@/components/icons/AiProviderIcon.vue";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import {
  AI_PROVIDERS,
  checkAiConnection,
  getAiConfig,
  getProviderMeta,
  isLocalDesktopRuntime,
  saveAiConfig,
  type AiConnectionStatus,
  type AiProviderId,
  type AiProviderSettings,
} from "@/lib/ai-provider";
import { t } from "@/lib/i18n";

const store = useExpenses();
const workspace = useWorkspace();
const isDesktop = isLocalDesktopRuntime();

// --- Platform Owner Managed AI Toggle ---
const togglingAi = shallowRef(false);

async function toggleOwnerManagedAi(enabled: boolean) {
  if (togglingAi.value || !workspace.activeWorkspace || !workspace.isPlatformOwner) return;
  togglingAi.value = true;
  try {
    const fee = workspace.activeWorkspace.managedAi?.extraMonthlyFeeCents || 1900;
    // Updates managed AI addon billing via `src/stores/workspace.ts` -> `src/lib/workspace-cloud.ts`.
    await workspace.adminUpdateWorkspace(workspace.activeWorkspace.id, {
      managedAi: {
        enabled,
        extraMonthlyFeeCents: fee,
        updatedAt: Date.now(),
      },
      billing: {
        aiAddonCents: enabled ? fee : 0,
      },
    });
    store.message = t("admin.managedAiSavedToast");
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    togglingAi.value = false;
  }
}

// --- Provider Draft & Active Model Bindings ---
const initial = getAiConfig();
const draft = reactive<AiProviderSettings>({
  activeProvider: initial.activeProvider,
  ollama: { ...initial.ollama },
  gemini: { ...initial.gemini },
  claude: { ...initial.claude },
  openai: { ...initial.openai },
});

const savedActiveProvider = shallowRef<AiProviderId>(initial.activeProvider);
const testing = shallowRef(false);
const connectionStatus = shallowRef<AiConnectionStatus | null>(null);
const saved = shallowRef(false);

const activeMeta = computed(() => getProviderMeta(draft.activeProvider));
const savedProviderMeta = computed(() => getProviderMeta(savedActiveProvider.value));

const currentCloudApiKey = computed<string>({
  get() {
    if (draft.activeProvider === "ollama") return "";
    return draft[draft.activeProvider].apiKey;
  },
  set(value: string) {
    if (draft.activeProvider === "ollama") return;
    draft[draft.activeProvider].apiKey = value;
  },
});

const currentModel = computed<string>({
  get() {
    return draft[draft.activeProvider].model;
  },
  set(value: string) {
    draft[draft.activeProvider].model = value;
  },
});

// --- Provider Status Badges & Styling ---
function providerBadgeClass(id: AiProviderId): string {
  switch (id) {
    case "gemini":
      return "bg-indigo-500/15 border-indigo-400/25 text-indigo-300";
    case "claude":
      return "bg-amber-500/15 border-amber-400/25 text-amber-300";
    case "openai":
      return "bg-emerald-500/15 border-emerald-400/25 text-emerald-300";
    default:
      return "bg-white/8 border-white/15 text-text";
  }
}

function providerStatusBadge(id: AiProviderId): {
  label: string;
  severity: "success" | "secondary" | "warn" | "info";
} {
  if (savedActiveProvider.value === id) {
    if (id === "ollama" && !isDesktop) {
      return { label: t("aiSettings.localOnly"), severity: "warn" };
    }
    if (id === "ollama" || draft[id].apiKey.trim()) {
      return { label: t("aiSettings.statusActive"), severity: "success" };
    }
  }
  if (id === "ollama") {
    return isDesktop
      ? { label: t("aiSettings.statusLocal"), severity: "info" }
      : { label: t("aiSettings.localOnly"), severity: "warn" };
  }
  if (draft[id].apiKey.trim()) {
    return { label: t("aiSettings.keySaved"), severity: "secondary" };
  }
  return { label: t("aiSettings.apiKeyRequired"), severity: "secondary" };
}

// --- Connection Testing & Persistence ---
function selectProvider(id: AiProviderId) {
  draft.activeProvider = id;
  connectionStatus.value = null;
}

function snapshotDraft(): AiProviderSettings {
  return {
    activeProvider: draft.activeProvider,
    ollama: { ...draft.ollama },
    gemini: { ...draft.gemini },
    claude: { ...draft.claude },
    openai: { ...draft.openai },
  };
}

async function runConnectionCheck() {
  testing.value = true;
  connectionStatus.value = null;
  try {
    connectionStatus.value = await checkAiConnection(
      draft.activeProvider,
      snapshotDraft(),
    );
  } catch (err) {
    connectionStatus.value = {
      ok: false,
      provider: draft.activeProvider,
      model: currentModel.value,
      availableModels: [],
      isModelPresent: false,
      error: friendlyError(err),
    };
  } finally {
    testing.value = false;
  }
}

async function testOllama() {
  if (!isDesktop) return;
  await runConnectionCheck();
}

async function testCloudProvider() {
  await runConnectionCheck();
}

function clearCurrentKey() {
  if (draft.activeProvider === "ollama") return;
  draft[draft.activeProvider].apiKey = "";
  saveAiConfig(snapshotDraft());
  connectionStatus.value = null;
  store.message = t("aiSettings.keyCleared");
}

function saveSettings() {
  const persisted = saveAiConfig(snapshotDraft());
  savedActiveProvider.value = persisted.activeProvider;
  saved.value = true;
  store.message = t("aiSettings.saved", { provider: activeMeta.value.name });
  setTimeout(() => {
    saved.value = false;
  }, 2500);
}
</script>
