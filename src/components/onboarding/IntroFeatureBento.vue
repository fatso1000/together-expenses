<template>
  <div class="space-y-16 sm:space-y-24">
    <!-- Section 01: Why You Need Expenses -->
    <section id="why" class="space-y-6 scroll-mt-24">
      <div class="max-w-2xl space-y-2">
        <span class="block text-[11px] font-semibold uppercase tracking-widest text-accent">
          01 · {{ t("intro.whyEyebrow") }}
        </span>
        <h2 class="text-2xl sm:text-4xl font-bold tracking-tight text-text m-0 leading-tight">
          {{ t("intro.whyTitle") }}
        </h2>
        <p class="text-sm sm:text-base text-muted m-0 leading-relaxed">
          {{ t("intro.whySubtitle") }}
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        <article
          v-for="item in whyReasons"
          :key="item.index"
          class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold font-heading tabular-nums tracking-wider text-accent">
              {{ item.index }}
            </span>
            <component :is="item.icon" :size="18" class="text-muted" />
          </div>

          <div class="space-y-2">
            <h3 class="text-base sm:text-lg font-bold text-text m-0 leading-snug">
              {{ t(item.titleKey) }}
            </h3>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
              {{ t(item.bodyKey) }}
            </p>
          </div>
        </article>
      </div>
    </section>

    <!-- Section 02: How You Track Your Expenses -->
    <section id="workflow" class="space-y-6 scroll-mt-24">
      <div class="max-w-2xl space-y-2">
        <span class="block text-[11px] font-semibold uppercase tracking-widest text-accent">
          02 · {{ t("intro.workflowEyebrow") }}
        </span>
        <h2 class="text-2xl sm:text-4xl font-bold tracking-tight text-text m-0 leading-tight">
          {{ t("intro.workflowTitle") }}
        </h2>
        <p class="text-sm sm:text-base text-muted m-0 leading-relaxed">
          {{ t("intro.workflowSubtitle") }}
        </p>
      </div>

      <div class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-white/8">
        <article
          v-for="step in workflowSteps"
          :key="step.number"
          class="p-5 sm:p-6 space-y-4"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/10 text-accent flex items-center justify-center shrink-0">
              <component :is="step.icon" :size="18" />
            </div>
            <span class="text-xs font-semibold font-heading tabular-nums text-muted">
              {{ step.number }}
            </span>
          </div>

          <div class="space-y-1.5">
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

    <!-- Section 03: Best Features (Asymmetric Bento Grid) -->
    <section id="features" class="space-y-6 scroll-mt-24">
      <div class="max-w-2xl space-y-2">
        <span class="block text-[11px] font-semibold uppercase tracking-widest text-accent">
          03 · {{ t("intro.featuresEyebrow") }}
        </span>
        <h2 class="text-2xl sm:text-4xl font-bold tracking-tight text-text m-0 leading-tight">
          {{ t("intro.featuresTitle") }}
        </h2>
        <p class="text-sm sm:text-base text-muted m-0 leading-relaxed">
          {{ t("intro.featuresSubtitle") }}
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <!-- Bento 1: Personal Money Plan (7 cols) -->
        <article class="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 flex flex-col justify-between gap-6">
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-3">
              <span class="text-[11px] font-semibold uppercase tracking-wider text-accent">
                {{ t("intro.bentoPlanEyebrow") }}
              </span>
              <Target :size="18" class="text-accent" />
            </div>
            <h3 class="text-xl sm:text-2xl font-bold text-text m-0 leading-snug">
              {{ t("intro.bentoPlanTitle") }}
            </h3>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed max-w-xl">
              {{ t("intro.bentoPlanBody") }}
            </p>
          </div>

          <div class="grid grid-cols-3 gap-3 pt-4 border-t border-white/8">
            <div class="space-y-0.5">
              <span class="block text-[11px] uppercase tracking-wider text-muted">
                {{ t("intro.bentoPlanMetric1Label") }}
              </span>
              <strong class="block text-lg sm:text-xl font-bold font-heading tabular-nums text-text">
                50 / 30 / 20
              </strong>
            </div>
            <div class="space-y-0.5">
              <span class="block text-[11px] uppercase tracking-wider text-muted">
                {{ t("intro.bentoPlanMetric2Label") }}
              </span>
              <strong class="block text-lg sm:text-xl font-bold font-heading tabular-nums text-accent">
                7-day
              </strong>
            </div>
            <div class="space-y-0.5">
              <span class="block text-[11px] uppercase tracking-wider text-muted">
                {{ t("intro.bentoPlanMetric3Label") }}
              </span>
              <strong class="block text-lg sm:text-xl font-bold font-heading tabular-nums text-text">
                NZD · USD
              </strong>
            </div>
          </div>
        </article>

        <!-- Bento 2: Unit-Price Comparison (5 cols) -->
        <article class="lg:col-span-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 flex flex-col justify-between gap-6">
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-3">
              <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {{ t("intro.bentoCompareEyebrow") }}
              </span>
              <Scale :size="18" class="text-accent" />
            </div>
            <h3 class="text-xl sm:text-2xl font-bold text-text m-0 leading-snug">
              {{ t("intro.bentoCompareTitle") }}
            </h3>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
              {{ t("intro.bentoCompareBody") }}
            </p>
          </div>

          <div class="divide-y divide-white/8 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] text-xs tabular-nums">
            <div class="flex items-center justify-between px-3.5 py-2.5">
              <span class="text-text font-medium">PAK'nSAVE · 1kg</span>
              <strong class="text-accent font-heading">$14.90 / kg</strong>
            </div>
            <div class="flex items-center justify-between px-3.5 py-2.5">
              <span class="text-muted">New World · 750g</span>
              <span class="text-muted font-heading">$18.53 / kg</span>
            </div>
          </div>
        </article>

        <!-- Bento 3: Local NZ Business Mode (5 cols) -->
        <article class="lg:col-span-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 flex flex-col justify-between gap-6">
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-3">
              <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {{ t("intro.bentoBusinessEyebrow") }}
              </span>
              <Store :size="18" class="text-accent" />
            </div>
            <h3 class="text-xl sm:text-2xl font-bold text-text m-0 leading-snug">
              {{ t("intro.bentoBusinessTitle") }}
            </h3>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
              {{ t("intro.bentoBusinessBody") }}
            </p>
          </div>

          <ul class="space-y-2 text-xs text-text m-0 pl-0 list-none pt-4 border-t border-white/8">
            <li
              v-for="point in businessPoints"
              :key="point"
              class="flex items-start gap-2"
            >
              <Check :size="14" class="text-accent shrink-0 mt-0.5" />
              <span>{{ t(point) }}</span>
            </li>
          </ul>
        </article>

        <!-- Bento 4: Visual Reports & Custom Workspace (7 cols) -->
        <article class="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 flex flex-col justify-between gap-6">
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-3">
              <span class="text-[11px] font-semibold uppercase tracking-wider text-accent">
                {{ t("intro.bentoReportsEyebrow") }}
              </span>
              <ChartNoAxesCombined :size="18" class="text-accent" />
            </div>
            <h3 class="text-xl sm:text-2xl font-bold text-text m-0 leading-snug">
              {{ t("intro.bentoReportsTitle") }}
            </h3>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed max-w-xl">
              {{ t("intro.bentoReportsBody") }}
            </p>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/8 text-xs">
            <div class="space-y-0.5">
              <strong class="block text-text font-semibold">{{ t("intro.bentoReportItem1") }}</strong>
              <span class="text-muted">{{ t("intro.bentoReportItem1Sub") }}</span>
            </div>
            <div class="space-y-0.5">
              <strong class="block text-text font-semibold">{{ t("intro.bentoReportItem2") }}</strong>
              <span class="text-muted">{{ t("intro.bentoReportItem2Sub") }}</span>
            </div>
            <div class="space-y-0.5">
              <strong class="block text-text font-semibold">{{ t("intro.bentoReportItem3") }}</strong>
              <span class="text-muted">{{ t("intro.bentoReportItem3Sub") }}</span>
            </div>
            <div class="space-y-0.5">
              <strong class="block text-text font-semibold">{{ t("intro.bentoReportItem4") }}</strong>
              <span class="text-muted">{{ t("intro.bentoReportItem4Sub") }}</span>
            </div>
          </div>
        </article>
      </div>
    </section>

    <!-- Section 04: Practical AI Usage Spotlight -->
    <section id="ai" class="space-y-6 scroll-mt-24">
      <div class="rounded-2xl border border-[var(--success-border)] bg-[var(--surface)] p-6 sm:p-8 space-y-8">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div class="lg:col-span-5 space-y-3">
            <span class="block text-[11px] font-semibold uppercase tracking-widest text-accent">
              04 · {{ t("intro.aiEyebrow") }}
            </span>
            <h2 class="text-2xl sm:text-3xl font-bold tracking-tight text-text m-0 leading-tight">
              {{ t("intro.aiTitle") }}
            </h2>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
              {{ t("intro.aiSubtitle") }}
            </p>
            <p class="text-xs text-muted m-0 pt-2 border-t border-white/8 leading-relaxed">
              {{ t("intro.aiPrivacyNote") }}
            </p>
          </div>

          <div class="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <article
              v-for="cap in aiCapabilities"
              :key="cap.titleKey"
              class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-2"
            >
              <div class="flex items-center gap-2 text-accent">
                <component :is="cap.icon" :size="16" />
                <h3 class="text-sm font-bold text-text m-0">
                  {{ t(cap.titleKey) }}
                </h3>
              </div>
              <p class="text-xs text-muted m-0 leading-relaxed">
                {{ t(cap.bodyKey) }}
              </p>
            </article>
          </div>
        </div>

        <!-- Supported AI Providers Strip (border-divided, zero pills) -->
        <div class="pt-5 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted shrink-0">
            {{ t("intro.aiProvidersLabel") }}
          </span>
          <div class="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-6 gap-y-2.5">
            <div
              v-for="provider in AI_PROVIDERS"
              :key="provider.id"
              class="inline-flex items-center gap-2 text-xs font-medium text-text"
            >
              <AiProviderIcon :provider="provider.id" :size="15" />
              <span>{{ provider.shortName }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import {
  CalendarClock,
  Camera,
  ChartNoAxesCombined,
  Check,
  FileSpreadsheet,
  Lock,
  MessageSquareText,
  Receipt,
  Scale,
  ShieldCheck,
  Sparkles,
  Store,
  Target,
  Wallet,
} from "lucide-vue-next";
import AiProviderIcon from "@/components/icons/AiProviderIcon.vue";
import { AI_PROVIDERS } from "@/lib/ai-provider";
import { useI18n } from "@/lib/i18n";

const { t } = useI18n();

const whyReasons = [
  {
    index: "01",
    icon: Wallet,
    titleKey: "intro.why1Title",
    bodyKey: "intro.why1Body",
  },
  {
    index: "02",
    icon: CalendarClock,
    titleKey: "intro.why2Title",
    bodyKey: "intro.why2Body",
  },
  {
    index: "03",
    icon: ShieldCheck,
    titleKey: "intro.why3Title",
    bodyKey: "intro.why3Body",
  },
] as const;

const workflowSteps = [
  {
    number: "01",
    icon: Receipt,
    titleKey: "intro.step1Title",
    bodyKey: "intro.step1Body",
  },
  {
    number: "02",
    icon: Camera,
    titleKey: "intro.step2Title",
    bodyKey: "intro.step2Body",
  },
  {
    number: "03",
    icon: Target,
    titleKey: "intro.step3Title",
    bodyKey: "intro.step3Body",
  },
  {
    number: "04",
    icon: Lock,
    titleKey: "intro.step4Title",
    bodyKey: "intro.step4Body",
  },
] as const;

const businessPoints = [
  "intro.bentoBusinessP1",
  "intro.bentoBusinessP2",
  "intro.bentoBusinessP3",
  "intro.bentoBusinessP4",
] as const;

const aiCapabilities = [
  {
    icon: MessageSquareText,
    titleKey: "intro.aiCap1Title",
    bodyKey: "intro.aiCap1Body",
  },
  {
    icon: Sparkles,
    titleKey: "intro.aiCap2Title",
    bodyKey: "intro.aiCap2Body",
  },
  {
    icon: Camera,
    titleKey: "intro.aiCap3Title",
    bodyKey: "intro.aiCap3Body",
  },
  {
    icon: FileSpreadsheet,
    titleKey: "intro.aiCap4Title",
    bodyKey: "intro.aiCap4Body",
  },
] as const;
</script>
