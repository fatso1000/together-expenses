/**
 * AI-driven report section prioritization, alert normalization, and executive summary
 * generation for the Reports view.
 *
 * Connected to:
 * - Called by `src/views/ReportsView.vue` using digests computed from `src/lib/finance.ts`.
 * - Delegates model calls to `generateAiJson` in `src/lib/ai-provider.ts`.
 * - Covered by `tests/period-savings-and-reports.test.ts`.
 */
import { generateAiJson, isAiConfigured } from "@/lib/ai-provider";

export type ReportSectionId =
  | "summary_kpis"
  | "spending_vs_savings"
  | "spend_trajectory"
  | "category_breakdown"
  | "budget_variance"
  | "account_cashflow"
  | "initial_capital";

export const DEFAULT_REPORT_SECTION_ORDER: readonly ReportSectionId[] = [
  "summary_kpis",
  "spending_vs_savings",
  "spend_trajectory",
  "category_breakdown",
  "budget_variance",
  "account_cashflow",
  "initial_capital",
] as const;

export type AiAlertSeverity = "info" | "success" | "warn" | "danger";

export interface AiReportAlert {
  id: string;
  severity: AiAlertSeverity;
  title: string;
  message: string;
  metric?: string;
  relatedSection?: ReportSectionId;
}

export interface AiSectionAnnotation {
  highlight: "none" | AiAlertSeverity;
  badge?: string;
  message: string;
}

export interface AiReportLayoutPlan {
  headline: string;
  summary: string;
  overallStatus: "on_track" | "caution" | "critical";
  sectionOrder: ReportSectionId[];
  globalAlerts: AiReportAlert[];
  sectionAnnotations: Partial<Record<ReportSectionId, AiSectionAnnotation>>;
  recommendations: string[];
}

export interface ReportDigestForAi {
  periodMode: "week" | "month" | "year" | "all" | "custom";
  periodLabel: string;
  daysCount: number;
  transactionCount: number;
  totalSpentNZD: number;
  dailyAverageSpendNZD: number;
  recordedSavingsNZD: number;
  savingsDepositsCount: number;
  netCashflowNZD: number;
  estimatedIncomeNZD: number;
  savingsRatePercent: number | null;
  spentDeltaPercentVsPrevious: number | null;
  savingsDeltaPercentVsPrevious: number | null;
  topCategories: Array<{ category: string; amountNZD: number; percent: number }>;
  budgetOverruns: Array<{ category: string; spentNZD: number; limitNZD: number; overByNZD: number }>;
  largestTransaction: { merchant: string; amountNZD: number; category: string; date: string } | null;
  globalSpentNZD: number;
  nzSpentNZD: number;
  initialCapitalNZD: number;
}

const VALID_SECTION_IDS = new Set<string>(DEFAULT_REPORT_SECTION_ORDER);
const VALID_SEVERITIES = new Set<string>(["info", "success", "warn", "danger"]);

function isReportSectionId(value: unknown): value is ReportSectionId {
  return typeof value === "string" && VALID_SECTION_IDS.has(value);
}

function normalizeSeverity(value: unknown): AiAlertSeverity {
  return typeof value === "string" && VALID_SEVERITIES.has(value)
    ? (value as AiAlertSeverity)
    : "info";
}

export function normalizeAiReportPlan(
  raw: Record<string, unknown>,
  availableSections: readonly ReportSectionId[] = DEFAULT_REPORT_SECTION_ORDER,
): AiReportLayoutPlan {
  const allowedSet = new Set<ReportSectionId>(availableSections);

  const rawOrder = Array.isArray(raw.sectionOrder) ? raw.sectionOrder : [];
  const ordered: ReportSectionId[] = [];
  for (const candidate of rawOrder) {
    if (
      isReportSectionId(candidate) &&
      allowedSet.has(candidate) &&
      !ordered.includes(candidate)
    ) {
      ordered.push(candidate);
    }
  }
  for (const section of availableSections) {
    if (!ordered.includes(section)) {
      ordered.push(section);
    }
  }

  const rawAlerts = Array.isArray(raw.globalAlerts) ? raw.globalAlerts : [];
  const globalAlerts: AiReportAlert[] = rawAlerts
    .slice(0, 5)
    .map((item, idx) => {
      const obj = (typeof item === "object" && item !== null ? item : {}) as Record<
        string,
        unknown
      >;
      const title =
        typeof obj.title === "string" && obj.title.trim()
          ? obj.title.trim()
          : "Spending Insight";
      const message =
        typeof obj.message === "string" && obj.message.trim()
          ? obj.message.trim()
          : "";
      if (!message) return null;

      return {
        id:
          typeof obj.id === "string" && obj.id.trim()
            ? obj.id.trim()
            : `alert-${idx + 1}`,
        severity: normalizeSeverity(obj.severity),
        title,
        message,
        ...(typeof obj.metric === "string" && obj.metric.trim()
          ? { metric: obj.metric.trim() }
          : {}),
        ...(isReportSectionId(obj.relatedSection) && allowedSet.has(obj.relatedSection)
          ? { relatedSection: obj.relatedSection }
          : {}),
      };
    })
    .filter((a): a is AiReportAlert => a !== null);

  const sectionAnnotations: Partial<Record<ReportSectionId, AiSectionAnnotation>> = {};
  const rawAnnotations =
    typeof raw.sectionAnnotations === "object" && raw.sectionAnnotations !== null
      ? (raw.sectionAnnotations as Record<string, unknown>)
      : {};

  for (const [key, value] of Object.entries(rawAnnotations)) {
    if (!isReportSectionId(key) || !allowedSet.has(key)) continue;
    if (typeof value !== "object" || value === null) continue;
    const obj = value as Record<string, unknown>;
    const message = typeof obj.message === "string" ? obj.message.trim() : "";
    if (!message) continue;

    const highlight =
      obj.highlight === "none"
        ? "none"
        : normalizeSeverity(obj.highlight);

    sectionAnnotations[key] = {
      highlight,
      ...(typeof obj.badge === "string" && obj.badge.trim()
        ? { badge: obj.badge.trim().slice(0, 32) }
        : {}),
      message,
    };
  }

  const overallStatus: AiReportLayoutPlan["overallStatus"] =
    raw.overallStatus === "critical" ||
    raw.overallStatus === "caution" ||
    raw.overallStatus === "on_track"
      ? raw.overallStatus
      : "on_track";

  const recommendations = Array.isArray(raw.recommendations)
    ? raw.recommendations
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 4)
    : [];

  return {
    headline:
      typeof raw.headline === "string" && raw.headline.trim()
        ? raw.headline.trim()
        : "AI Spending & Savings Briefing",
    summary:
      typeof raw.summary === "string" && raw.summary.trim()
        ? raw.summary.trim()
        : "Sections have been prioritized based on your spending velocity, savings rate, and budget variance.",
    overallStatus,
    sectionOrder: ordered,
    globalAlerts,
    sectionAnnotations,
    recommendations,
  };
}

export async function analyzeReportWithAi(
  digest: ReportDigestForAi,
  availableSections: readonly ReportSectionId[],
  signal?: AbortSignal,
): Promise<AiReportLayoutPlan> {
  if (!isAiConfigured()) {
    throw new Error(
      "Configure an AI provider (Ollama, Gemini, Claude, or OpenAI) in Settings → AI Settings to reorganize reports with AI.",
    );
  }

  const systemPrompt = `You are the AI Money Advisor inside the Together Expenses app.
You are given a structured financial report digest for a specific timeframe and the list of available report section IDs.
Your job is to:
1. Reorder the report sections so the most urgent, high-impact, or noteworthy insights appear FIRST.
   - Example: If budget categories are overrun, put "budget_variance" near the top.
   - Example: If spending spiked or savings dropped sharply vs the previous period, prioritize "spending_vs_savings" or "spend_trajectory".
   - Example: If one category dominates (>40% of spend), prioritize "category_breakdown".
2. Generate 2–4 concise, specific global alerts (warnings, danger alerts, or positive trend celebrations) with concrete numbers from the data.
3. Add a brief contextual annotation message (1–2 sentences) for the most relevant sections explaining what the user should pay attention to.
4. Provide 2–3 practical recommendations.

Available section IDs for this report: ${JSON.stringify(availableSections)}

Respond ONLY with valid JSON matching this exact schema:
{
  "headline": "Short 4-8 word executive headline",
  "summary": "1-2 sentence overview of spending, savings, and trend for this period",
  "overallStatus": "on_track" | "caution" | "critical",
  "sectionOrder": ["section_id_1", "section_id_2", ...],
  "globalAlerts": [
    {
      "id": "unique-slug",
      "severity": "danger" | "warn" | "success" | "info",
      "title": "Short alert title",
      "message": "1 sentence concrete finding using actual NZD numbers or percentages",
      "metric": "optional short pill e.g. +24% vs prior",
      "relatedSection": "one of the available section IDs"
    }
  ],
  "sectionAnnotations": {
    "section_id": {
      "highlight": "none" | "info" | "success" | "warn" | "danger",
      "badge": "optional 2-3 word label e.g. #1 Priority or Over Budget",
      "message": "1-2 sentence contextual insight specific to this chart/section"
    }
  },
  "recommendations": ["Concrete action 1", "Concrete action 2"]
}

All dollar values in the input are in NZD. Do not include markdown backticks or commentary outside JSON.`;

  const raw = await generateAiJson<Record<string, unknown>>({
    systemPrompt,
    userPrompt: `Financial Report Digest:\n${JSON.stringify(digest, null, 2)}`,
    temperature: 0.25,
    maxTokens: 1200,
    signal,
  });

  return normalizeAiReportPlan(raw, availableSections);
}
