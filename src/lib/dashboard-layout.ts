/**
 * Dashboard widget metadata/order normalization (Personal & Business) and background
 * gradient presets that emit the adaptive CSS surface tokens used by PrimeVue.
 *
 * Connected to:
 * - Consumed by `src/stores/ui-prefs.ts`, `src/App.vue`, and `DashboardView.vue`.
 * - Generated `--surface*` / `--input-bg` variables feed `src/theme/preset.ts` and `src/style.css`.
 * - Covered by `tests/dashboard-layout.test.ts`.
 */
import type { AppMode } from "@/lib/types";

export type PersonalWidgetId =
  | "quick_actions"
  | "safe_to_spend"
  | "weekly_limit"
  | "accounts_overview"
  | "frequent_payments"
  | "ai_advisor"
  | "monthly_summary"
  | "recent_expenses"
  | "category_breakdown"
  | "weekly_spending";

export type BusinessWidgetId =
  | "biz_quick_actions"
  | "biz_today_sales"
  | "biz_profit_summary"
  | "biz_accounts"
  | "biz_gst_reserve"
  | "biz_low_stock"
  | "biz_unpaid_tabs"
  | "biz_recent_sales"
  | "biz_overhead";

export type DashboardWidgetId = PersonalWidgetId | BusinessWidgetId;

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  labelKey: string;
  descKey: string;
  previewType:
    | "actions"
    | "gauge"
    | "accounts"
    | "bills"
    | "advisor"
    | "kpis"
    | "list"
    | "categories"
    | "bars";
}

export const DASHBOARD_WIDGETS: readonly DashboardWidgetMeta[] = [
  {
    id: "quick_actions",
    labelKey: "customizer.widgets.quick_actions",
    descKey: "customizer.widgetDescs.quick_actions",
    previewType: "actions",
  },
  {
    id: "safe_to_spend",
    labelKey: "customizer.widgets.safe_to_spend",
    descKey: "customizer.widgetDescs.safe_to_spend",
    previewType: "kpis",
  },
  {
    id: "weekly_limit",
    labelKey: "customizer.widgets.weekly_limit",
    descKey: "customizer.widgetDescs.weekly_limit",
    previewType: "gauge",
  },
  {
    id: "accounts_overview",
    labelKey: "customizer.widgets.accounts_overview",
    descKey: "customizer.widgetDescs.accounts_overview",
    previewType: "accounts",
  },
  {
    id: "frequent_payments",
    labelKey: "customizer.widgets.frequent_payments",
    descKey: "customizer.widgetDescs.frequent_payments",
    previewType: "bills",
  },
  {
    id: "ai_advisor",
    labelKey: "customizer.widgets.ai_advisor",
    descKey: "customizer.widgetDescs.ai_advisor",
    previewType: "advisor",
  },
  {
    id: "monthly_summary",
    labelKey: "customizer.widgets.monthly_summary",
    descKey: "customizer.widgetDescs.monthly_summary",
    previewType: "kpis",
  },
  {
    id: "recent_expenses",
    labelKey: "customizer.widgets.recent_expenses",
    descKey: "customizer.widgetDescs.recent_expenses",
    previewType: "list",
  },
  {
    id: "category_breakdown",
    labelKey: "customizer.widgets.category_breakdown",
    descKey: "customizer.widgetDescs.category_breakdown",
    previewType: "categories",
  },
  {
    id: "weekly_spending",
    labelKey: "customizer.widgets.weekly_spending",
    descKey: "customizer.widgetDescs.weekly_spending",
    previewType: "bars",
  },
] as const;

export const BUSINESS_DASHBOARD_WIDGETS: readonly DashboardWidgetMeta[] = [
  {
    id: "biz_quick_actions",
    labelKey: "customizer.widgets.biz_quick_actions",
    descKey: "customizer.widgetDescs.biz_quick_actions",
    previewType: "actions",
  },
  {
    id: "biz_today_sales",
    labelKey: "customizer.widgets.biz_today_sales",
    descKey: "customizer.widgetDescs.biz_today_sales",
    previewType: "kpis",
  },
  {
    id: "biz_profit_summary",
    labelKey: "customizer.widgets.biz_profit_summary",
    descKey: "customizer.widgetDescs.biz_profit_summary",
    previewType: "bars",
  },
  {
    id: "biz_accounts",
    labelKey: "customizer.widgets.biz_accounts",
    descKey: "customizer.widgetDescs.biz_accounts",
    previewType: "accounts",
  },
  {
    id: "biz_gst_reserve",
    labelKey: "customizer.widgets.biz_gst_reserve",
    descKey: "customizer.widgetDescs.biz_gst_reserve",
    previewType: "gauge",
  },
  {
    id: "biz_low_stock",
    labelKey: "customizer.widgets.biz_low_stock",
    descKey: "customizer.widgetDescs.biz_low_stock",
    previewType: "list",
  },
  {
    id: "biz_unpaid_tabs",
    labelKey: "customizer.widgets.biz_unpaid_tabs",
    descKey: "customizer.widgetDescs.biz_unpaid_tabs",
    previewType: "bills",
  },
  {
    id: "biz_recent_sales",
    labelKey: "customizer.widgets.biz_recent_sales",
    descKey: "customizer.widgetDescs.biz_recent_sales",
    previewType: "list",
  },
  {
    id: "biz_overhead",
    labelKey: "customizer.widgets.biz_overhead",
    descKey: "customizer.widgetDescs.biz_overhead",
    previewType: "categories",
  },
] as const;

export const DEFAULT_DASHBOARD_ORDER: readonly DashboardWidgetId[] =
  DASHBOARD_WIDGETS.map((w) => w.id);

export const DEFAULT_BUSINESS_DASHBOARD_ORDER: readonly DashboardWidgetId[] =
  BUSINESS_DASHBOARD_WIDGETS.map((w) => w.id);

export function getDashboardWidgetsForMode(mode: AppMode): readonly DashboardWidgetMeta[] {
  return mode === "business" ? BUSINESS_DASHBOARD_WIDGETS : DASHBOARD_WIDGETS;
}

export function getDefaultOrderForMode(mode: AppMode): readonly DashboardWidgetId[] {
  return mode === "business"
    ? DEFAULT_BUSINESS_DASHBOARD_ORDER
    : DEFAULT_DASHBOARD_ORDER;
}

const VALID_WIDGET_IDS = new Set<string>([
  ...DEFAULT_DASHBOARD_ORDER,
  ...DEFAULT_BUSINESS_DASHBOARD_ORDER,
]);

export function isDashboardWidgetId(value: unknown): value is DashboardWidgetId {
  return typeof value === "string" && VALID_WIDGET_IDS.has(value);
}

export function normalizeDashboardOrder(
  candidate: unknown,
  mode: AppMode = "personal",
): DashboardWidgetId[] {
  const defaultOrder = getDefaultOrderForMode(mode);
  const allowed = new Set<string>(defaultOrder);
  const list = Array.isArray(candidate) ? candidate : [];
  const next: DashboardWidgetId[] = [];
  for (const item of list) {
    if (
      typeof item === "string" &&
      allowed.has(item) &&
      !next.includes(item as DashboardWidgetId)
    ) {
      next.push(item as DashboardWidgetId);
    }
  }
  for (const fallback of defaultOrder) {
    if (!next.includes(fallback)) {
      next.push(fallback);
    }
  }
  return next;
}

export function normalizeHiddenWidgets(
  candidate: unknown,
  mode: AppMode = "personal",
): DashboardWidgetId[] {
  const defaultOrder = getDefaultOrderForMode(mode);
  const allowed = new Set<string>(defaultOrder);
  const list = Array.isArray(candidate) ? candidate : [];
  const hidden: DashboardWidgetId[] = [];
  for (const item of list) {
    if (
      typeof item === "string" &&
      allowed.has(item) &&
      !hidden.includes(item as DashboardWidgetId)
    ) {
      hidden.push(item as DashboardWidgetId);
    }
  }
  // Always keep at least one widget visible
  if (hidden.length >= defaultOrder.length) {
    return hidden.slice(0, defaultOrder.length - 1);
  }
  return hidden;
}

export function reorderWidgetList(
  list: readonly DashboardWidgetId[],
  fromId: DashboardWidgetId,
  toId: DashboardWidgetId,
): DashboardWidgetId[] {
  if (fromId === toId) return [...list];
  const copy = [...list];
  const fromIdx = copy.indexOf(fromId);
  const toIdx = copy.indexOf(toId);
  if (fromIdx === -1 || toIdx === -1) return copy;
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  return copy;
}

export function moveWidgetByStep(
  list: readonly DashboardWidgetId[],
  widgetId: DashboardWidgetId,
  direction: -1 | 1,
): DashboardWidgetId[] {
  const copy = [...list];
  const idx = copy.indexOf(widgetId);
  if (idx === -1) return copy;
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= copy.length) return copy;
  const [moved] = copy.splice(idx, 1);
  copy.splice(targetIdx, 0, moved);
  return copy;
}

export type BackgroundPresetId =
  | "emerald-forest"
  | "midnight-ocean"
  | "obsidian-violet"
  | "amber-dusk"
  | "aurora-borealis"
  | "carbon-minimal"
  | "crimson-velvet"
  | "deep-space"
  | "custom";

export type GradientDirection = "135deg" | "180deg" | "45deg" | "radial";

export interface CustomGradientConfig {
  startColor: string;
  endColor: string;
  glowColor: string;
  direction: GradientDirection;
  grain: boolean;
}

export interface BackgroundPreset {
  id: Exclude<BackgroundPresetId, "custom">;
  name: string;
  subtitle: string;
  baseColor: string;
  sidebarInsetColor: string;
  swatchGradient: string;
  layers: string[];
}

export const BACKGROUND_PRESETS: readonly BackgroundPreset[] = [
  {
    id: "emerald-forest",
    name: "Emerald Obsidian",
    subtitle: "Signature dark jade & subtle mint glow",
    baseColor: "#1c2220",
    sidebarInsetColor: "#16201d",
    swatchGradient: "linear-gradient(135deg, #28302d 0%, #182420 55%, #102a22 100%)",
    layers: [
      "radial-gradient(circle at 14% 12%, rgba(216, 224, 220, 0.16) 0%, transparent 46%)",
      "radial-gradient(circle at 86% 16%, color-mix(in srgb, var(--accent) 16%, transparent) 0%, transparent 52%)",
      "radial-gradient(circle at 76% 88%, color-mix(in srgb, var(--green) 18%, transparent) 0%, transparent 56%)",
      "radial-gradient(circle at 24% 82%, rgba(164, 176, 170, 0.13) 0%, transparent 50%)",
      "linear-gradient(135deg, #28302d 0%, #1f2724 38%, #182420 72%, #141a18 100%)",
    ],
  },
  {
    id: "midnight-ocean",
    name: "Midnight Ocean",
    subtitle: "Deep fjord slate with cool cyan depth",
    baseColor: "#0e1722",
    sidebarInsetColor: "#0f1c29",
    swatchGradient: "linear-gradient(135deg, #1b2e44 0%, #102033 55%, #09131f 100%)",
    layers: [
      "radial-gradient(circle at 18% 14%, rgba(56, 189, 248, 0.18) 0%, transparent 48%)",
      "radial-gradient(circle at 84% 22%, rgba(45, 212, 191, 0.14) 0%, transparent 50%)",
      "radial-gradient(circle at 70% 88%, rgba(30, 64, 175, 0.22) 0%, transparent 56%)",
      "linear-gradient(135deg, #1a2c42 0%, #112031 45%, #0c1724 78%, #08101a 100%)",
    ],
  },
  {
    id: "obsidian-violet",
    name: "Obsidian Violet",
    subtitle: "Smoky plum twilight with soft indigo bloom",
    baseColor: "#171422",
    sidebarInsetColor: "#191527",
    swatchGradient: "linear-gradient(135deg, #2d2246 0%, #1c162e 55%, #110e1c 100%)",
    layers: [
      "radial-gradient(circle at 16% 16%, rgba(167, 139, 250, 0.2) 0%, transparent 48%)",
      "radial-gradient(circle at 85% 24%, rgba(232, 121, 249, 0.12) 0%, transparent 52%)",
      "radial-gradient(circle at 75% 88%, rgba(56, 226, 171, 0.12) 0%, transparent 52%)",
      "linear-gradient(135deg, #28203c 0%, #1b162b 45%, #141122 78%, #0f0d19 100%)",
    ],
  },
  {
    id: "aurora-borealis",
    name: "Aurora Borealis",
    subtitle: "Northern emerald & arctic teal ribbons",
    baseColor: "#0e1d1d",
    sidebarInsetColor: "#102323",
    swatchGradient: "linear-gradient(135deg, #13403c 0%, #112838 55%, #0a141c 100%)",
    layers: [
      "radial-gradient(circle at 20% 10%, rgba(56, 226, 171, 0.22) 0%, transparent 48%)",
      "radial-gradient(circle at 82% 20%, rgba(56, 189, 248, 0.2) 0%, transparent 50%)",
      "radial-gradient(circle at 50% 90%, rgba(129, 140, 248, 0.16) 0%, transparent 55%)",
      "linear-gradient(145deg, #163331 0%, #11252e 45%, #0e1b26 78%, #09121a 100%)",
    ],
  },
  {
    id: "amber-dusk",
    name: "Amber Dusk",
    subtitle: "Warm espresso bronze with subtle gold",
    baseColor: "#1e1814",
    sidebarInsetColor: "#201914",
    swatchGradient: "linear-gradient(135deg, #3c2b1e 0%, #241b15 55%, #15100d 100%)",
    layers: [
      "radial-gradient(circle at 18% 14%, rgba(245, 158, 11, 0.18) 0%, transparent 48%)",
      "radial-gradient(circle at 82% 84%, rgba(217, 119, 6, 0.16) 0%, transparent 54%)",
      "radial-gradient(circle at 80% 18%, rgba(251, 191, 36, 0.1) 0%, transparent 46%)",
      "linear-gradient(135deg, #32251c 0%, #231b15 45%, #1a1410 78%, #120e0c 100%)",
    ],
  },
  {
    id: "crimson-velvet",
    name: "Crimson Velvet",
    subtitle: "Deep burgundy charcoal with rose shimmer",
    baseColor: "#1d1318",
    sidebarInsetColor: "#21151b",
    swatchGradient: "linear-gradient(135deg, #3f1c2b 0%, #25131c 55%, #150b10 100%)",
    layers: [
      "radial-gradient(circle at 16% 18%, rgba(244, 63, 94, 0.17) 0%, transparent 48%)",
      "radial-gradient(circle at 82% 80%, rgba(190, 24, 93, 0.18) 0%, transparent 54%)",
      "radial-gradient(circle at 80% 14%, rgba(251, 113, 133, 0.1) 0%, transparent 44%)",
      "linear-gradient(135deg, #331924 0%, #22131a 46%, #180e13 78%, #110a0d 100%)",
    ],
  },
  {
    id: "deep-space",
    name: "Deep Space",
    subtitle: "Near-black cosmos with faint silver nebula",
    baseColor: "#0c0f14",
    sidebarInsetColor: "#10141b",
    swatchGradient: "linear-gradient(135deg, #1c2432 0%, #10151f 55%, #070a0f 100%)",
    layers: [
      "radial-gradient(circle at 22% 16%, rgba(148, 163, 184, 0.14) 0%, transparent 48%)",
      "radial-gradient(circle at 78% 82%, rgba(56, 226, 171, 0.12) 0%, transparent 52%)",
      "linear-gradient(135deg, #18202c 0%, #10151e 48%, #0b0f16 80%, #070a0f 100%)",
    ],
  },
  {
    id: "carbon-minimal",
    name: "Carbon Minimal",
    subtitle: "Monochrome matte graphite for pure focus",
    baseColor: "#141617",
    sidebarInsetColor: "#16181a",
    swatchGradient: "linear-gradient(135deg, #282b2e 0%, #1b1d1f 55%, #111214 100%)",
    layers: [
      "radial-gradient(circle at 16% 14%, rgba(255, 255, 255, 0.08) 0%, transparent 48%)",
      "linear-gradient(135deg, #242729 0%, #1a1c1e 45%, #141618 78%, #0f1112 100%)",
    ],
  },
] as const;

export const DEFAULT_CUSTOM_GRADIENT: CustomGradientConfig = {
  startColor: "#1b3330",
  endColor: "#0e151a",
  glowColor: "#38e2ab",
  direction: "135deg",
  grain: true,
};

export function normalizeHexColor(value: string, fallback: string): string {
  const cleaned = value.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  return fallback;
}

export function hexToRgba(hex: string, alpha: number): string {
  const safe = normalizeHexColor(hex, "#38e2ab").slice(1);
  const r = parseInt(safe.slice(0, 2), 16);
  const g = parseInt(safe.slice(2, 4), 16);
  const b = parseInt(safe.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function buildAdaptiveSurfaceTokens(
  baseColor: string,
  insetColor: string,
): Record<string, string> {
  return {
    "--surface": `color-mix(in srgb, ${insetColor} 64%, transparent)`,
    "--surface-card": `color-mix(in srgb, ${baseColor} 54%, rgba(255, 255, 255, 0.05))`,
    "--surface-card-hover": `color-mix(in srgb, ${baseColor} 60%, rgba(255, 255, 255, 0.09))`,
    "--surface-drawer": `color-mix(in srgb, ${insetColor} 94%, #060908)`,
    "--surface-drawer-border": "rgba(255, 255, 255, 0.14)",
    "--input-bg": `color-mix(in srgb, ${insetColor} 76%, rgba(0, 0, 0, 0.24))`,
    "--pill-bg": `color-mix(in srgb, ${baseColor} 68%, rgba(255, 255, 255, 0.08))`,
    "--app-workspace-bg": `color-mix(in srgb, ${insetColor} 44%, transparent)`,
    "--app-header-bg": `color-mix(in srgb, ${insetColor} 84%, transparent)`,
  };
}

export function buildAppBackgroundStyle(
  presetId: BackgroundPresetId,
  custom: CustomGradientConfig,
  grainSvgDataUri: string,
): Record<string, string> {
  if (presetId === "custom") {
    const start = normalizeHexColor(custom.startColor, DEFAULT_CUSTOM_GRADIENT.startColor);
    const end = normalizeHexColor(custom.endColor, DEFAULT_CUSTOM_GRADIENT.endColor);
    const glow = normalizeHexColor(custom.glowColor, DEFAULT_CUSTOM_GRADIENT.glowColor);

    const baseGradient =
      custom.direction === "radial"
        ? `radial-gradient(circle at 25% 20%, ${start} 0%, ${end} 100%)`
        : `linear-gradient(${custom.direction}, ${start} 0%, ${end} 100%)`;

    const layers: string[] = [];
    const repeats: string[] = [];
    const sizes: string[] = [];

    if (custom.grain) {
      layers.push(`url("${grainSvgDataUri}")`);
      repeats.push("repeat");
      sizes.push("160px 160px");
    }

    layers.push(
      `radial-gradient(circle at 82% 18%, ${hexToRgba(glow, 0.2)} 0%, transparent 52%)`,
      `radial-gradient(circle at 22% 84%, ${hexToRgba(glow, 0.14)} 0%, transparent 54%)`,
      baseGradient,
    );
    repeats.push("no-repeat", "no-repeat", "no-repeat");
    sizes.push("100% 100%", "100% 100%", "100% 100%");

    return {
      ...buildAdaptiveSurfaceTokens(start, end),
      "--p-sidebar-layout-background": "transparent",
      "--p-sidebar-main-inset-background": end,
      backgroundColor: end,
      backgroundImage: layers.join(", "),
      backgroundRepeat: repeats.join(", "),
      backgroundSize: sizes.join(", "),
    };
  }

  const preset =
    BACKGROUND_PRESETS.find((item) => item.id === presetId) ?? BACKGROUND_PRESETS[0];

  const layers = [`url("${grainSvgDataUri}")`, ...preset.layers];
  const repeats = ["repeat", ...preset.layers.map(() => "no-repeat")];
  const sizes = ["160px 160px", ...preset.layers.map(() => "100% 100%")];

  return {
    ...buildAdaptiveSurfaceTokens(preset.baseColor, preset.sidebarInsetColor),
    "--p-sidebar-layout-background": "transparent",
    "--p-sidebar-main-inset-background": preset.sidebarInsetColor,
    backgroundColor: preset.baseColor,
    backgroundImage: layers.join(", "),
    backgroundRepeat: repeats.join(", "),
    backgroundSize: sizes.join(", "),
  };
}
