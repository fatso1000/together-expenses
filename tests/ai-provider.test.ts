/**
 * Unit tests for `src/lib/ai-provider.ts` multi-provider configuration and HTTP routing.
 * Verifies localStorage persistence under `AI_CONFIG_STORAGE_KEY`, markdown fence stripping,
 * and request formatting for OpenAI, Gemini, and Claude endpoints.
 */
import test from "node:test";
import assert from "node:assert/strict";

const memoryStorage = new Map<string, string>();
if (typeof globalThis.localStorage === "undefined" || !globalThis.localStorage?.getItem) {
  globalThis.localStorage = {
    getItem: (key: string) => memoryStorage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memoryStorage.set(key, String(value));
    },
    removeItem: (key: string) => {
      memoryStorage.delete(key);
    },
    clear: () => {
      memoryStorage.clear();
    },
    key: (index: number) => Array.from(memoryStorage.keys())[index] ?? null,
    get length() {
      return memoryStorage.size;
    },
  } as unknown as Storage;
}

import {
  AI_CONFIG_STORAGE_KEY,
  defaultAiConfig,
  generateAiJson,
  getAiConfig,
  saveAiConfig,
  stripMarkdownJsonFences,
} from "../src/lib/ai-provider.ts";

test("ai-provider persists active provider and API keys in localStorage", () => {
  localStorage.clear();
  const initial = getAiConfig();
  assert.equal(initial.activeProvider, "ollama");
  assert.equal(initial.gemini.model, "gemini-2.5-flash");
  assert.equal(initial.claude.model, "claude-sonnet-4-5");
  assert.equal(initial.openai.model, "gpt-4o-mini");

  saveAiConfig({
    ...initial,
    activeProvider: "claude",
    claude: { apiKey: "sk-ant-test-123", model: "claude-haiku-4-5" },
    gemini: { apiKey: "AIzaTestKey", model: "gemini-2.5-pro" },
    openai: { apiKey: "sk-openai-test", model: "gpt-4o" },
  });

  const reloaded = getAiConfig();
  assert.equal(reloaded.activeProvider, "claude");
  assert.equal(reloaded.claude.apiKey, "sk-ant-test-123");
  assert.equal(reloaded.claude.model, "claude-haiku-4-5");
  assert.equal(reloaded.gemini.apiKey, "AIzaTestKey");
  assert.equal(reloaded.openai.apiKey, "sk-openai-test");
  assert.ok(localStorage.getItem(AI_CONFIG_STORAGE_KEY));
});

test("stripMarkdownJsonFences extracts fenced JSON cleanly", () => {
  const fenced = "```json\n{\"ok\": true}\n```";
  assert.equal(stripMarkdownJsonFences(fenced), "{\"ok\": true}");
});

test("generateAiJson routes OpenAI, Gemini, and Claude requests with proper headers and payloads", async () => {
  const originalFetch = globalThis.fetch;
  try {
    // 1. OpenAI
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(String(input), "https://api.openai.com/v1/chat/completions");
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers.Authorization, "Bearer sk-openai-test");
      const body = JSON.parse(String(init?.body));
      assert.equal(body.model, "gpt-4o-mini");
      assert.deepEqual(body.response_format, { type: "json_object" });

      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: "{\"provider\":\"openai\"}" } }],
        }),
      } as unknown as Response;
    }) as typeof fetch;

    const openaiRes = await generateAiJson<{ provider: string }>({
      systemPrompt: "Return JSON",
      userPrompt: "Hello",
      configOverride: {
        ...defaultAiConfig(),
        activeProvider: "openai",
        openai: { apiKey: "sk-openai-test", model: "gpt-4o-mini" },
      },
    });
    assert.equal(openaiRes.provider, "openai");

    // 2. Gemini
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(
        String(input),
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      );
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers["x-goog-api-key"], "AIzaTestKey");
      const body = JSON.parse(String(init?.body));
      assert.equal(body.generationConfig.responseMimeType, "application/json");
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            { content: { parts: [{ text: "{\"provider\":\"gemini\"}" }] } },
          ],
        }),
      } as unknown as Response;
    }) as typeof fetch;

    const geminiRes = await generateAiJson<{ provider: string }>({
      systemPrompt: "Return JSON",
      userPrompt: "Hello",
      configOverride: {
        ...defaultAiConfig(),
        activeProvider: "gemini",
        gemini: { apiKey: "AIzaTestKey", model: "gemini-2.5-flash" },
      },
    });
    assert.equal(geminiRes.provider, "gemini");

    // 3. Claude
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(String(input), "https://api.anthropic.com/v1/messages");
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers["x-api-key"], "sk-ant-test");
      assert.equal(headers["anthropic-dangerous-direct-browser-access"], "true");
      return {
        ok: true,
        status: 200,
        json: async () => ({
          content: [{ type: "text", text: "```json\n{\"provider\":\"claude\"}\n```" }],
        }),
      } as unknown as Response;
    }) as typeof fetch;

    const claudeRes = await generateAiJson<{ provider: string }>({
      systemPrompt: "Return JSON",
      userPrompt: "Hello",
      configOverride: {
        ...defaultAiConfig(),
        activeProvider: "claude",
        claude: { apiKey: "sk-ant-test", model: "claude-sonnet-4-5" },
      },
    });
    assert.equal(claudeRes.provider, "claude");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
