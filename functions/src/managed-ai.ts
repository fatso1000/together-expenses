/**
 * Owner-Supported Managed AI proxy callable (`managedAiGenerate`).
 * Triggered by `src/lib/ai-provider.ts` when a workspace uses Platform-Managed AI.
 * Reads `workspaces/{id}` and `members/{uid}`, meters usage in
 * `workspaces/{id}/aiUsage/{YYYY-MM}`, and calls Gemini, OpenAI, or Claude APIs.
 */
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";

interface ManagedAiRequest {
  workspaceId: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}

function formatNzMonth(ts: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Pacific/Auckland",
    year: "numeric",
    month: "2-digit",
  }).format(new Date(ts));
}

/**
 * Trigger: Client callable (`src/lib/ai-provider.ts` when Managed AI is selected).
 * Auth: Signed-in active member of `workspaceId` (or Platform Owner), active lifecycle, and `managedAi.enabled === true`.
 * Collections: Reads `workspaces/{workspaceId}` & `members/{uid}`; meters quota/tokens in `workspaces/{workspaceId}/aiUsage/{YYYY-MM}`.
 *
 * AI provider secrets are intentionally unbound for now so deployment does not
 * require Cloud Secret Manager entries; re-bind via `defineSecret` when ready.
 */
export const managedAiGenerate = onCall(
  {
    region: "australia-southeast1",
    timeoutSeconds: 60,
    memory: "256MiB",
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in required.");
    }

    const payload = (request.data ?? {}) as Partial<ManagedAiRequest>;
    const workspaceId = typeof payload.workspaceId === "string" ? payload.workspaceId.trim() : "";
    const systemPrompt = typeof payload.systemPrompt === "string" ? payload.systemPrompt : "";
    const userPrompt = typeof payload.userPrompt === "string" ? payload.userPrompt.trim() : "";
    if (!workspaceId || !userPrompt) {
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
    if (["pending_payment", "read_only", "paused", "suspended", "archived"].includes(lifecycle) && !isPlatformOwner) {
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

    const monthKey = formatNzMonth(Date.now());
    const usageRef = wsRef.collection("aiUsage").doc(monthKey);
    const limitRequests = Math.max(0, Number(managedAi.monthlyRequestLimit ?? 500));
    const limitTokens = Math.max(0, Number(managedAi.monthlyTokenLimit ?? 0));

    // Atomically reserve 1 request inside a transaction before calling the upstream LLM
    // so concurrent bursts cannot exceed `monthlyRequestLimit` or `monthlyTokenLimit`.
    await db.runTransaction(async (tx) => {
      const usageSnap = await tx.get(usageRef);
      const usageData = usageSnap.data() ?? {};
      const currentRequests = Number(usageData.requests ?? 0);
      if (currentRequests >= limitRequests) {
        throw new HttpsError(
          "resource-exhausted",
          `Monthly Managed AI quota (${limitRequests} requests) reached. Contact support to expand your limit.`,
        );
      }
      const currentTokens =
        Number(usageData.inputTokens ?? 0) + Number(usageData.outputTokens ?? 0);
      if (limitTokens > 0 && currentTokens >= limitTokens) {
        throw new HttpsError(
          "resource-exhausted",
          `Monthly Managed AI token quota (${limitTokens.toLocaleString()} tokens) reached. Contact support to expand your limit.`,
        );
      }
      tx.set(
        usageRef,
        {
          month: monthKey,
          requests: currentRequests + 1,
          updatedAt: Date.now(),
        },
        { merge: true },
      );
    });

    const provider = managedAi.provider ?? "gemini";
    const model = managedAi.model ?? "gemini-2.5-flash";
    const rawTemperature = typeof payload.temperature === "number" && Number.isFinite(payload.temperature)
      ? payload.temperature
      : 0.2;
    const temperature = Math.min(2, Math.max(0, rawTemperature));
    const clampedMaxTokens =
      typeof payload.maxTokens === "number" && Number.isFinite(payload.maxTokens) && payload.maxTokens > 0
        ? Math.min(4096, Math.max(64, Math.round(payload.maxTokens)))
        : undefined;
    const jsonMode = payload.jsonMode !== false;

    let text = "";
    let inputTokens = Math.ceil((systemPrompt.length + userPrompt.length) / 4);
    let outputTokens = 0;

    try {
      if (provider === "gemini") {
        const apiKey = process.env.OWNER_GEMINI_API_KEY?.trim();
        if (!apiKey) throw new HttpsError("failed-precondition", "Owner Gemini API key not configured.");
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature,
              ...(clampedMaxTokens ? { maxOutputTokens: clampedMaxTokens } : {}),
              ...(jsonMode ? { responseMimeType: "application/json" } : {}),
            },
          }),
          signal: AbortSignal.timeout(50_000),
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
        const apiKey = process.env.OWNER_OPENAI_API_KEY?.trim();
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
            ...(clampedMaxTokens ? { max_tokens: clampedMaxTokens } : {}),
            ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(50_000),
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
        const apiKey = process.env.OWNER_CLAUDE_API_KEY?.trim();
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
            max_tokens: clampedMaxTokens ?? 1400,
            temperature,
            system: systemPrompt,
            messages: [{ role: "user", content: userPrompt }],
          }),
          signal: AbortSignal.timeout(50_000),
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
    } catch (err) {
      // Refund the reserved request slot when the upstream AI provider fails.
      await usageRef
        .set({ requests: FieldValue.increment(-1), updatedAt: Date.now() }, { merge: true })
        .catch(() => {});
      throw err;
    }

    // Approximate blended cost metering (cents) so Platform Owner sees margin
    const estimatedCostCents = Math.max(1, Math.round(((inputTokens + outputTokens * 3) / 1_000_000) * 50));

    await usageRef.set(
      {
        month: monthKey,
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
