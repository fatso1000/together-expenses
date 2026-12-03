<template>
  <aside
    class="rounded-2xl border border-white/15 bg-[var(--surface)]/80 backdrop-blur-xl p-5 sm:p-6 shadow-2xl space-y-5"
    aria-label="Product interface preview"
  >
    <!-- Header row -->
    <div class="flex items-start justify-between gap-3 pb-4 border-b border-white/8">
      <div class="space-y-1 min-w-0">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("intro.previewEyebrow") }}
        </span>
        <div class="flex items-baseline gap-2.5 flex-wrap">
          <strong
            class="block text-3xl sm:text-4xl font-bold font-heading tabular-nums tracking-tight text-text transition-colors duration-300"
            :class="{ 'text-warning': isTightPace }"
          >
            {{ formatDollars(displayedRemainingCents) }}
          </strong>
          <Transition name="preview-delta">
            <span
              v-if="activeDelta"
              :key="activeDelta.key"
              class="text-xs font-semibold font-heading tabular-nums text-danger/90"
            >
              -{{ formatDollars(activeDelta.amountCents) }}
            </span>
          </Transition>
        </div>
        <span class="block text-xs text-muted tabular-nums">
          {{ t("intro.previewAllowanceDynamic", { daily: formatDollars(displayedDailyCents) }) }}
        </span>
      </div>

      <div class="text-right space-y-0.5 shrink-0">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("intro.previewCycleLabel") }}
        </span>
        <Transition name="preview-fade" mode="out-in">
          <strong
            :key="cycleStatusText"
            class="block text-sm font-semibold tabular-nums transition-colors duration-300"
            :class="isTightPace ? 'text-warning' : 'text-accent'"
          >
            {{ cycleStatusText }}
          </strong>
        </Transition>
      </div>
    </div>

    <!-- Weekly pacing bar -->
    <div class="space-y-2">
      <div class="flex items-center justify-between text-xs tabular-nums">
        <span class="text-muted">{{ t("intro.previewWeeklyBudget") }}</span>
        <strong class="font-semibold text-text">
          {{ formatDollars(displayedSpentCents) }} / {{ formatDollars(WEEKLY_BUDGET_CENTS) }}
        </strong>
      </div>
      <ProgressBar
        :value="progressPercent"
        :showValue="false"
        class="h-2! preview-progress"
        :class="isTightPace ? 'pb-warn' : 'pb-success'"
      />
    </div>

    <!-- Recent entries list -->
    <div class="space-y-2">
      <div class="flex items-center justify-between gap-2">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("intro.previewRecentLabel") }}
        </span>
        <span class="inline-flex items-center gap-1.5 text-[11px] text-muted tabular-nums">
          <span
            class="w-1.5 h-1.5 rounded-full bg-accent preview-live-dot"
            aria-hidden="true"
          />
          {{ t("intro.previewLoggedCount", { count: loggedCount, total: PREVIEW_EXPENSES.length }) }}
        </span>
      </div>

      <div class="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-card)] min-h-[168px]">
        <Transition name="preview-fade" mode="out-in">
          <TransitionGroup
            :key="cycleEpoch"
            name="preview-expense"
            tag="div"
            class="relative"
          >
            <div
              v-for="(row, index) in visibleEntries"
              :key="row.id"
              class="preview-expense-row flex items-center justify-between gap-3 px-3.5 h-[56px] border-b border-white/8 last:border-b-0"
              :class="{ 'preview-expense-row--latest': index === 0 && hasAnimatedStep }"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <span
                  class="w-2 h-2 rounded-full shrink-0"
                  :style="{ backgroundColor: row.color }"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <strong class="block text-xs font-semibold text-text truncate">
                    {{ row.merchant }}
                  </strong>
                  <span class="block text-[11px] text-muted truncate">
                    {{ t(row.metaKey) }}
                  </span>
                </div>
              </div>
              <strong class="text-xs font-semibold font-heading tabular-nums text-text shrink-0">
                {{ formatDollars(row.amountCents) }}
              </strong>
            </div>
          </TransitionGroup>
        </Transition>
      </div>
    </div>

    <!-- AI Advisor note -->
    <div
      class="rounded-xl border p-3.5 flex items-start gap-3 transition-colors duration-300"
      :class="
        isTightPace
          ? 'border-[var(--warning-border)] bg-[var(--warning-bg)]/45'
          : 'border-[var(--success-border)] bg-[var(--success-bg)]/50'
      "
    >
      <div
        class="w-8 h-8 rounded-lg bg-black/25 border border-white/10 flex items-center justify-center shrink-0 transition-colors duration-300"
        :class="isTightPace ? 'text-warning' : 'text-accent'"
      >
        <Sparkles :size="15" />
      </div>
      <div class="space-y-0.5 min-w-0 flex-1">
        <span
          class="block text-[11px] font-semibold uppercase tracking-wider transition-colors duration-300"
          :class="isTightPace ? 'text-warning' : 'text-accent'"
        >
          {{ t("intro.previewAiLabel") }}
        </span>
        <Transition name="preview-fade" mode="out-in">
          <p :key="aiInsightStage" class="text-xs text-text m-0 leading-relaxed min-h-[2.5rem]">
            {{ aiInsightText }}
          </p>
        </Transition>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
/**
 * Animated weekly budget pacing card rendered in the right column of `ProductIntroLanding.vue`'s hero section.
 * Steps through sample NZ expenses on a timer and tweens remaining budget, daily allowance, and AI advisor notes.
 * Connects only to `useI18n` (`src/lib/i18n.ts`) and PrimeVue `ProgressBar` (no store mutations).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Sparkles } from "lucide-vue-next";
import ProgressBar from "primevue/progressbar";
import { useI18n } from "@/lib/i18n";

// --- Types & Sample Preview Fixtures ---
interface PreviewExpense {
  id: string;
  merchant: string;
  metaKey: string;
  amountCents: number;
  color: string;
  daysLeft: number;
}

interface ActiveDelta {
  key: number;
  amountCents: number;
}

const WEEKLY_BUDGET_CENTS = 65000;
const INITIAL_LOGGED_COUNT = 3;
const VISIBLE_ROW_COUNT = 3;
const STEP_INTERVAL_MS = 2000;
const TWEEN_DURATION_MS = 520;
const DELTA_DISPLAY_MS = 1400;

const PREVIEW_EXPENSES: readonly PreviewExpense[] = [
  {
    id: "bills-mercury",
    merchant: "Mercury Power",
    metaKey: "intro.previewRow3Meta",
    amountCents: 8500,
    color: "#b49c4c",
    daysLeft: 6,
  },
  {
    id: "fuel-z",
    merchant: "Z Energy",
    metaKey: "intro.previewRow2Meta",
    amountCents: 6240,
    color: "#6b8caf",
    daysLeft: 5,
  },
  {
    id: "groceries-paknsave",
    merchant: "PAK'nSAVE",
    metaKey: "intro.previewRow1Meta",
    amountCents: 8420,
    color: "#87ae69",
    daysLeft: 5,
  },
  {
    id: "dining-coffee-supreme",
    merchant: "Coffee Supreme",
    metaKey: "intro.previewRow4Meta",
    amountCents: 1180,
    color: "#b6816b",
    daysLeft: 4,
  },
  {
    id: "groceries-woolworths",
    merchant: "Woolworths NZ",
    metaKey: "intro.previewRow5Meta",
    amountCents: 5460,
    color: "#87ae69",
    daysLeft: 4,
  },
  {
    id: "bills-spark",
    merchant: "Spark Mobile",
    metaKey: "intro.previewRow6Meta",
    amountCents: 4500,
    color: "#b49c4c",
    daysLeft: 3,
  },
  {
    id: "shopping-chemist",
    merchant: "Chemist Warehouse",
    metaKey: "intro.previewRow7Meta",
    amountCents: 3290,
    color: "#b18b60",
    daysLeft: 3,
  },
  {
    id: "fuel-bp",
    merchant: "BP Connect",
    metaKey: "intro.previewRow8Meta",
    amountCents: 5850,
    color: "#6b8caf",
    daysLeft: 2,
  },
  {
    id: "groceries-newworld",
    merchant: "New World",
    metaKey: "intro.previewRow9Meta",
    amountCents: 7640,
    color: "#87ae69",
    daysLeft: 2,
  },
  {
    id: "dining-burgerfuel",
    merchant: "BurgerFuel",
    metaKey: "intro.previewRow10Meta",
    amountCents: 3850,
    color: "#b6816b",
    daysLeft: 1,
  },
];

// --- Local Animation State & Derived Metrics ---
const { t } = useI18n();

const loggedCount = ref(INITIAL_LOGGED_COUNT);
const cycleEpoch = ref(0);
const hasAnimatedStep = ref(false);
const activeDelta = ref<ActiveDelta | null>(null);

const loggedExpenses = computed(() => PREVIEW_EXPENSES.slice(0, loggedCount.value));

const visibleEntries = computed(() =>
  loggedExpenses.value.slice(-VISIBLE_ROW_COUNT).reverse(),
);

const spentCents = computed(() =>
  loggedExpenses.value.reduce((sum, item) => sum + item.amountCents, 0),
);

const remainingCents = computed(() =>
  Math.max(0, WEEKLY_BUDGET_CENTS - spentCents.value),
);

const daysLeft = computed(
  () => loggedExpenses.value[loggedExpenses.value.length - 1]?.daysLeft ?? 6,
);

const dailyAllowanceCents = computed(() =>
  Math.round(remainingCents.value / Math.max(1, daysLeft.value)),
);

const progressPercent = computed(() =>
  Math.min(100, Math.round((spentCents.value / WEEKLY_BUDGET_CENTS) * 100)),
);

const isTightPace = computed(() => progressPercent.value >= 75);

const cycleStatusText = computed(() => {
  const days = daysLeft.value;
  if (isTightPace.value) {
    return days === 1
      ? t("intro.previewCycleTightOne")
      : t("intro.previewCycleTight", { days });
  }
  return days === 1
    ? t("intro.previewCycleOnPaceOne")
    : t("intro.previewCycleOnPace", { days });
});

type InsightStage = "start" | "early" | "mid" | "tight";

const aiInsightStage = computed<InsightStage>(() => {
  if (loggedCount.value <= 2) return "start";
  if (loggedCount.value <= 4) return "early";
  if (loggedCount.value <= 8) return "mid";
  return "tight";
});

const aiInsightText = computed(() => {
  if (aiInsightStage.value === "start") {
    return t("intro.previewAiInsightStart");
  }
  if (aiInsightStage.value === "early") {
    return t("intro.previewAiInsight");
  }
  if (aiInsightStage.value === "mid") {
    return t("intro.previewAiInsightMid", {
      daily: formatDollars(dailyAllowanceCents.value),
    });
  }
  const daysLabel =
    daysLeft.value === 1
      ? t("intro.previewDaysSingular")
      : t("intro.previewDaysPlural", { days: daysLeft.value });

  return t("intro.previewAiInsightTight", {
    percent: progressPercent.value,
    days: daysLabel,
  });
});

// --- RequestAnimationFrame Tweening & Preview Timer Loop ---
// Smoothly tweened display numbers synced via requestAnimationFrame
const displayedRemainingCents = ref(remainingCents.value);
const displayedSpentCents = ref(spentCents.value);
const displayedDailyCents = ref(dailyAllowanceCents.value);

let stepIntervalId: number | null = null;
let deltaTimerId: number | null = null;
let tweenFrameId: number | null = null;
let deltaSequence = 0;

function formatDollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function cancelTween() {
  if (tweenFrameId !== null) {
    window.cancelAnimationFrame(tweenFrameId);
    tweenFrameId = null;
  }
}

function animateMetrics(
  targetRemaining: number,
  targetSpent: number,
  targetDaily: number,
) {
  cancelTween();

  if (typeof window === "undefined") {
    displayedRemainingCents.value = targetRemaining;
    displayedSpentCents.value = targetSpent;
    displayedDailyCents.value = targetDaily;
    return;
  }

  const startRemaining = displayedRemainingCents.value;
  const startSpent = displayedSpentCents.value;
  const startDaily = displayedDailyCents.value;
  const startTime = performance.now();

  const tick = (now: number) => {
    const elapsed = now - startTime;
    const rawProgress = Math.min(1, elapsed / TWEEN_DURATION_MS);
    // Cubic ease-out for smooth number roll without overshooting.
    const eased = 1 - Math.pow(1 - rawProgress, 3);

    displayedRemainingCents.value = Math.round(
      startRemaining + (targetRemaining - startRemaining) * eased,
    );
    displayedSpentCents.value = Math.round(
      startSpent + (targetSpent - startSpent) * eased,
    );
    displayedDailyCents.value = Math.round(
      startDaily + (targetDaily - startDaily) * eased,
    );

    if (rawProgress < 1) {
      tweenFrameId = window.requestAnimationFrame(tick);
    } else {
      tweenFrameId = null;
    }
  };

  tweenFrameId = window.requestAnimationFrame(tick);
}

watch(
  [remainingCents, spentCents, dailyAllowanceCents],
  ([nextRemaining, nextSpent, nextDaily]) => {
    animateMetrics(nextRemaining, nextSpent, nextDaily);
  },
);

function clearDeltaTimer() {
  if (deltaTimerId !== null) {
    window.clearTimeout(deltaTimerId);
    deltaTimerId = null;
  }
}

function showDeductionDelta(amountCents: number) {
  clearDeltaTimer();
  deltaSequence += 1;
  activeDelta.value = { key: deltaSequence, amountCents };
  deltaTimerId = window.setTimeout(() => {
    activeDelta.value = null;
    deltaTimerId = null;
  }, DELTA_DISPLAY_MS);
}

function advancePreviewStep() {
  hasAnimatedStep.value = true;

  if (loggedCount.value >= PREVIEW_EXPENSES.length) {
    clearDeltaTimer();
    activeDelta.value = null;
    cycleEpoch.value += 1;
    loggedCount.value = 1;
    return;
  }

  const nextExpense = PREVIEW_EXPENSES[loggedCount.value];
  loggedCount.value += 1;
  if (nextExpense) {
    showDeductionDelta(nextExpense.amountCents);
  }
}

onMounted(() => {
  if (typeof window === "undefined") return;
  stepIntervalId = window.setInterval(advancePreviewStep, STEP_INTERVAL_MS);
});

onBeforeUnmount(() => {
  if (stepIntervalId !== null) {
    window.clearInterval(stepIntervalId);
    stepIntervalId = null;
  }
  clearDeltaTimer();
  cancelTween();
});
</script>

<style scoped>
.preview-progress :deep(.p-progressbar-value) {
  transition:
    width 520ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 360ms ease;
}

.preview-expense-move,
.preview-expense-enter-active,
.preview-expense-leave-active {
  transition:
    transform 420ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 360ms ease;
}

.preview-expense-enter-from {
  opacity: 0;
  transform: translateY(-12px);
}

.preview-expense-leave-to {
  opacity: 0;
  transform: translateY(12px);
}

.preview-expense-leave-active {
  position: absolute;
  left: 0;
  right: 0;
  width: 100%;
  pointer-events: none;
}

.preview-expense-row--latest {
  animation: preview-row-flash 900ms ease-out;
}

@keyframes preview-row-flash {
  0% {
    background-color: color-mix(in srgb, var(--accent) 18%, transparent);
  }
  100% {
    background-color: transparent;
  }
}

.preview-delta-enter-active {
  transition:
    opacity 220ms ease-out,
    transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

.preview-delta-leave-active {
  transition:
    opacity 320ms ease-in,
    transform 320ms ease-in;
}

.preview-delta-enter-from {
  opacity: 0;
  transform: translateY(5px);
}

.preview-delta-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

.preview-fade-enter-active,
.preview-fade-leave-active {
  transition:
    opacity 260ms ease,
    transform 260ms ease;
}

.preview-fade-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.preview-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.preview-live-dot {
  animation: preview-pulse 2s ease-in-out infinite;
}

@keyframes preview-pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.4;
    transform: scale(0.8);
  }
}
</style>
