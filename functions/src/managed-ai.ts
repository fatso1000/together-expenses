import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";

export const OWNER_GEMINI_API_KEY = defineSecret("OWNER_GEMINI_API_KEY");
export const OWNER_OPENAI_API_KEY = defineSecret("OWNER_OPENAI_API_KEY");
export const OWNER_CLAUDE_API_KEY = defineSecret("OWNER_CLAUDE_API_KEY");

interface ManagedAiRequest {
  workspaceId: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}

/**
 * Server-side Owner-Supported Managed AI Proxy.
 * Keeps master API keys strictly in Google Secret Manager, verifies membership,
 * enforces workspace lifecycle & monthly quota limits, and meters usage in
 * `workspaces/{workspaceId}/aiUsage/{YYYY-MM}`.
 */
export const managedAiGenerate = onCall(
  {
    region: "australia-southeast1",
    secrets: [OWNER_GEMINI_API_KEY, OWNER_OPENAI_API_KEY, OWNER_CLAUDE_API_KEY],
    timeoutSeconds: 60,
    memory: "256MiB",
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in required.");
    }

    const payload = request.data as ManagedAiRequest;
    const workspaceId = payload?.workspaceId?.trim();
    if (!workspaceId || !payload.userPrompt?.trim()) {
      throw new HttpsError("invalid-argument", "workspaceId and userPrompt are required.");
    }

    const db = getFirestore();
    const isPlatformOwner =
      request.auth.token.platformOwner === true ||
      request.auth.token.platformRole === "platform_owner";

    const wsRef = db.collection("workspaces").doc(workspaceId);
    const [wsSnap, memberSnap] = await Promise.all([
      wsRef.get(),
      wsRef.collection("members").doc(request.auth.uid).get(),
    ]);

    if (!wsSnap.exists) {
      throw new HttpsError("not-found", "Workspace not found.");
    }
    if (!isPlatformOwner && (!memberSnap.exists || memberSnap.data()?.status !== "active")) {
      throw new HttpsError("permission-denied", "Not a member of this workspace.");
    }

    const ws = wsSnap.data() as Record<string, unknown>;
    const lifecycle = String(ws.lifecycleStatus ?? "active");
    if (["read_only", "suspended", "archived"].includes(lifecycle) && !isPlatformOwner) {
      throw new HttpsError(
        "failed-precondition",
        "Managed AI is paused while this workspace is restricted or overdue.",
      );
    }

    const managedAi = (ws.managedAi ?? {}) as {
      enabled?: boolean;
      provider?: "gemini" | "openai" | "claude";
      model?: string;
      monthlyRequestLimit?: number;
      monthlyTokenLimit?: number;
    };

    if (!managedAi.enabled) {
      throw new HttpsError(
        "permission-denied",
        "Managed AI is not enabled for this store.",
      );
    }

    const monthKey = new Date().toISOString().slice(0, 7);
    const usageRef = wsRef.collection("aiUsage").doc(monthKey);
    const usageSnap = await usageRef.get();
    const currentRequests = Number(usageSnap.data()?.requests ?? 0);
    const limitRequests = Number(managedAi.monthlyRequestLimit ?? 500);

    if (currentRequests >= limitRequests) {
      throw new HttpsError(
        "resource-exhausted",
        `Monthly Managed AI quota (${limitRequests} requests) reached. Contact support to expand your limit.`,
      );
    }

    const provider = managedAi.provider ?? "gemini";
    const model = managedAi.model ?? "gemini-2.5-flash";
    const temperature = typeof payload.temperature === "number" ? payload.temperature : 0.2;
    const jsonMode = payload.jsonMode !== false;

    let text = "";
    let inputTokens = Math.ceil((payload.systemPrompt.length + payload.userPrompt.length) / 4);
    let outputTokens = 0;

    if (provider === "gemini") {
      const apiKey = OWNER_GEMINI_API_KEY.value();
      if (!apiKey) throw new HttpsError("failed-precondition", "Owner Gemini API key not configured.");
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: payload.systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: payload.userPrompt }] }],
          generationConfig: {
            temperature,
            ...(payload.maxTokens ? { maxOutputTokens: payload.maxTokens } : {}),
            ...(jsonMode ? { responseMimeType: "application/json" } : {}),
          },
        }),
      });
      if (!res.ok) {
        throw new HttpsError("internal", `Gemini error (${res.status}): ${(await res.text()).slice(0, 180)}`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };
      text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
      inputTokens = data.usageMetadata?.promptTokenCount ?? inputTokens;
      outputTokens = data.usageMetadata?.candidatesTokenCount ?? Math.ceil(text.length / 4);
    } else if (provider === "openai") {
      const apiKey = OWNER_OPENAI_API_KEY.value();
      if (!apiKey) throw new HttpsError("failed-precondition", "Owner OpenAI API key not configured.");
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature,
          ...(payload.maxTokens ? { max_tokens: payload.maxTokens } : {}),
          ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
          messages: [
            { role: "system", content: payload.systemPrompt },
            { role: "user", content: payload.userPrompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new HttpsError("internal", `OpenAI error (${res.status}): ${(await res.text()).slice(0, 180)}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      text = (data.choices?.[0]?.message?.content ?? "").trim();
      inputTokens = data.usage?.prompt_tokens ?? inputTokens;
      outputTokens = data.usage?.completion_tokens ?? Math.ceil(text.length / 4);
    } else {
      const apiKey = OWNER_CLAUDE_API_KEY.value();
      if (!apiKey) throw new HttpsError("failed-precondition", "Owner Claude API key not configured.");
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: payload.maxTokens ?? 1400,
          temperature,
          system: payload.systemPrompt,
          messages: [{ role: "user", content: payload.userPrompt }],
        }),
      });
      if (!res.ok) {
        throw new HttpsError("internal", `Claude error (${res.status}): ${(await res.text()).slice(0, 180)}`);
      }
      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      text = (data.content ?? [])
        .filter((b) => b.type === "text" && typeof b.text === "string")
        .map((b) => b.text)
        .join("")
        .trim();
      inputTokens = data.usage?.input_tokens ?? inputTokens;
      outputTokens = data.usage?.output_tokens ?? Math.ceil(text.length / 4);
    }

    // Approximate blended cost metering (cents) so Platform Owner sees margin
    const estimatedCostCents = Math.max(1, Math.round(((inputTokens + outputTokens * 3) / 1_000_000) * 50));

    await usageRef.set(
      {
        month: monthKey,
        requests: FieldValue.increment(1),
        inputTokens: FieldValue.increment(inputTokens),
        outputTokens: FieldValue.increment(outputTokens),
        estimatedCostCents: FieldValue.increment(estimatedCostCents),
        updatedAt: Date.now(),
      },
      { merge: true },
    );

    return { text, model, provider };
  },
);
