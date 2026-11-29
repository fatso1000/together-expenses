import type { PurchaseItem, Category } from "@/lib/types";
import type { ReceiptSuggestion } from "@/lib/receipt";
import { parseMoney, today } from "@/lib/finance";
import { normalizeUnit } from "@/lib/products";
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today()) {
    date = today();
  }

  let totalAmount = 0;
  const rawTotal = parsed.total ?? parsed.amount;
  if (rawTotal !== undefined) {
    try {
      totalAmount = typeof rawTotal === "number" ? Math.round(rawTotal * 100) : parseMoney(String(rawTotal));
    } catch {
      totalAmount = 0;
    }
  }

  const items: PurchaseItem[] = [];
  if (Array.isArray(parsed.items)) {
    for (const rawItem of parsed.items) {
      const title = (rawItem.title || rawItem.name || "").trim();
      if (!title) continue;

      let unitPrice = 0;
      const rawPrice = rawItem.unitPrice ?? rawItem.price;
      if (rawPrice !== undefined) {
        try {
          unitPrice = typeof rawPrice === "number" ? Math.round(rawPrice * 100) : parseMoney(String(rawPrice));
        } catch {
          unitPrice = 0;
        }
      }

      let quantity = Number(rawItem.quantity) || 1;
      if (quantity <= 0) quantity = 1;

      let discount = 0;
      if (rawItem.discount) {
        try {
          discount = typeof rawItem.discount === "number" ? Math.round(rawItem.discount * 100) : parseMoney(String(rawItem.discount));
        } catch {
          discount = 0;
        }
      }

      items.push({
        id: crypto.randomUUID(),
        title,
        unitPrice,
        quantity,
        discount,
        unit: normalizeUnit(rawItem.unit),
        size: Number(rawItem.size) || 1,
      });
    }
  }

  // If total wasn't parsed but items exist, compute total from items
  if (totalAmount <= 0 && items.length > 0) {
    totalAmount = items.reduce((sum, item) => sum + item.unitPrice * item.quantity - (item.discount || 0), 0);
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
