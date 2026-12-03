/**
 * Shared Chart.js registration, dark-emerald color palette, and tooltip formatters.
 *
 * Connected to:
 * - Used by chart components/views (`ReportsView.vue`, `BusinessReportsView.vue`,
 *   `DashboardView.vue`) to keep chart styling and currency tooltips consistent.
 */
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  BarElement,
  BarController,
  LineElement,
  LineController,
  PointElement,
  ArcElement,
  DoughnutController,
  CategoryScale,
  LinearScale,
  Filler,
  type ChartType,
  type TooltipItem,
} from "chart.js";

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  BarElement,
  BarController,
  LineElement,
  LineController,
  PointElement,
  ArcElement,
  DoughnutController,
  CategoryScale,
  LinearScale,
  Filler,
);

export const CHART_PALETTE = {
  accent: "#38e2ab",
  accentSoft: "rgba(56, 226, 171, 0.22)",
  green: "#2ac294",
  greenSoft: "rgba(42, 194, 148, 0.26)",
  muted: "#8ea399",
  mutedBar: "rgba(142, 163, 153, 0.55)",
  mutedBarHover: "rgba(142, 163, 153, 0.85)",
  info: "#38bdf8",
  infoSoft: "rgba(56, 189, 248, 0.22)",
  danger: "#ef5350",
  dangerSoft: "rgba(239, 83, 80, 0.28)",
  warning: "#f59e0b",
  warningSoft: "rgba(245, 158, 11, 0.26)",
  grid: "rgba(255, 255, 255, 0.08)",
  text: "#e2ede8",
  tooltipBg: "rgba(12, 24, 20, 0.96)",
  tooltipBorder: "rgba(255, 255, 255, 0.14)",
} as const;

export function baseTooltipOptions<TType extends ChartType = "bar">(
  formatCents: (cents: number) => string,
  valueUnit: "dollars" | "cents" = "dollars",
) {
  return {
    backgroundColor: CHART_PALETTE.tooltipBg,
    titleColor: CHART_PALETTE.text,
    bodyColor: CHART_PALETTE.text,
    borderColor: CHART_PALETTE.tooltipBorder,
    borderWidth: 1,
    padding: 10,
    cornerRadius: 10,
    displayColors: true,
    boxPadding: 5,
    callbacks: {
      label(context: TooltipItem<TType>) {
        const datasetLabel = (context.dataset as { label?: string } | undefined)?.label;
        const label = datasetLabel ? `${datasetLabel}: ` : "";
        const parsed = context.parsed as
          | number
          | { x?: number | null; y?: number | null }
          | null
          | undefined;
        let raw = Number(context.raw ?? 0);
        const isHorizontal = context.chart?.options?.indexAxis === "y";
        if (typeof parsed === "number") {
          raw = parsed;
        } else if (parsed && typeof parsed === "object") {
          const primary = isHorizontal ? parsed.x : parsed.y;
          const fallback = isHorizontal ? parsed.y : parsed.x;
          if (typeof primary === "number") {
            raw = primary;
          } else if (typeof fallback === "number") {
            raw = fallback;
          }
        }
        if (!Number.isFinite(raw)) {
          raw = 0;
        }
        const cents = valueUnit === "dollars" ? Math.round(raw * 100) : Math.round(raw);
        return `${label}${formatCents(cents)}`;
      },
    },
  };
}

export function centsToDollars(cents: number): number {
  return Math.round(cents) / 100;
}
