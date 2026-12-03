<template>
  <div class="space-y-16 sm:space-y-24">
    <!-- Why Shop Owners Switch: Side-by-Side Comparison -->
    <section
      v-animateonscroll.once="{ enterClass: 'intro-reveal', threshold: [0.08] }"
      class="space-y-6"
    >
      <div class="max-w-2xl space-y-2">
        <h2 class="text-2xl sm:text-4xl font-bold tracking-tight text-text m-0 leading-tight">
          {{ t("intro.compareTitle") }}
        </h2>
        <p class="text-sm sm:text-base text-muted m-0 leading-relaxed">
          {{ t("intro.compareSubtitle") }}
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <!-- Old Stack -->
        <article class="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/75 p-5 sm:p-6 space-y-4">
          <div class="flex items-baseline justify-between gap-3 pb-3 border-b border-white/8">
            <h3 class="text-base sm:text-lg font-bold text-text m-0">
              {{ t("intro.compareOldTitle") }}
            </h3>
            <span class="text-sm font-semibold font-heading tabular-nums text-muted shrink-0">
              {{ t("intro.compareOldPrice") }}
            </span>
          </div>

          <ul class="space-y-2.5 text-sm text-muted m-0 pl-0 list-none">
            <li
              v-for="item in compareOldPoints"
              :key="item"
              class="flex items-start gap-2.5"
            >
              <X :size="16" class="text-danger/80 shrink-0 mt-0.5" />
              <span>{{ t(item) }}</span>
            </li>
          </ul>
        </article>

        <!-- Expenses Local Business -->
        <article class="rounded-2xl border border-accent/60 bg-[var(--success-bg)]/25 p-5 sm:p-6 space-y-4 shadow-md">
          <div class="flex items-baseline justify-between gap-3 pb-3 border-b border-white/10">
            <h3 class="text-base sm:text-lg font-bold text-text m-0">
              {{ t("intro.compareNewTitle") }}
            </h3>
            <strong class="text-sm sm:text-base font-bold font-heading tabular-nums text-accent shrink-0">
              {{ t("intro.compareNewPrice") }}
            </strong>
          </div>

          <ul class="space-y-2.5 text-sm text-text m-0 pl-0 list-none">
            <li
              v-for="item in compareNewPoints"
              :key="item"
              class="flex items-start gap-2.5"
            >
              <Check :size="16" class="text-accent shrink-0 mt-0.5" />
              <span>{{ t(item) }}</span>
            </li>
          </ul>
        </article>
      </div>
    </section>

    <!-- Visual Features Carousel -->
    <section
      id="features"
      v-animateonscroll.once="{ enterClass: 'intro-reveal', threshold: [0.08] }"
      class="space-y-6 scroll-mt-24"
    >
      <div class="max-w-2xl space-y-2">
        <h2 class="text-2xl sm:text-4xl font-bold tracking-tight text-text m-0 leading-tight">
          {{ t("intro.featuresTitle") }}
        </h2>
        <p class="text-sm sm:text-base text-muted m-0 leading-relaxed">
          {{ t("intro.featuresSubtitle") }}
        </p>
      </div>

      <Carousel
        :value="featureCards"
        :numVisible="3"
        :numScroll="1"
        :responsiveOptions="featureResponsiveOptions"
        :circular="true"
        :showIndicators="true"
        :showNavigators="true"
        class="intro-carousel"
      >
        <template #item="{ data }">
          <div class="p-1.5 sm:p-2 h-full">
            <article
              class="h-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden flex flex-col"
            >
              <!-- Crisp Product Mini-Visual Header -->
              <div
                class="h-36 px-4 py-3.5 border-b border-white/8 bg-black/25 flex flex-col justify-center"
              >
                <!-- Visual 1: Counter POS & Cash-Up -->
                <div v-if="data.visual === 'pos'" class="space-y-2">
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="text-muted">EFTPOS · Cash · Tab</span>
                    <span class="text-accent font-semibold tabular-nums">$1,482.50</span>
                  </div>
                  <div class="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
                    <div class="rounded-lg bg-white/5 border border-white/10 p-2 text-center">
                      <span class="block text-muted text-[10px]">Coffee</span>
                      <strong class="text-text">$5.50</strong>
                    </div>
                    <div class="rounded-lg bg-[var(--success-bg)]/45 border border-[var(--success-border)] p-2 text-center">
                      <span class="block text-accent text-[10px]">Pastry</span>
                      <strong class="text-text">$6.80</strong>
                    </div>
                    <div class="rounded-lg bg-white/5 border border-white/10 p-2 text-center">
                      <span class="block text-muted text-[10px]">Beans</span>
                      <strong class="text-text">$19.00</strong>
                    </div>
                  </div>
                </div>

                <!-- Visual 2: Receipt Camera OCR -->
                <div v-else-if="data.visual === 'ocr'" class="space-y-2">
                  <div class="rounded-lg border border-dashed border-accent/60 bg-[var(--success-bg)]/20 p-2.5 space-y-1.5 text-[11px] tabular-nums">
                    <div class="flex items-center justify-between text-accent font-semibold">
                      <span>OCR · 4 items parsed</span>
                      <span>$118.40</span>
                    </div>
                    <div class="flex items-center justify-between text-muted">
                      <span>Anchor Milk 2L × 12</span>
                      <span class="text-text">$46.80</span>
                    </div>
                    <div class="flex items-center justify-between text-muted">
                      <span>Flour 10kg Bag</span>
                      <span class="text-text">$28.60</span>
                    </div>
                  </div>
                </div>

                <!-- Visual 3: Unit-Price Comparison -->
                <div v-else-if="data.visual === 'compare'" class="space-y-1.5 text-xs tabular-nums">
                  <div class="flex items-center justify-between rounded-lg bg-[var(--success-bg)]/35 border border-[var(--success-border)] px-3 py-2">
                    <span class="text-text font-medium">PAK'nSAVE · 1kg</span>
                    <strong class="text-accent font-heading">$14.90 / kg</strong>
                  </div>
                  <div class="flex items-center justify-between rounded-lg bg-white/5 border border-white/8 px-3 py-2">
                    <span class="text-muted">New World · 750g</span>
                    <span class="text-muted font-heading">$18.53 / kg</span>
                  </div>
                </div>

                <!-- Visual 4: Pay-Week Pacing -->
                <div v-else-if="data.visual === 'pacing'" class="space-y-2.5">
                  <div class="flex items-baseline justify-between tabular-nums">
                    <strong class="text-2xl font-bold font-heading text-text">$415.82</strong>
                    <span class="text-[11px] text-accent font-semibold">5 days left</span>
                  </div>
                  <div class="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div class="h-full w-2/5 rounded-full bg-accent" />
                  </div>
                  <div class="flex items-center justify-between text-[11px] text-muted tabular-nums">
                    <span>50 / 30 / 20 plan</span>
                    <span>NZD · USD</span>
                  </div>
                </div>

                <!-- Visual 5: Reports & Roles -->
                <div v-else class="space-y-2">
                  <div class="flex items-end gap-1.5 h-16 pt-2">
                    <span class="flex-1 rounded-t bg-white/15 h-8" />
                    <span class="flex-1 rounded-t bg-white/15 h-10" />
                    <span class="flex-1 rounded-t bg-accent/55 h-12" />
                    <span class="flex-1 rounded-t bg-white/15 h-9" />
                    <span class="flex-1 rounded-t bg-accent h-14" />
                    <span class="flex-1 rounded-t bg-accent/75 h-11" />
                  </div>
                  <div class="flex items-center justify-between text-[11px] text-muted">
                    <span>Owner · Staff PIN</span>
                    <span class="text-accent font-semibold">CSV · JSON</span>
                  </div>
                </div>
              </div>

              <!-- Card Copy -->
              <div class="p-5 flex-1 flex flex-col gap-2">
                <div class="flex items-center gap-2 text-accent">
                  <component :is="data.icon" :size="17" />
                  <h3 class="text-base font-bold text-text m-0 leading-snug">
                    {{ t(data.titleKey) }}
                  </h3>
                </div>
                <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
                  {{ t(data.bodyKey) }}
                </p>
              </div>
            </article>
          </div>
        </template>
      </Carousel>
    </section>

    <!-- How It Works (3 Steps) -->
    <section id="workflow" class="space-y-6 scroll-mt-24">
      <div
        v-animateonscroll.once="{ enterClass: 'intro-reveal', threshold: [0.1] }"
        class="max-w-2xl space-y-2"
      >
        <h2 class="text-2xl sm:text-4xl font-bold tracking-tight text-text m-0 leading-tight">
          {{ t("intro.workflowTitle") }}
        </h2>
        <p class="text-sm sm:text-base text-muted m-0 leading-relaxed">
          {{ t("intro.workflowSubtitle") }}
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        <article
          v-for="(step, index) in workflowSteps"
          :key="step.titleKey"
          v-animateonscroll.once="{
            enterClass: stepRevealClass(index),
            threshold: [0.1],
          }"
          class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 flex items-start md:flex-col gap-4"
        >
          <div
            class="w-10 h-10 rounded-xl bg-white/5 border border-white/10 text-accent flex items-center justify-center shrink-0"
          >
            <component :is="step.icon" :size="20" />
          </div>

          <div class="space-y-1.5 min-w-0">
            <h3 class="text-base font-bold text-text m-0 leading-snug">
              {{ t(step.titleKey) }}
            </h3>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
              {{ t(step.bodyKey) }}
            </p>
          </div>
        </article>
      </div>
    </section>

    <!-- Practical AI Band -->
    <section
      id="ai"
      v-animateonscroll.once="{ enterClass: 'intro-reveal', threshold: [0.1] }"
      class="scroll-mt-24"
    >
      <div
        class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-8 space-y-6"
      >
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div class="lg:col-span-6 space-y-2.5">
            <div class="inline-flex items-center gap-2 text-accent">
              <Sparkles :size="18" />
              <h2 class="text-xl sm:text-2xl font-bold tracking-tight text-text m-0 leading-tight">
                {{ t("intro.aiTitle") }}
              </h2>
            </div>
            <p class="text-sm text-muted m-0 leading-relaxed">
              {{ t("intro.aiSubtitle") }}
            </p>
          </div>

          <ul class="lg:col-span-6 space-y-2.5 text-sm text-text m-0 pl-0 list-none">
            <li
              v-for="cap in aiCapabilities"
              :key="cap"
              class="flex items-start gap-2.5 rounded-xl border border-white/8 bg-[var(--surface-card)] px-3.5 py-2.5"
            >
              <Check :size="15" class="text-accent shrink-0 mt-0.5" />
              <span class="text-xs sm:text-sm">{{ t(cap) }}</span>
            </li>
          </ul>
        </div>

        <div class="pt-4 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span class="text-xs font-medium text-muted shrink-0">
            {{ t("intro.aiProvidersLabel") }}
          </span>
          <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div
              v-for="provider in AI_PROVIDERS"
              :key="provider.id"
              class="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-text"
            >
              <AiProviderIcon :provider="provider.id" :size="16" />
              <span>{{ provider.shortName }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * Landing-page comparison, visual features carousel, 3-step workflow, and practical AI capability band.
 * Rendered by `ProductIntroLanding.vue` below `IntroShopShowcase.vue`.
 * Connects to `AI_PROVIDERS` (`src/lib/ai-provider.ts`), `AiProviderIcon.vue`, and `useI18n`.
 */
import {
  Camera,
  ChartNoAxesCombined,
  Check,
  Lock,
  Receipt,
  Scale,
  Sparkles,
  Store,
  Wallet,
  X,
} from "lucide-vue-next";
import Carousel from "primevue/carousel";
import vAnimateonscroll from "primevue/animateonscroll";
import AiProviderIcon from "@/components/icons/AiProviderIcon.vue";
import { AI_PROVIDERS } from "@/lib/ai-provider";
import { useI18n } from "@/lib/i18n";

const { t } = useI18n();

const compareOldPoints = [
  "intro.compareOld1",
  "intro.compareOld2",
  "intro.compareOld3",
  "intro.compareOld4",
] as const;

const compareNewPoints = [
  "intro.compareNew1",
  "intro.compareNew2",
  "intro.compareNew3",
  "intro.compareNew4",
] as const;

const featureCards = [
  {
    visual: "pos",
    icon: Store,
    titleKey: "intro.feature1Title",
    bodyKey: "intro.feature1Body",
  },
  {
    visual: "ocr",
    icon: Camera,
    titleKey: "intro.feature2Title",
    bodyKey: "intro.feature2Body",
  },
  {
    visual: "compare",
    icon: Scale,
    titleKey: "intro.feature3Title",
    bodyKey: "intro.feature3Body",
  },
  {
    visual: "pacing",
    icon: Wallet,
    titleKey: "intro.feature4Title",
    bodyKey: "intro.feature4Body",
  },
  {
    visual: "reports",
    icon: ChartNoAxesCombined,
    titleKey: "intro.feature5Title",
    bodyKey: "intro.feature5Body",
  },
];

const featureResponsiveOptions = [
  {
    breakpoint: "1024px",
    numVisible: 2,
    numScroll: 1,
  },
  {
    breakpoint: "640px",
    numVisible: 1,
    numScroll: 1,
  },
];

const workflowSteps = [
  {
    icon: Store,
    titleKey: "intro.step1Title",
    bodyKey: "intro.step1Body",
  },
  {
    icon: Receipt,
    titleKey: "intro.step2Title",
    bodyKey: "intro.step2Body",
  },
  {
    icon: Lock,
    titleKey: "intro.step3Title",
    bodyKey: "intro.step3Body",
  },
] as const;

const aiCapabilities = [
  "intro.aiCap1",
  "intro.aiCap2",
  "intro.aiCap3",
] as const;

function stepRevealClass(index: number): string {
  if (index === 1) return "intro-reveal intro-reveal-d1";
  if (index === 2) return "intro-reveal intro-reveal-d2";
  return "intro-reveal";
}
</script>

<style scoped>
/* Hide prev/next arrows on narrow mobile screens so swipe + dots feel clean */
@media (max-width: 639px) {
  .intro-carousel :deep(.p-carousel-prev-button),
  .intro-carousel :deep(.p-carousel-next-button) {
    display: none;
  }
}

.intro-carousel :deep(.p-carousel-item) {
  display: flex;
}

.intro-carousel :deep(.p-carousel-item > div) {
  width: 100%;
}

.intro-carousel :deep(.p-carousel-indicator-list) {
  padding-top: 0.75rem;
  gap: 0.45rem;
}

.intro-reveal {
  animation: intro-fade-up 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.intro-reveal-d1 {
  animation-delay: 90ms;
}

.intro-reveal-d2 {
  animation-delay: 180ms;
}

@keyframes intro-fade-up {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  [data-pd-animateonscroll] {
    opacity: 1 !important;
  }
}
</style>
