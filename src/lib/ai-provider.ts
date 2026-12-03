/**
 * Unified AI provider configuration, connection diagnostics, and text/JSON generation
 * supporting local Ollama, BYOK (Gemini, Claude, OpenAI), and Managed Cloud AI proxy.
 *
 * Connected to:
 * - Used by `src/lib/ai-chat.ts`, `src/lib/ai-reports.ts`, `src/lib/ollama.ts`,
 *   and `src/views/SettingsAiView.vue`.
 * - `setManagedAiRuntimeContext` is synced by `src/stores/workspace.ts`; when active,
 *   requests route via `callCloudFunction("managedAiGenerate")` in `src/lib/workspace-cloud.ts`
 *   to `functions/src/ai.ts`.
 */
export type AiProviderId = "ollama" | "gemini" | "claude" | "openai";

export interface AiProviderPresetModel {
  id: string;
  label: string;
  tier: "fast" | "balanced" | "pro";
}

export interface AiProviderMeta {
  id: AiProviderId;
  name: string;
  shortName: string;
  tagline: string;
  requiresKey: boolean;
  localOnly: boolean;
  defaultModel: string;
  keyPlaceholder: string;
  docsUrl: string;
  models: AiProviderPresetModel[];
}

export interface AiProviderSettings {
  activeProvider: AiProviderId;
  ollama: {
    host: string;
    model: string;
  };
  gemini: {
    apiKey: string;
    model: string;
  };
  claude: {
    apiKey: string;
    model: string;
  };
  openai: {
    apiKey: string;
    model: string;
  };
}

export interface AiConnectionStatus {
  ok: boolean;
  provider: AiProviderId;
  model: string;
  availableModels: string[];
  isModelPresent: boolean;
  host?: string;
  error?: string;
}

export const AI_CONFIG_STORAGE_KEY = "expenses-ai-config-v1";
const LEGACY_OLLAMA_HOST_KEY = "expenses-ollama-host";
const LEGACY_OLLAMA_MODEL_KEY = "expenses-ollama-model";

export const DEFAULT_OLLAMA_HOST = "http://localhost:11434";
export const DEFAULT_OLLAMA_MODEL = "gemma4:e4b";

export const AI_PROVIDERS: readonly AiProviderMeta[] = [
  {
    id: "ollama",
    name: "Ollama (Local)",
    shortName: "Ollama",
    tagline: "100% on-device & private via local desktop daemon",
    requiresKey: false,
    localOnly: true,
    defaultModel: DEFAULT_OLLAMA_MODEL,
    keyPlaceholder: "",
    docsUrl: "https://ollama.com",
    models: [
      { id: "gemma4:e4b", label: "Gemma 4 E4B", tier: "balanced" },
      { id: "gemma3:4b", label: "Gemma 3 4B", tier: "fast" },
      { id: "llama3.2:3b", label: "Llama 3.2 3B", tier: "fast" },
      { id: "qwen2.5:7b", label: "Qwen 2.5 7B", tier: "pro" },
    ],
  },
  {
    id: "gemini",
    name: "Google Gemini",
    shortName: "Gemini",
    tagline: "Fast structured financial reasoning & generous free tier",
    requiresKey: true,
    localOnly: false,
    defaultModel: "gemini-2.5-flash",
    keyPlaceholder: "AIzaSy...",
    docsUrl: "https://aistudio.google.com/apikey",
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", tier: "fast" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", tier: "pro" },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash", tier: "fast" },
    ],
  },
  {
    id: "claude",
    name: "Anthropic Claude",
    shortName: "Claude",
    tagline: "Nuanced financial coaching and clear priority insights",
    requiresKey: true,
    localOnly: false,
    defaultModel: "claude-sonnet-4-5",
    keyPlaceholder: "sk-ant-api03-...",
    docsUrl: "https://console.anthropic.com/settings/keys",
    models: [
      { id: "claude-haiku-4-5", label: "Claude Haiku 4.5", tier: "fast" },
      { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", tier: "balanced" },
      { id: "claude-opus-4-1", label: "Claude Opus 4.1", tier: "pro" },
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    shortName: "OpenAI",
    tagline: "Reliable JSON extraction & spending analysis",
    requiresKey: true,
    localOnly: false,
    defaultModel: "gpt-4o-mini",
    keyPlaceholder: "sk-proj-...",
    docsUrl: "https://platform.openai.com/api-keys",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o mini", tier: "fast" },
      { id: "gpt-4o", label: "GPT-4o", tier: "balanced" },
      { id: "o4-mini", label: "o4-mini", tier: "pro" },
    ],
  },
] as const;

export function getProviderMeta(providerId: AiProviderId): AiProviderMeta {
  return AI_PROVIDERS.find((p) => p.id === providerId) ?? AI_PROVIDERS[0];
}

export function isLocalDesktopRuntime(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  const host = window.location?.hostname ?? "";
  const isLocalHost =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "";
  const protocol = window.location?.protocol ?? "";
  const isLocalProtocol = protocol === "file:" || protocol === "app:";
  const isDesktopContainer = Boolean(
    (window as unknown as Record<string, unknown>).__TAURI__ ||
      (window as unknown as Record<string, unknown>).electron ||
      (typeof navigator !== "undefined" &&
        navigator.userAgent &&
        navigator.userAgent.toLowerCase().includes("electron")),
  );
  return isLocalHost || isLocalProtocol || isDesktopContainer;
}

export function defaultAiConfig(): AiProviderSettings {
  let legacyHost = DEFAULT_OLLAMA_HOST;
  let legacyModel = DEFAULT_OLLAMA_MODEL;
  try {
    if (typeof localStorage !== "undefined") {
      legacyHost = localStorage.getItem(LEGACY_OLLAMA_HOST_KEY) || DEFAULT_OLLAMA_HOST;
      legacyModel = localStorage.getItem(LEGACY_OLLAMA_MODEL_KEY) || DEFAULT_OLLAMA_MODEL;
    }
  } catch {
    // Ignore storage read errors in restricted contexts
  }

  return {
    activeProvider: "ollama",
    ollama: {
      host: legacyHost,
      model: legacyModel,
    },
    gemini: {
      apiKey: "",
      model: "gemini-2.5-flash",
    },
    claude: {
      apiKey: "",
      model: "claude-sonnet-4-5",
    },
    openai: {
      apiKey: "",
      model: "gpt-4o-mini",
    },
  };
}

function validProviderId(value: unknown): value is AiProviderId {
  return value === "ollama" || value === "gemini" || value === "claude" || value === "openai";
}

export function getAiConfig(): AiProviderSettings {
  const defaults = defaultAiConfig();
  try {
    if (typeof localStorage === "undefined") return defaults;
    const raw = localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return defaults;

    const parsed = JSON.parse(raw) as Partial<AiProviderSettings>;
    const legacyHost = localStorage.getItem(LEGACY_OLLAMA_HOST_KEY);
    const legacyModel = localStorage.getItem(LEGACY_OLLAMA_MODEL_KEY);

    return {
      activeProvider: validProviderId(parsed.activeProvider)
        ? parsed.activeProvider
        : defaults.activeProvider,
      ollama: {
        host: (legacyHost || parsed.ollama?.host || defaults.ollama.host).replace(/\/+$/, ""),
        model: (legacyModel || parsed.ollama?.model || defaults.ollama.model).trim() || DEFAULT_OLLAMA_MODEL,
      },
      gemini: {
        apiKey: typeof parsed.gemini?.apiKey === "string" ? parsed.gemini.apiKey.trim() : "",
        model: (typeof parsed.gemini?.model === "string" && parsed.gemini.model.trim()) || defaults.gemini.model,
      },
      claude: {
        apiKey: typeof parsed.claude?.apiKey === "string" ? parsed.claude.apiKey.trim() : "",
        model: (typeof parsed.claude?.model === "string" && parsed.claude.model.trim()) || defaults.claude.model,
      },
      openai: {
        apiKey: typeof parsed.openai?.apiKey === "string" ? parsed.openai.apiKey.trim() : "",
        model: (typeof parsed.openai?.model === "string" && parsed.openai.model.trim()) || defaults.openai.model,
      },
    };
  } catch {
    return defaults;
  }
}

export function saveAiConfig(next: AiProviderSettings): AiProviderSettings {
  const normalized: AiProviderSettings = {
    activeProvider: validProviderId(next.activeProvider) ? next.activeProvider : "ollama",
    ollama: {
      host: (next.ollama?.host || DEFAULT_OLLAMA_HOST).trim().replace(/\/+$/, "") || DEFAULT_OLLAMA_HOST,
      model: (next.ollama?.model || DEFAULT_OLLAMA_MODEL).trim() || DEFAULT_OLLAMA_MODEL,
    },
    gemini: {
      apiKey: (next.gemini?.apiKey || "").trim(),
      model: (next.gemini?.model || "gemini-2.5-flash").trim() || "gemini-2.5-flash",
    },
    claude: {
      apiKey: (next.claude?.apiKey || "").trim(),
      model: (next.claude?.model || "claude-sonnet-4-5").trim() || "claude-sonnet-4-5",
    },
    openai: {
      apiKey: (next.openai?.apiKey || "").trim(),
      model: (next.openai?.model || "gpt-4o-mini").trim() || "gpt-4o-mini",
    },
  };

  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
      localStorage.setItem(LEGACY_OLLAMA_HOST_KEY, normalized.ollama.host);
      localStorage.setItem(LEGACY_OLLAMA_MODEL_KEY, normalized.ollama.model);
    }
  } catch {
    // Ignore storage write errors
  }

  return normalized;
}

export function getActiveAiProvider(config: AiProviderSettings = getAiConfig()): AiProviderId {
  return config.activeProvider;
}

export function getActiveAiModel(config: AiProviderSettings = getAiConfig()): string {
  const provider = config.activeProvider;
  return config[provider].model;
}

export function isProviderReady(
  provider: AiProviderId,
  config: AiProviderSettings = getAiConfig(),
): boolean {
  if (provider === "ollama") {
    return isLocalDesktopRuntime();
  }
  return Boolean(config[provider].apiKey.trim());
}

export interface ManagedAiRuntimeContext {
  enabled: boolean;
  workspaceId: string;
  provider: string;
  model: string;
}

let managedAiRuntime: ManagedAiRuntimeContext | null = null;

export function setManagedAiRuntimeContext(
  ctx: ManagedAiRuntimeContext | null,
): void {
  managedAiRuntime = ctx && ctx.enabled && ctx.workspaceId ? { ...ctx } : null;
}

export function getManagedAiRuntimeContext(): ManagedAiRuntimeContext | null {
  return managedAiRuntime;
}

export function isAiConfigured(config: AiProviderSettings = getAiConfig()): boolean {
  if (managedAiRuntime?.enabled) return true;
  return isProviderReady(config.activeProvider, config);
}

export function getActiveProviderDisplay(config: AiProviderSettings = getAiConfig()): {
  provider: AiProviderId;
  providerName: string;
  shortName: string;
  model: string;
  isLocal: boolean;
  ready: boolean;
  isManaged: boolean;
} {
  if (managedAiRuntime?.enabled) {
    return {
      provider: (validProviderId(managedAiRuntime.provider)
        ? managedAiRuntime.provider
        : "gemini") as AiProviderId,
      providerName: "Included AI Advisor",
      shortName: "Included AI",
      model: managedAiRuntime.model,
      isLocal: false,
      ready: true,
      isManaged: true,
    };
  }
  const meta = getProviderMeta(config.activeProvider);
  return {
    provider: config.activeProvider,
    providerName: meta.name,
    shortName: meta.shortName,
    model: config[config.activeProvider].model,
    isLocal: meta.localOnly,
    ready: isProviderReady(config.activeProvider, config),
    isManaged: false,
  };
}

export function stripMarkdownJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
  }
  return trimmed;
}

function formatHttpError(providerLabel: string, status: number, bodyText: string): string {
  let detail = bodyText.slice(0, 220).trim();
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === "string") {
      detail = parsed.error;
    } else if (parsed.error?.message) {
      detail = parsed.error.message;
    } else if (parsed.message) {
      detail = parsed.message;
    }
  } catch {
    // Keep raw text snippet
  }

  if (status === 401 || status === 403) {
    return `${providerLabel} rejected the API key (${status}). Check your key in AI Settings.`;
  }
  if (status === 429) {
    return `${providerLabel} rate limit or quota exceeded (429). Wait a moment or check billing.`;
  }
  return `${providerLabel} request failed (${status}): ${detail || "Unexpected API error"}`;
}

function validateOllamaHost(rawHost: string): string {
  const trimmed = rawHost.trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Invalid Ollama host URL. Use http://127.0.0.1:11434 or http://localhost:11434.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Ollama host must use http:// or https://.");
  }
  return parsed.origin;
}

function createLinkedAbortController(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): { controller: AbortController; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException("AI request timed out.", "AbortError"));
  }, timeoutMs);
  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason ?? new DOMException("Request cancelled.", "AbortError"));
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const cleanup = () => {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  };
  return { controller, cleanup };
}

function matchesOllamaModel(installedName: string, targetModel: string): boolean {
  const installed = installedName.trim().toLowerCase();
  const target = targetModel.trim().toLowerCase();
  if (!target) return false;
  if (installed === target) return true;
  if (!target.includes(":") && installed === `${target}:latest`) return true;
  return false;
}

export async function checkAiConnection(
  provider?: AiProviderId,
  overrideConfig?: AiProviderSettings,
): Promise<AiConnectionStatus> {
  const config = overrideConfig ?? getAiConfig();
  const targetProvider = provider ?? config.activeProvider;
  const targetModel = config[targetProvider].model;

  if (targetProvider === "ollama") {
    const host = config.ollama.host.replace(/\/+$/, "");
    if (!isLocalDesktopRuntime()) {
      return {
        ok: false,
        provider: "ollama",
        host,
        model: targetModel,
        availableModels: [],
        isModelPresent: false,
        error:
          "Ollama only runs on local desktop. Select Gemini, Claude, or OpenAI to use AI on the hosted web app.",
      };
    }

    let safeHost: string;
    try {
      safeHost = validateOllamaHost(host);
    } catch (err) {
      return {
        ok: false,
        provider: "ollama",
        host,
        model: targetModel,
        availableModels: [],
        isModelPresent: false,
        error: err instanceof Error ? err.message : "Invalid Ollama host URL.",
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(`${safeHost}/api/tags`, {
        method: "GET",
        signal: controller.signal,
      });
      if (!res.ok) {
        return {
          ok: false,
          provider: "ollama",
          host: safeHost,
          model: targetModel,
          availableModels: [],
          isModelPresent: false,
          error: `Ollama returned HTTP ${res.status}: ${res.statusText}`,
        };
      }
      const data = (await res.json()) as { models?: { name: string }[] };
      const availableModels = (data.models || []).map((m) => m.name);
      const isModelPresent = availableModels.some((m) =>
        matchesOllamaModel(m, targetModel),
      );
      return {
        ok: true,
        provider: "ollama",
        host: safeHost,
        model: targetModel,
        availableModels,
        isModelPresent,
      };
    } catch (err) {
      const message =
        err instanceof Error && err.name === "AbortError"
          ? "Connection timed out (6s). Check if Ollama daemon is running."
          : `Cannot reach Ollama at ${host}. Ensure Ollama is running (e.g. OLLAMA_ORIGINS="*" ollama serve).`;
      return {
        ok: false,
        provider: "ollama",
        host,
        model: targetModel,
        availableModels: [],
        isModelPresent: false,
        error: message,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  const apiKey = config[targetProvider].apiKey.trim();
  if (!apiKey) {
    return {
      ok: false,
      provider: targetProvider,
      model: targetModel,
      availableModels: [],
      isModelPresent: false,
      error: `Enter your ${getProviderMeta(targetProvider).name} API key first.`,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    if (targetProvider === "openai") {
      const res = await fetch("https://api.openai.com/v1/models", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        return {
          ok: false,
          provider: "openai",
          model: targetModel,
          availableModels: [],
          isModelPresent: false,
          error: formatHttpError("OpenAI", res.status, await res.text()),
        };
      }
      const data = (await res.json()) as { data?: { id: string }[] };
      const ids = (data.data || []).map((m) => m.id);
      const isModelPresent = ids.includes(targetModel);
      return {
        ok: true,
        provider: "openai",
        model: targetModel,
        availableModels: ids.filter((id) => id.startsWith("gpt-") || id.startsWith("o")).slice(0, 12),
        isModelPresent,
      };
    }

    if (targetProvider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}`,
        {
          method: "GET",
          headers: {
            "x-goog-api-key": apiKey,
          },
          signal: controller.signal,
        },
      );
      if (!res.ok) {
        return {
          ok: false,
          provider: "gemini",
          model: targetModel,
          availableModels: [],
          isModelPresent: false,
          error: formatHttpError("Gemini", res.status, await res.text()),
        };
      }
      return {
        ok: true,
        provider: "gemini",
        model: targetModel,
        availableModels: [targetModel],
        isModelPresent: true,
      };
    }

    // Claude (Anthropic)
    const res = await fetch("https://api.anthropic.com/v1/models", {
      method: "GET",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        provider: "claude",
        model: targetModel,
        availableModels: [],
        isModelPresent: false,
        error: formatHttpError("Claude", res.status, await res.text()),
      };
    }
    const data = (await res.json()) as { data?: { id: string }[] };
    const ids = (data.data || []).map((m) => m.id);
    const isModelPresent =
      ids.length > 0 &&
      ids.some((id) => id === targetModel || id.startsWith(targetModel));
    return {
      ok: true,
      provider: "claude",
      model: targetModel,
      availableModels: ids.slice(0, 10),
      isModelPresent,
    };
  } catch (err) {
    const message =
      err instanceof Error && err.name === "AbortError"
        ? "Connection timed out (10s). Check your internet connection."
        : err instanceof Error
          ? err.message
          : "Network request blocked or failed.";
    return {
      ok: false,
      provider: targetProvider,
      model: targetModel,
      availableModels: [],
      isModelPresent: false,
      error: message,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface GenerateAiTextParams {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  signal?: AbortSignal;
  configOverride?: AiProviderSettings;
}

export async function generateAiText(params: GenerateAiTextParams): Promise<string> {
  if (params.signal?.aborted) {
    throw new DOMException("Request cancelled.", "AbortError");
  }

  // Enforce a 45-second timeout across every AI provider path, linked to any caller AbortSignal.
  const { controller, cleanup } = createLinkedAbortController(params.signal, 45_000);
  const signal = controller.signal;

  try {
    // Route through the server-side Platform-Owner Managed AI proxy when enabled
    // for this store, keeping master API keys strictly server-side.
    if (managedAiRuntime?.enabled && !params.configOverride) {
      const { callCloudFunction } = await import("@/lib/workspace-cloud");
      const abortPromise = new Promise<never>((_, reject) => {
        if (signal.aborted) {
          reject(new DOMException("Request cancelled.", "AbortError"));
          return;
        }
        signal.addEventListener(
          "abort",
          () => reject(new DOMException("Request cancelled.", "AbortError")),
          { once: true },
        );
      });
      const response = await Promise.race([
        callCloudFunction<
          {
            workspaceId: string;
            systemPrompt: string;
            userPrompt: string;
            temperature: number;
            maxTokens?: number;
            jsonMode: boolean;
          },
          { text: string }
        >("managedAiGenerate", {
          workspaceId: managedAiRuntime.workspaceId,
          systemPrompt: params.systemPrompt,
          userPrompt: params.userPrompt,
          temperature: params.temperature ?? 0.2,
          ...(params.maxTokens ? { maxTokens: params.maxTokens } : {}),
          jsonMode: params.jsonMode ?? true,
        }),
        abortPromise,
      ]);
      return (response.text || "").trim();
    }

    const config = params.configOverride ?? getAiConfig();
    const provider = config.activeProvider;
    const temperature = params.temperature ?? 0.2;
    const jsonMode = params.jsonMode ?? true;

    if (provider === "ollama") {
      if (!isLocalDesktopRuntime()) {
        throw new Error(
          "Local Ollama is unavailable on the hosted web app. Add a Gemini, Claude, or OpenAI key in AI Settings.",
        );
      }

      const host = validateOllamaHost(config.ollama.host);
      const model = config.ollama.model;
      const options: Record<string, number> = { temperature };
      if (params.maxTokens) {
        options.num_predict = params.maxTokens;
      }

      const response = await fetch(`${host}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          model,
          prompt: `${params.systemPrompt}\n\n${params.userPrompt}`,
          stream: false,
          ...(jsonMode ? { format: "json" } : {}),
          options,
        }),
      });

      if (!response.ok) {
        throw new Error(`Ollama request failed (${response.status}): ${await response.text()}`);
      }

      const result = (await response.json()) as { response?: string };
      return (result.response || "").trim();
    }

    const apiKey = config[provider].apiKey.trim();
    const model = config[provider].model;
    if (!apiKey) {
      throw new Error(
        `No API key configured for ${getProviderMeta(provider).name}. Open Settings → AI Settings to add your key.`,
      );
    }

    if (provider === "openai") {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal,
        body: JSON.stringify({
          model,
          temperature,
          ...(params.maxTokens ? { max_tokens: params.maxTokens } : {}),
          ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
          messages: [
            { role: "system", content: params.systemPrompt },
            { role: "user", content: params.userPrompt },
          ],
        }),
      });

      if (!response.ok) {
        throw new Error(formatHttpError("OpenAI", response.status, await response.text()));
      }

      const result = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return (result.choices?.[0]?.message?.content || "").trim();
    }

    if (provider === "gemini") {
      // Pass Gemini API key via `x-goog-api-key` header instead of URL query string so keys never leak in URL logs.
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: params.systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: params.userPrompt }],
            },
          ],
          generationConfig: {
            temperature,
            ...(params.maxTokens ? { maxOutputTokens: params.maxTokens } : {}),
            ...(jsonMode ? { responseMimeType: "application/json" } : {}),
          },
        }),
      });

      if (!response.ok) {
        throw new Error(formatHttpError("Gemini", response.status, await response.text()));
      }

      const result = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const parts = result.candidates?.[0]?.content?.parts ?? [];
      return parts
        .map((part) => part.text || "")
        .join("")
        .trim();
    }

    // Claude (Anthropic Messages API)
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      signal,
      body: JSON.stringify({
        model,
        max_tokens: params.maxTokens ?? 1400,
        temperature,
        system: params.systemPrompt,
        messages: [
          {
            role: "user",
            content: params.userPrompt,
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(formatHttpError("Claude", response.status, await response.text()));
    }

    const result = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    return (result.content || [])
      .filter((block) => block.type === "text" && typeof block.text === "string")
      .map((block) => block.text)
      .join("")
      .trim();
  } finally {
    cleanup();
  }
}

export async function generateAiJson<T>(params: GenerateAiTextParams): Promise<T> {
  const raw = await generateAiText({ ...params, jsonMode: true });
  const cleaned = stripMarkdownJsonFences(raw);
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error(`Could not parse JSON response from AI: ${cleaned.slice(0, 120)}`);
  }
}
