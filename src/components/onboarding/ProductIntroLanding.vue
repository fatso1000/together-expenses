<template>
  <div
    class="min-h-svh w-full flex flex-col overflow-x-clip"
    :style="backgroundStyle"
    data-testid="product-intro-landing"
  >
    <!-- Top Sticky Bar -->
    <header
      class="sticky top-0 z-20 px-4 sm:px-6 lg:px-8 py-3 backdrop-blur-md bg-[var(--app-header-bg)] border-b border-[var(--border)]"
    >
      <div class="w-full max-w-6xl mx-auto flex items-center justify-between gap-3">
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
            href="#shops"
            class="text-muted hover:text-text no-underline transition-colors duration-150"
            @click.prevent="scrollToSection('shops')"
          >
            {{ t("intro.navShops") }}
          </a>
          <a
            href="#features"
            class="text-muted hover:text-text no-underline transition-colors duration-150"
            @click.prevent="scrollToSection('features')"
          >
            {{ t("intro.navFeatures") }}
          </a>
          <a
            href="#workflow"
            class="text-muted hover:text-text no-underline transition-colors duration-150"
            @click.prevent="scrollToSection('workflow')"
          >
            {{ t("intro.navWorkflow") }}
          </a>
          <a
            href="#pricing"
            class="text-muted hover:text-text no-underline transition-colors duration-150"
            @click.prevent="scrollToSection('pricing')"
          >
            {{ t("intro.navPricing") }}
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

          <div v-if="!auth.isAuthenticated" class="hidden sm:block">
            <Button
              type="button"
              severity="secondary"
              variant="text"
              size="small"
              class="inline-flex items-center gap-1.5"
              data-testid="intro-signin"
              @click="auth.openAuthModal('signin')"
            >
              <LogIn :size="15" />
              <span>{{ t("auth.signIn") }}</span>
            </Button>
          </div>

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

    <!-- Full-Bleed Hero with Background Image -->
    <section
      class="intro-hero relative w-full min-h-[82svh] sm:min-h-[88svh] flex items-center px-4 sm:px-6 lg:px-8 py-14 sm:py-20 overflow-hidden"
    >
      <div class="intro-hero-overlay absolute inset-0 pointer-events-none" aria-hidden="true" />

      <div
        class="relative z-10 w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
      >
        <div class="lg:col-span-6 space-y-6">
          <h1
            class="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white m-0 leading-[1.06]"
          >
            {{ t("intro.heroTitle") }}
          </h1>

          <p class="text-base sm:text-lg text-white/80 m-0 leading-relaxed max-w-xl">
            {{ t("intro.heroSubtitle") }}
          </p>

          <div class="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
            <Button
              type="button"
              severity="primary"
              class="min-h-12 px-6 inline-flex items-center justify-center gap-2 font-semibold"
              data-testid="intro-get-started"
              @click="goToOnboarding()"
            >
              <span>{{ t("intro.getStarted") }}</span>
              <ArrowRight :size="17" />
            </Button>

            <Button
              type="button"
              severity="secondary"
              variant="outlined"
              class="min-h-12 px-5 inline-flex items-center justify-center gap-2 bg-black/25 backdrop-blur-sm border-white/25! text-white!"
              data-testid="intro-try-demo"
              @click="tryLiveBusinessDemo"
            >
              <Store :size="16" />
              <span>{{ t("intro.tryLiveShopDemo") }}</span>
            </Button>

            <div v-if="!auth.isAuthenticated" class="sm:hidden">
              <Button
                type="button"
                severity="secondary"
                variant="text"
                class="w-full min-h-11 inline-flex items-center justify-center gap-2 text-white/85!"
                data-testid="intro-hero-signin"
                @click="auth.openAuthModal('signin')"
              >
                <LogIn :size="16" />
                <span>{{ t("auth.signIn") }}</span>
              </Button>
            </div>
          </div>

          <!-- Compact Value Proof Strip -->
          <div class="grid grid-cols-3 gap-3 pt-5 border-t border-white/15">
            <div v-for="proof in heroProofs" :key="proof.valueKey" class="space-y-0.5">
              <strong class="block text-base sm:text-lg font-bold font-heading text-white tabular-nums">
                {{ t(proof.valueKey) }}
              </strong>
              <span class="block text-[11px] sm:text-xs text-white/70 leading-snug">
                {{ t(proof.labelKey) }}
              </span>
            </div>
          </div>
        </div>

        <div class="hidden lg:block lg:col-span-6">
          <IntroHeroPreview />
        </div>
      </div>
    </section>

    <!-- Main Content -->
    <main class="flex-1 w-full px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
      <div class="w-full max-w-6xl mx-auto space-y-20 sm:space-y-28">
        <!-- Interactive Shop Counter, Stock & GST Visual Showcase -->
        <IntroShopShowcase @try-demo="tryLiveBusinessDemo" />

        <!-- Comparison, Visual Features Carousel, 3-Step Workflow, AI Band -->
        <IntroFeatureBento />

        <!-- Pricing Section -->
        <section
          id="pricing"
          v-animateonscroll.once="{ enterClass: 'intro-reveal', threshold: [0.06] }"
          class="space-y-6 scroll-mt-24"
        >
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div class="max-w-xl space-y-1.5">
              <h2 class="text-2xl sm:text-4xl font-bold tracking-tight text-text m-0 leading-tight">
                {{ t("intro.pricingTitle") }}
              </h2>
              <p class="text-sm sm:text-base text-muted m-0 leading-relaxed">
                {{ t("intro.pricingSubtitle") }}
              </p>
            </div>

            <SelectButton
              v-model="pricingInterval"
              :options="intervalOptions"
              optionLabel="label"
              optionValue="value"
              :allowEmpty="false"
              size="small"
              class="self-start sm:self-auto"
            />
          </div>

          <!-- Mobile: Swipeable Plan Carousel (opens on recommended Small Shop plan) -->
          <div class="md:hidden">
            <Carousel
              :value="publicPlans"
              :numVisible="1"
              :numScroll="1"
              :page="recommendedPlanIndex"
              :showIndicators="true"
              :showNavigators="false"
              class="intro-pricing-carousel"
            >
              <template #item="{ data: plan }">
                <div class="p-1 h-full">
                  <article
                    class="h-full rounded-2xl border p-5 flex flex-col justify-between gap-5"
                    :class="
                      plan.recommended
                        ? 'border-accent bg-[var(--success-bg)]/30 shadow-md'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                    "
                  >
                    <div class="space-y-3">
                      <div class="flex items-center justify-between gap-2">
                        <h3 class="text-lg font-bold text-text m-0">{{ plan.name }}</h3>
                        <Tag
                          v-if="plan.recommended"
                          :value="t('billing.recommended')"
                          severity="success"
                          rounded
                        />
                      </div>
                      <p class="text-xs text-muted m-0 leading-relaxed">{{ plan.tagline }}</p>

                      <div class="flex items-baseline gap-1.5 pt-1">
                        <strong class="text-3xl font-bold font-heading tabular-nums text-text">
                          {{ money(getPlanEffectivePriceCents(plan, pricingInterval), "NZD") }}
                        </strong>
                        <span class="text-xs text-muted">
                          / {{ pricingInterval === "year" ? t("billing.perYear") : t("billing.perMonth") }}
                        </span>
                      </div>
                      <span class="block text-xs text-muted">
                        {{ t("billing.trialIncluded", { days: plan.trialDays }) }} · {{ t("billing.inclGst") }}
                      </span>

                      <ul class="space-y-2 text-xs text-muted m-0 pl-0 list-none pt-3 border-t border-white/8">
                        <li
                          v-for="feat in plan.features.slice(0, 4)"
                          :key="feat"
                          class="flex items-start gap-2"
                        >
                          <Check :size="14" class="text-accent shrink-0 mt-0.5" />
                          <span>{{ feat }}</span>
                        </li>
                      </ul>
                    </div>

                    <Button
                      type="button"
                      :severity="plan.recommended ? 'primary' : 'secondary'"
                      :variant="plan.recommended ? undefined : 'outlined'"
                      class="w-full min-h-11 justify-center font-semibold"
                      @click="startBusinessTrial()"
                    >
                      {{ t("intro.startFreeTrialCta") }}
                    </Button>
                  </article>
                </div>
              </template>
            </Carousel>
          </div>

          <!-- Tablet & Desktop: Clean Grid -->
          <div class="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            <article
              v-for="plan in publicPlans"
              :key="plan.id"
              class="rounded-2xl border p-5 flex flex-col justify-between gap-5"
              :class="
                plan.recommended
                  ? 'border-accent bg-[var(--success-bg)]/30 shadow-md'
                  : 'border-[var(--border)] bg-[var(--surface)]'
              "
            >
              <div class="space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-lg font-bold text-text m-0">{{ plan.name }}</h3>
                  <Tag
                    v-if="plan.recommended"
                    :value="t('billing.recommended')"
                    severity="success"
                    rounded
                  />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed">{{ plan.tagline }}</p>

                <div class="flex items-baseline gap-1.5 pt-1">
                  <strong class="text-3xl font-bold font-heading tabular-nums text-text">
                    {{ money(getPlanEffectivePriceCents(plan, pricingInterval), "NZD") }}
                  </strong>
                  <span class="text-xs text-muted">
                    / {{ pricingInterval === "year" ? t("billing.perYear") : t("billing.perMonth") }}
                  </span>
                </div>
                <span class="block text-xs text-muted">
                  {{ t("billing.trialIncluded", { days: plan.trialDays }) }} · {{ t("billing.inclGst") }}
                </span>

                <ul class="space-y-2 text-xs text-muted m-0 pl-0 list-none pt-3 border-t border-white/8">
                  <li
                    v-for="feat in plan.features.slice(0, 4)"
                    :key="feat"
                    class="flex items-start gap-2"
                  >
                    <Check :size="14" class="text-accent shrink-0 mt-0.5" />
                    <span>{{ feat }}</span>
                  </li>
                </ul>
              </div>

              <Button
                type="button"
                :severity="plan.recommended ? 'primary' : 'secondary'"
                :variant="plan.recommended ? undefined : 'outlined'"
                class="w-full min-h-11 justify-center font-semibold"
                @click="startBusinessTrial()"
              >
                {{ t("intro.startFreeTrialCta") }}
              </Button>
            </article>
          </div>
        </section>

        <!-- FAQ Accordion -->
        <section
          v-animateonscroll.once="{ enterClass: 'intro-reveal', threshold: [0.08] }"
          class="space-y-6"
        >
          <h2 class="text-2xl sm:text-3xl font-bold tracking-tight text-text m-0 leading-tight">
            {{ t("intro.faqTitle") }}
          </h2>

          <Accordion value="0" class="intro-faq">
            <AccordionPanel v-for="(item, idx) in faqItems" :key="item.qKey" :value="String(idx)">
              <AccordionHeader>
                <span class="text-sm sm:text-base font-semibold text-text">
                  {{ t(item.qKey) }}
                </span>
              </AccordionHeader>
              <AccordionContent>
                <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
                  {{ t(item.aKey) }}
                </p>
              </AccordionContent>
            </AccordionPanel>
          </Accordion>
        </section>

        <!-- Compact Trust Row -->
        <section
          v-animateonscroll.once="{ enterClass: 'intro-reveal', threshold: [0.1] }"
          class="grid grid-cols-1 sm:grid-cols-3 gap-4 py-6 border-y border-white/10"
        >
          <div
            v-for="pillar in trustPillars"
            :key="pillar.titleKey"
            class="flex items-center justify-start sm:justify-center gap-2.5"
          >
            <component :is="pillar.icon" :size="17" class="text-accent shrink-0" />
            <strong class="text-sm font-semibold text-text">
              {{ t(pillar.titleKey) }}
            </strong>
          </div>
        </section>

        <!-- Final CTA Band -->
        <section
          v-animateonscroll.once="{ enterClass: 'intro-reveal', threshold: [0.1] }"
          class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
        >
          <div class="space-y-2 max-w-xl">
            <h2 class="text-2xl sm:text-3xl font-bold tracking-tight text-text m-0 leading-tight">
              {{ t("intro.closingTitle") }}
            </h2>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
              {{ t("intro.closingSubtitle") }}
            </p>
          </div>

          <div class="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
            <Button
              type="button"
              severity="primary"
              class="min-h-12 px-6 inline-flex items-center justify-center gap-2 font-semibold"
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
              class="min-h-11 inline-flex items-center justify-center gap-1.5"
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
/**
 * Public marketing & product introduction landing page shown to unauthenticated or pre-onboarding visitors from `App.vue`.
 * Composes `IntroHeroPreview.vue`, `IntroShopShowcase.vue`, `IntroFeatureBento.vue`, pricing tiers, and FAQ.
 * Connects to `useAuth`, `useExpenses` (`launchBusinessSandboxDemo`), `useWorkspace` (`enabledPricingPlans`), and `src/lib/saas-types.ts`.
 */
import { computed, shallowRef } from "vue";
import { useRouter } from "vue-router";
import {
  ArrowRight,
  Check,
  Globe,
  HardDrive,
  Languages,
  Link2,
  Lock,
  LogIn,
  Store,
} from "lucide-vue-next";
import Accordion from "primevue/accordion";
import AccordionContent from "primevue/accordioncontent";
import AccordionHeader from "primevue/accordionheader";
import AccordionPanel from "primevue/accordionpanel";
import Button from "primevue/button";
import Carousel from "primevue/carousel";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import vAnimateonscroll from "primevue/animateonscroll";
import IntroHeroPreview from "@/components/onboarding/IntroHeroPreview.vue";
import IntroShopShowcase from "@/components/onboarding/IntroShopShowcase.vue";
import IntroFeatureBento from "@/components/onboarding/IntroFeatureBento.vue";
import { useAuth } from "@/stores/auth";
import { useExpenses } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import {
  DEFAULT_PRICING_PLANS,
  getPlanEffectivePriceCents,
  type BillingInterval,
} from "@/lib/saas-types";
import { money } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";

// --- Props & Stores ---
defineProps<{
  backgroundStyle: Record<string, string>;
}>();

const auth = useAuth();
const store = useExpenses();
const workspace = useWorkspace();
const router = useRouter();
const { t, locale, toggleLocale } = useI18n();

// --- Pricing Plans & Static Marketing Content ---
const pricingInterval = shallowRef<BillingInterval>("month");
const intervalOptions = computed(() => [
  { value: "month" as const, label: t("billing.monthlyOption") },
  { value: "year" as const, label: t("billing.annualOption") },
]);

const publicPlans = computed(() =>
  workspace.enabledPricingPlans.length
    ? workspace.enabledPricingPlans
    : [...DEFAULT_PRICING_PLANS],
);

const recommendedPlanIndex = computed(() => {
  const index = publicPlans.value.findIndex((plan) => plan.recommended);
  return index >= 0 ? index : 0;
});

const heroProofs = [
  { valueKey: "intro.heroProof1Value", labelKey: "intro.heroProof1Label" },
  { valueKey: "intro.heroProof2Value", labelKey: "intro.heroProof2Label" },
  { valueKey: "intro.heroProof3Value", labelKey: "intro.heroProof3Label" },
] as const;

const faqItems = [
  { qKey: "intro.faq1Q", aKey: "intro.faq1A" },
  { qKey: "intro.faq2Q", aKey: "intro.faq2A" },
  { qKey: "intro.faq3Q", aKey: "intro.faq3A" },
  { qKey: "intro.faq4Q", aKey: "intro.faq4A" },
] as const;

const trustPillars = [
  {
    icon: Lock,
    titleKey: "intro.pillar1Title",
  },
  {
    icon: HardDrive,
    titleKey: "intro.pillar2Title",
  },
  {
    icon: Globe,
    titleKey: "intro.pillar3Title",
  },
] as const;

// --- Landing Navigation & Demo Launch ---
async function tryLiveBusinessDemo() {
  // Boots an interactive local-only NZ café sandbox without touching cloud billing or auth.
  await store.launchBusinessSandboxDemo("Kauri Corner Café");
  await router.replace("/");
}

function startBusinessTrial() {
  void router.push({ path: "/onboarding", query: { mode: "business" } });
}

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

<style scoped>
.intro-hero {
  background-color: #070b14;
  background-image: url("/hero-bg-960.jpg");
  background-image: image-set(
    url("/hero-bg-960.jpg") 1x,
    url("/hero-bg-1920.jpg") 2x
  );
  background-size: cover;
  background-position: center;
}

@media (min-width: 768px) {
  .intro-hero {
    background-image: url("/hero-bg-1920.jpg");
  }
}

.intro-hero-overlay {
  background:
    linear-gradient(
      180deg,
      rgba(7, 12, 18, 0.52) 0%,
      rgba(7, 12, 18, 0.42) 55%,
      rgba(11, 20, 18, 0.96) 100%
    ),
    linear-gradient(
      90deg,
      rgba(7, 12, 18, 0.72) 0%,
      rgba(7, 12, 18, 0.35) 55%,
      rgba(7, 12, 18, 0.25) 100%
    );
}

.intro-pricing-carousel :deep(.p-carousel-item) {
  display: flex;
}

.intro-pricing-carousel :deep(.p-carousel-item > div) {
  width: 100%;
}

.intro-pricing-carousel :deep(.p-carousel-indicator-list) {
  padding-top: 0.75rem;
  gap: 0.45rem;
}

.intro-faq :deep(.p-accordionpanel) {
  border-color: var(--border);
  background: var(--surface);
}

.intro-faq :deep(.p-accordionheader),
.intro-faq :deep(.p-accordioncontent-content) {
  background: transparent;
}

.intro-reveal {
  animation: intro-fade-up 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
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
