<template>
  <div
    class="min-h-svh w-full flex flex-col overflow-y-auto"
    :style="backgroundStyle"
    data-testid="product-intro-landing"
  >
    <!-- Top Sticky Bar -->
    <header class="sticky top-0 z-20 px-4 sm:px-6 lg:px-8 py-3.5 backdrop-blur-md bg-[var(--app-header-bg)] border-b border-[var(--border)]">
      <div class="w-full max-w-6xl mx-auto flex items-center justify-between gap-4">
        <div class="flex items-center gap-2.5 min-w-0">
          <img src="/icon.svg" class="w-8 h-8 shrink-0" alt="App Icon" />
          <span class="text-base font-bold text-text truncate">
            {{ t("nav.brand") }}
          </span>
        </div>

        <nav
          class="hidden md:flex items-center gap-6 text-xs font-medium text-muted"
          aria-label="Product introduction sections"
        >
          <a
            href="#why"
            class="text-muted hover:text-text no-underline transition-colors duration-150"
            @click.prevent="scrollToSection('why')"
          >
            {{ t("intro.navWhy") }}
          </a>
          <a
            href="#workflow"
            class="text-muted hover:text-text no-underline transition-colors duration-150"
            @click.prevent="scrollToSection('workflow')"
          >
            {{ t("intro.navWorkflow") }}
          </a>
          <a
            href="#features"
            class="text-muted hover:text-text no-underline transition-colors duration-150"
            @click.prevent="scrollToSection('features')"
          >
            {{ t("intro.navFeatures") }}
          </a>
          <a
            href="#ai"
            class="text-muted hover:text-text no-underline transition-colors duration-150"
            @click.prevent="scrollToSection('ai')"
          >
            {{ t("intro.navAi") }}
          </a>
        </nav>

        <div class="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            size="small"
            class="inline-flex items-center gap-1.5"
            :aria-label="t('common.toggleLanguage')"
            @click="toggleLocale"
          >
            <Languages :size="15" />
            <span class="uppercase font-semibold">{{ locale }}</span>
          </Button>

          <Button
            v-if="!auth.isAuthenticated"
            type="button"
            severity="secondary"
            variant="text"
            size="small"
            class="hidden sm:inline-flex items-center gap-1.5"
            data-testid="intro-signin"
            @click="auth.openAuthModal('signin')"
          >
            <LogIn :size="15" />
            <span>{{ t("auth.signIn") }}</span>
          </Button>

          <Button
            type="button"
            severity="primary"
            size="small"
            class="inline-flex items-center gap-1.5"
            data-testid="intro-header-cta"
            @click="goToOnboarding()"
          >
            <span>{{ t("intro.getStarted") }}</span>
            <ArrowRight :size="15" />
          </Button>
        </div>
      </div>
    </header>

    <!-- Main Editorial Content -->
    <main class="flex-1 w-full px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
      <div class="w-full max-w-6xl mx-auto space-y-20 sm:space-y-28">
        <!-- Hero Split -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div class="lg:col-span-6 space-y-6">
            <span class="block text-[11px] font-semibold uppercase tracking-widest text-accent">
              {{ t("intro.heroEyebrow") }}
            </span>

            <h1 class="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-text m-0 leading-[1.08]">
              {{ t("intro.heroTitle") }}
            </h1>

            <p class="text-sm sm:text-base text-muted m-0 leading-relaxed max-w-xl">
              {{ t("intro.heroSubtitle") }}
            </p>

            <div class="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                severity="primary"
                class="min-h-12 px-6 inline-flex items-center gap-2 font-semibold"
                data-testid="intro-get-started"
                @click="goToOnboarding()"
              >
                <span>{{ t("intro.getStarted") }}</span>
                <ArrowRight :size="17" />
              </Button>

              <Button
                v-if="!auth.isAuthenticated"
                type="button"
                severity="secondary"
                variant="outlined"
                class="min-h-12 px-5 inline-flex items-center gap-2"
                data-testid="intro-hero-signin"
                @click="auth.openAuthModal('signin')"
              >
                <LogIn :size="16" />
                <span>{{ t("auth.signIn") }}</span>
              </Button>

              <Button
                v-else
                type="button"
                severity="secondary"
                variant="outlined"
                class="min-h-12 px-5 inline-flex items-center gap-2"
                @click="scrollToSection('why')"
              >
                <span>{{ t("intro.exploreFeatures") }}</span>
              </Button>
            </div>

            <!-- Quiet Typographic Trust Line (Zero Pills) -->
            <p class="text-xs text-muted m-0 pt-4 border-t border-white/8 leading-relaxed">
              {{ t("intro.heroTrustLine") }}
            </p>
          </div>

          <div class="lg:col-span-6">
            <IntroHeroPreview />
          </div>
        </section>

        <!-- Why, Workflow, Bento Features, AI Spotlight -->
        <IntroFeatureBento />

        <!-- Privacy & Architecture Pillars -->
        <section class="grid grid-cols-1 md:grid-cols-3 gap-6 py-8 border-y border-white/10">
          <div
            v-for="pillar in trustPillars"
            :key="pillar.titleKey"
            class="space-y-1.5"
          >
            <div class="flex items-center gap-2 text-accent">
              <component :is="pillar.icon" :size="16" />
              <strong class="text-sm font-bold text-text">
                {{ t(pillar.titleKey) }}
              </strong>
            </div>
            <p class="text-xs text-muted m-0 leading-relaxed">
              {{ t(pillar.bodyKey) }}
            </p>
          </div>
        </section>

        <!-- Final CTA Band -->
        <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div class="space-y-2 max-w-2xl">
            <span class="block text-[11px] font-semibold uppercase tracking-widest text-accent">
              {{ t("intro.closingEyebrow") }}
            </span>
            <h2 class="text-2xl sm:text-3xl font-bold tracking-tight text-text m-0 leading-tight">
              {{ t("intro.closingTitle") }}
            </h2>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
              {{ t("intro.closingSubtitle") }}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              type="button"
              severity="primary"
              class="min-h-12 px-6 inline-flex items-center gap-2 font-semibold"
              data-testid="intro-closing-cta"
              @click="goToOnboarding()"
            >
              <span>{{ t("intro.launchOnboarding") }}</span>
              <ArrowRight :size="17" />
            </Button>

            <Button
              type="button"
              severity="secondary"
              variant="text"
              class="min-h-12 inline-flex items-center gap-1.5"
              data-testid="intro-connect-device"
              @click="goToOnboarding('connect')"
            >
              <Link2 :size="15" />
              <span>{{ t("intro.connectExistingShort") }}</span>
            </Button>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from "vue-router";
import {
  ArrowRight,
  Globe,
  HardDrive,
  Languages,
  Link2,
  Lock,
  LogIn,
} from "lucide-vue-next";
import Button from "primevue/button";
import IntroHeroPreview from "@/components/onboarding/IntroHeroPreview.vue";
import IntroFeatureBento from "@/components/onboarding/IntroFeatureBento.vue";
import { useAuth } from "@/stores/auth";
import { useI18n } from "@/lib/i18n";

defineProps<{
  backgroundStyle: Record<string, string>;
}>();

const auth = useAuth();
const router = useRouter();
const { t, locale, toggleLocale } = useI18n();

const trustPillars = [
  {
    icon: Lock,
    titleKey: "intro.pillar1Title",
    bodyKey: "intro.pillar1Body",
  },
  {
    icon: HardDrive,
    titleKey: "intro.pillar2Title",
    bodyKey: "intro.pillar2Body",
  },
  {
    icon: Globe,
    titleKey: "intro.pillar3Title",
    bodyKey: "intro.pillar3Body",
  },
] as const;

function goToOnboarding(view?: "connect") {
  if (view === "connect") {
    void router.push({ path: "/onboarding", query: { view: "connect" } });
    return;
  }
  void router.push("/onboarding");
}

function scrollToSection(id: string) {
  if (typeof document === "undefined") return;
  const target = document.getElementById(id);
  target?.scrollIntoView({ behavior: "smooth", block: "start" });
}
</script>
