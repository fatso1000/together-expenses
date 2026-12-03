/**
 * Legacy-compatible Ollama settings adapter plus AI receipt extraction (`parseReceiptWithGemma`)
 * and structured financial audits (`analyzeExpensesWithGemma`).
 *
 * Connected to:
 * - Reads/writes `ai-provider.ts` config so desktop Ollama and cloud BYOK/Managed AI share one pipeline.
 * - Used by receipt scanning (`src/components/ReceiptScanner.vue`), AI settings, and `tests/ollama.test.ts`.
 */
import type { PurchaseItem, Category } from "@/lib/types";
import type { ReceiptSuggestion } from "@/lib/receipt";
import { parseMoney, today } from "@/lib/finance";
import { normalizeUnit } from "@/lib/products";
import { validDate } from "@/lib/purchases";
import {
  DEFAULT_OLLAMA_HOST,
  DEFAULT_OLLAMA_MODEL,
  checkAiConnection,
  generateAiJson,
  getAiConfig,
  isAiConfigured,
  isLocalDesktopRuntime,
  saveAiConfig,
} from "@/lib/ai-provider";

const DEFAULT_HOST = DEFAULT_OLLAMA_HOST;
const DEFAULT_MODEL = DEFAULT_OLLAMA_MODEL;

export function isLocalDesktopApp(): boolean {
  return isLocalDesktopRuntime();
}

export function getOllamaHost(): string {
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem("expenses-ollama-host") || DEFAULT_HOST;
    }
  } catch {}
  return DEFAULT_HOST;
}

export function setOllamaHost(host: string): void {
  const cleaned = host.trim().replace(/\/+$/, "");
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("expenses-ollama-host", cleaned || DEFAULT_HOST);
      const existing = getAiConfig();
      saveAiConfig({
        ...existing,
        ollama: {
          ...existing.ollama,
          host: cleaned || DEFAULT_HOST,
        },
      });
    }
  } catch {}
}

export function getOllamaModel(): string {
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem("expenses-ollama-model") || DEFAULT_MODEL;
    }
  } catch {}
  return DEFAULT_MODEL;
}

export function setOllamaModel(model: string): void {
  const cleaned = model.trim();
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("expenses-ollama-model", cleaned || DEFAULT_MODEL);
      const existing = getAiConfig();
      saveAiConfig({
        ...existing,
        ollama: {
          ...existing.ollama,
          model: cleaned || DEFAULT_MODEL,
        },
      });
    }
  } catch {}
}

export interface OllamaStatus {
  ok: boolean;
  host: string;
  model: string;
  availableModels: string[];
  isModelPresent: boolean;
  error?: string;
}

export async function checkOllamaStatus(
  customHost?: string,
  customModel?: string,
): Promise<OllamaStatus> {
  const config = getAiConfig();
  const host = (customHost || getOllamaHost()).replace(/\/+$/, "");
  const targetModel = customModel || getOllamaModel();

  const status = await checkAiConnection("ollama", {
    ...config,
    ollama: {
      host,
      model: targetModel,
    },
  });

  return {
    ok: status.ok,
    host: status.host || host,
    model: status.model,
    availableModels: status.availableModels,
    isModelPresent: status.isModelPresent,
    ...(status.error ? { error: status.error } : {}),
  };
}

interface RawGemmaReceiptItem {
  title?: string;
  name?: string;
  quantity?: number | string;
  unitPrice?: number | string;
  price?: number | string;
  discount?: number | string;
  unit?: string;
  size?: number | string;
}

interface RawGemmaReceipt {
  merchant?: string;
  store?: string;
  date?: string;
  total?: number | string;
  amount?: number | string;
  category?: string;
  items?: RawGemmaReceiptItem[];
  notes?: string;
}

export async function parseReceiptWithGemma(
  rawText: string,
  categoriesList: string[] = [],
  signal?: AbortSignal,
): Promise<ReceiptSuggestion> {
  if (!isAiConfigured()) {
    throw new Error("Configure an AI provider (Ollama, Gemini, Claude, or OpenAI) in AI Settings first.");
  }

  const systemPrompt = `You are a receipt extraction system. Given receipt OCR text, output a strict JSON object with these exact keys:
- "merchant": string (clean store or merchant name)
- "date": string in YYYY-MM-DD format (if missing, use today's date ${today()})
- "total": number (total amount charged in dollars, e.g. 45.50)
- "category": string (choose best fit from: ${categoriesList.join(", ") || "Groceries, Petrol, Shopping, Bills, Eating out, Other"})
- "items": array of items, each with:
  - "title": string (clean product name)
  - "quantity": number (default 1)
  - "unitPrice": number (in dollars, e.g. 3.50)
  - "discount": number (in dollars, default 0)
  - "unit": string ("each", "kg", "g", "L", "ml")
  - "size": number (e.g. 2 for 2L, 500 for 500g)

Return ONLY valid JSON. No conversational text, no markdown backticks.`;

  const prompt = `Receipt OCR Text:\n"""\n${rawText.slice(0, 4000)}\n"""`;

  const parsed = await generateAiJson<RawGemmaReceipt>({
    systemPrompt,
    userPrompt: prompt,
    temperature: 0.1,
    signal,
  });

  // Convert parsed response to ReceiptSuggestion with integer cents
  const merchant = (parsed.merchant || parsed.store || "Unknown Merchant").trim();
  let date = (parsed.date || "").trim();
  if (!validDate(date) || date > today()) {
    date = today();
  }

  const parseBoundedCents = (rawValue: unknown): number => {
    if (typeof rawValue === "number") {
      if (!Number.isFinite(rawValue) || rawValue < 0) return 0;
      const centsValue = Math.round(rawValue * 100);
      return centsValue <= 999999999 ? centsValue : 0;
    }
    if (rawValue === undefined || rawValue === null) return 0;
    try {
      return parseMoney(String(rawValue));
    } catch {
      return 0;
    }
  };

  let totalAmount = parseBoundedCents(parsed.total ?? parsed.amount);

  const items: PurchaseItem[] = [];
  if (Array.isArray(parsed.items)) {
    for (const rawItem of parsed.items) {
      const title = (rawItem.title || rawItem.name || "").trim();
      if (!title) continue;

      const unitPrice = parseBoundedCents(rawItem.unitPrice ?? rawItem.price);

      const rawQuantity = Number(rawItem.quantity);
      const quantity =
        Number.isFinite(rawQuantity) && rawQuantity > 0 && rawQuantity <= 10000
          ? rawQuantity
          : 1;

      const discount = rawItem.discount ? parseBoundedCents(rawItem.discount) : 0;
      const rawSize = Number(rawItem.size);
      const size = Number.isFinite(rawSize) && rawSize > 0 && rawSize <= 10000 ? rawSize : 1;

      items.push({
        id: crypto.randomUUID(),
        title,
        unitPrice,
        quantity,
        discount,
        unit: normalizeUnit(rawItem.unit),
        size,
      });
    }
  }

  // If total wasn't parsed but items exist, compute total in safe integer cents (matching `itemsTotal` in `purchases.ts`).
  if (totalAmount <= 0 && items.length > 0) {
    totalAmount = items.reduce((sum, item) => {
      const lineGross = Math.round(item.unitPrice * item.quantity);
      const lineNet = Math.max(0, lineGross - (item.discount || 0));
      return sum + lineNet;
    }, 0);
  }

  const suggestedCategory = (parsed.category || "Groceries") as Category;

  return {
    merchant,
    date,
    currency: "NZD",
    amount: Math.max(0, totalAmount),
    items,
    text: rawText,
    category: suggestedCategory,
  } as ReceiptSuggestion & { category?: Category };
}

export interface FinancialContext {
  weekTotalNZD: number;
  weeklyLimitNZD: number;
  daysRemainingInWeek: number;
  dailyAllowanceNZD: number;
  monthTotalNZD: number;
  frequentWeeklyCommitmentNZD: number;
  frequentPayments: { name: string; amountNZD: number; frequency: string; category: string }[];
  categorySpend: { category: string; amountNZD: number; percent: number }[];
  recentExpenses: { merchant: string; amountNZD: number; category: string; date: string }[];
}

export interface AiFinancialAnalysis {
  headline: string;
  summary: string;
  status: "on_track" | "caution" | "critical";
  insights: string[];
  recommendations: string[];
  potentialSavingsNZD: number;
}

export async function analyzeExpensesWithGemma(
  mode: "pacing" | "savings" | "bills" | "audit",
  context: FinancialContext,
  signal?: AbortSignal,
): Promise<AiFinancialAnalysis> {
  if (!isAiConfigured()) {
    throw new Error("Configure an AI provider (Ollama, Gemini, Claude, or OpenAI) in AI Settings first.");
  }

  const contextJson = JSON.stringify(context, null, 2);

  const modeInstructions: Record<string, string> = {
    pacing: "Focus on weekly budget pacing, days remaining in the week, daily allowance vs spend rate, and whether the user is on track to stay within their limit.",
    savings: "Analyze spending across categories, identify discretionary waste or unusually high expenditure, and offer 3 practical, actionable tips to save money this week.",
    bills: "Examine recurring frequent payments and bills, calculate the annualized cost impact, detect potential subscription fatigue, and suggest areas to negotiate or trim.",
    audit: "Provide an overall financial health check comparing month spend, weekly pace, and accounts. Highlight the highest impact money move the user can make today.",
  };

  const systemPrompt = `You are a personal finance advisor for the Together Expenses app.
Analyze the user's spending data and respond in strict JSON format matching this schema:
{
  "headline": "Short punchy 4-8 word title",
  "summary": "1-2 sentence executive summary of financial status",
  "status": "on_track" | "caution" | "critical",
  "insights": ["Key observation 1", "Key observation 2", "Key observation 3"],
  "recommendations": ["Actionable recommendation 1", "Actionable recommendation 2", "Actionable recommendation 3"],
  "potentialSavingsNZD": number (estimated realistic weekly or monthly savings in NZD, e.g. 45)
}

Focus instructions: ${modeInstructions[mode] || modeInstructions.audit}
All amounts in context are in NZD.
Return ONLY valid JSON. No conversational preamble, no markdown backticks.`;

  const parsed = await generateAiJson<AiFinancialAnalysis>({
    systemPrompt,
    userPrompt: `Financial Context Data:\n${contextJson}`,
    temperature: 0.2,
    signal,
  });

  return {
    headline: parsed.headline || "Weekly Financial Analysis",
    summary: parsed.summary || "Here is your spending analysis based on recent data.",
    status: ["on_track", "caution", "critical"].includes(parsed.status) ? parsed.status : "on_track",
    insights: Array.isArray(parsed.insights) ? parsed.insights : [],
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    potentialSavingsNZD: Number(parsed.potentialSavingsNZD) || 0,
  };
}
