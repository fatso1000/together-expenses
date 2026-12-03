<template>
  <div class="w-full max-w-4xl mx-auto space-y-8 py-4 sm:py-8">
    <!-- Hero Intro -->
    <div class="text-center space-y-3 max-w-2xl mx-auto">
      <div class="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-accent">
        <MapPin :size="13" />
        <span>New Zealand · NZD</span>
      </div>
      <h1 class="text-3xl sm:text-5xl font-bold tracking-tight text-text m-0">
        {{ t("onboarding.welcomeTitle") }}
      </h1>
      <p class="text-sm sm:text-base text-muted m-0 leading-relaxed">
        {{ t("onboarding.welcomeSubtitle") }}
      </p>
    </div>

    <!-- Sign In / Create Account Gate Banner when logged out -->
    <div
      v-if="!auth.isAuthenticated"
      class="rounded-2xl border border-[var(--success-border)] bg-[var(--surface-card)]/90 p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-md"
      data-testid="onboarding-auth-gate"
    >
      <div class="flex items-center gap-3 text-center sm:text-left">
        <div class="w-10 h-10 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
          <LogIn :size="19" />
        </div>
        <div class="space-y-0.5">
          <p class="text-sm font-semibold text-text m-0">
            {{ t("onboarding.signInRequiredTitle") }}
          </p>
          <p class="text-xs text-muted m-0">
            {{ t("onboarding.signInRequiredDescription") }}
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-center gap-2 shrink-0">
        <Button
          type="button"
          severity="primary"
          size="small"
          class="inline-flex items-center gap-1.5 min-h-10 px-4"
          data-testid="onboarding-welcome-signin"
          @click="auth.openAuthModal('signin')"
        >
          <LogIn :size="15" />
          <span>{{ t("auth.signIn") }}</span>
        </Button>
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          size="small"
          class="inline-flex items-center gap-1.5 min-h-10 px-4"
          data-testid="onboarding-welcome-signup"
          @click="auth.openAuthModal('signup')"
        >
          <UserPlus :size="15" />
          <span>{{ t("auth.createAccount") }}</span>
        </Button>
      </div>
    </div>

    <!-- Primary Intent Mode Cards: Personal vs Business -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
      <!-- Mode 1: Personal Finance -->
      <article
        class="rounded-2xl border border-[var(--accent)]/40 bg-[var(--surface-card)] p-5 sm:p-6 shadow-md flex flex-col justify-between gap-6 transition-colors duration-150 hover:border-accent"
      >
        <div class="space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div
              class="w-11 h-11 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center"
            >
              <Wallet :size="22" />
            </div>
            <span class="text-[11px] font-semibold uppercase tracking-widest text-accent">
              {{ t("onboarding.personalBadge") }}
            </span>
          </div>

          <div class="space-y-2">
            <h2 class="text-xl font-bold text-text m-0">
              {{ t("onboarding.personalTitle") }}
            </h2>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
              {{ t("onboarding.personalDescription") }}
            </p>
          </div>

          <ul class="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-text m-0 pl-0 list-none pt-3 border-t border-white/8">
            <li
              v-for="item in personalHighlights"
              :key="item"
              class="flex items-center gap-1.5"
            >
              <Check :size="13" class="text-accent shrink-0" />
              <span class="truncate">{{ t(item) }}</span>
            </li>
          </ul>
        </div>

        <Button
          v-if="auth.isAuthenticated && workspace.hasPersonalWorkspace"
          type="button"
          severity="secondary"
          variant="outlined"
          class="w-full inline-flex items-center justify-center gap-2 min-h-12"
          data-testid="onboarding-open-personal"
          @click="openExistingPersonalProject"
        >
          <span>{{ t("workspace.openPersonalProject") }}</span>
          <ArrowRight :size="17" />
        </Button>

        <Button
          v-else
          type="button"
          severity="primary"
          class="w-full inline-flex items-center justify-center gap-2 min-h-12"
          data-testid="onboarding-start-scratch"
          @click="emit('choosePersonal')"
        >
          <span>{{ t("onboarding.personalCta") }}</span>
          <ArrowRight :size="17" />
        </Button>
      </article>

      <!-- Mode 2: Local Business Tracker -->
      <article
        class="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 sm:p-6 shadow-md flex flex-col justify-between gap-6 transition-colors duration-150 hover:border-accent"
      >
        <div class="space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div
              class="w-11 h-11 rounded-xl bg-black/25 border border-white/10 text-accent flex items-center justify-center"
            >
              <Store :size="22" />
            </div>
            <span class="text-[11px] font-semibold uppercase tracking-widest text-muted">
              {{ t("onboarding.businessBadge") }}
            </span>
          </div>

          <div class="space-y-2">
            <h2 class="text-xl font-bold text-text m-0">
              {{ t("onboarding.businessTitle") }}
            </h2>
            <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
              {{ t("onboarding.businessDescription") }}
            </p>
          </div>

          <ul class="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-text m-0 pl-0 list-none pt-3 border-t border-white/8">
            <li
              v-for="item in businessHighlights"
              :key="item"
              class="flex items-center gap-1.5"
            >
              <Check :size="13" class="text-accent shrink-0" />
              <span class="truncate">{{ t(item) }}</span>
            </li>
          </ul>

          <p
            v-if="isBusinessPaymentRequired"
            class="text-xs text-[var(--warning-colour)] m-0 pt-2 border-t border-white/8 leading-relaxed"
          >
            {{ t("onboarding.businessPaymentGateNotice") }}
          </p>
          <p
            v-else-if="isBusinessDisabled"
            class="text-xs text-muted m-0 pt-2 border-t border-white/8 leading-relaxed"
          >
            {{ t("onboarding.businessClosedNotice") }}
          </p>
          <p
            v-else
            class="text-xs text-accent m-0 pt-2 border-t border-white/8 leading-relaxed font-medium"
          >
            {{ t("onboarding.businessTrialPitch", { days: workspace.platformConfig.defaultTrialDays || 30, price: lowestBusinessPriceLabel }) }}
          </p>
        </div>

        <a
          v-if="isBusinessDisabled && whatsappUrl"
          :href="whatsappUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="no-underline w-full"
        >
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            class="w-full inline-flex items-center justify-center gap-2 min-h-12"
            data-testid="onboarding-business-contact"
          >
            <MessageCircle :size="16" />
            <span>{{ t("onboarding.businessRequestAccess") }}</span>
          </Button>
        </a>

        <Button
          v-else
          type="button"
          severity="secondary"
          variant="outlined"
          class="w-full inline-flex items-center justify-center gap-2 min-h-12"
          :disabled="isBusinessDisabled"
          data-testid="onboarding-start-business"
          @click="emit('chooseBusiness')"
        >
          <span>
            {{
              auth.isAuthenticated && workspace.hasBusinessWorkspace
                ? t("workspace.createAnotherBusinessProject")
                : t("onboarding.businessCta")
            }}
          </span>
          <ArrowRight :size="17" />
        </Button>
      </article>
    </div>

    <!-- Secondary Row: Connect Existing Device & Restore JSON Backup -->
    <div class="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/80 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 text-xs text-muted">
        <Lock :size="15" class="text-accent shrink-0" />
        <span>{{ t("onboarding.connectDescription") }}</span>
      </div>

      <div class="flex flex-wrap items-center justify-center gap-2 shrink-0">
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          size="small"
          class="inline-flex items-center gap-1.5 min-h-11"
          data-testid="onboarding-choose-connect"
          @click="emit('chooseConnect')"
        >
          <Link2 :size="15" />
          <span>{{ t("onboarding.connectCta") }}</span>
        </Button>

        <Button
          type="button"
          severity="secondary"
          variant="text"
          size="small"
          class="inline-flex items-center gap-1.5 min-h-11"
          @click="triggerRestore()"
        >
          <Upload :size="15" />
          <span>{{ t("onboarding.restoreAction") }}</span>
        </Button>
        <input
          ref="backupInput"
          type="file"
          accept=".json,application/json"
          class="sr-only"
          :aria-label="t('onboarding.restoreAction')"
          @change="handleRestore"
        />
      </div>
    </div>

    <div v-if="restoreError" class="flex justify-center">
      <Message
        severity="error"
        :closable="false"
        class="max-w-md w-full"
      >
        {{ restoreError }}
      </Message>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Welcome screen inside the onboarding flow letting users choose Personal mode, Business mode, device sync, or backup restore.
 * Rendered by `OnboardingFlow.vue` when `viewMode === "welcome"`.
 * Connects to `useAuth`, `useExpenses` (`restore`), `useWorkspace` (`businessModePolicy`), and `src/lib/saas-types.ts`.
 */
import { computed, shallowRef, useTemplateRef } from "vue";
import { useRouter } from "vue-router";
import {
  ArrowRight,
  Check,
  Link2,
  Lock,
  LogIn,
  MapPin,
  MessageCircle,
  Store,
  Upload,
  UserPlus,
  Wallet,
} from "lucide-vue-next";
import Button from "primevue/button";
import Message from "primevue/message";
import { useAuth } from "@/stores/auth";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import { buildWhatsappSupportUrl, DEFAULT_PRICING_PLANS } from "@/lib/saas-types";
import { money } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";

const emit = defineEmits<{
  choosePersonal: [];
  chooseBusiness: [];
  chooseConnect: [];
}>();

const auth = useAuth();
const store = useExpenses();
const workspace = useWorkspace();
const router = useRouter();
const { t } = useI18n();
const restoreError = shallowRef("");
const backupInput = useTemplateRef<HTMLInputElement>("backupInput");

const personalHighlights = [
  "onboarding.personalTagPlan",
  "onboarding.personalTagBudget",
  "onboarding.personalTagGoals",
  "onboarding.personalTagPrices",
] as const;

const businessHighlights = [
  "onboarding.businessTagSales",
  "onboarding.businessTagStock",
  "onboarding.businessTagGst",
  "onboarding.businessTagProfit",
] as const;

// Platform owners bypass public business-mode rollout gates so they can test or provision workspaces freely.
const isBusinessDisabled = computed(
  () =>
    !workspace.isPlatformOwner && workspace.businessModePolicy === "disabled",
);

const isBusinessPaymentRequired = computed(
  () =>
    !workspace.isPlatformOwner &&
    workspace.businessModePolicy === "require_payment",
);

const lowestBusinessPriceLabel = computed(() => {
  const pool = workspace.enabledPricingPlans.length
    ? workspace.enabledPricingPlans
    : [...DEFAULT_PRICING_PLANS];
  const minCents = Math.min(...pool.map((p) => p.monthlyPriceCents));
  return money(minCents, "NZD");
});

const whatsappUrl = computed(() =>
  buildWhatsappSupportUrl({
    phoneDigits: workspace.platformConfig.supportWhatsappNumber,
    userEmail: auth.user.email,
    topic: "Business Mode Access Request",
  }),
);

async function openExistingPersonalProject() {
  const existing = workspace.personalWorkspace;
  if (!existing) return;
  const loaded = await workspace.selectWorkspace(existing.workspaceId);
  if (loaded) {
    store.hydrateFromCloudWorkspace(loaded);
  }
  await router.replace("/");
}

function triggerRestore() {
  if (!auth.isAuthenticated) {
    auth.openAuthModal("signin");
    return;
  }
  backupInput.value?.click();
}

async function handleRestore(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  restoreError.value = "";
  try {
    if (file.size > 10_000_000) {
      throw new Error("Choose a backup smaller than 10 MB.");
    }
    const text = await file.text();
    await store.restore(text);
    await router.replace("/");
  } catch (reason) {
    restoreError.value = friendlyError(reason);
  } finally {
    input.value = "";
  }
}
</script>
