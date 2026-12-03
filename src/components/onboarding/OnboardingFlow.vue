<template>
  <div
    class="relative isolate min-h-svh w-full flex flex-col overflow-y-auto"
    :style="backgroundStyle"
    data-testid="onboarding-flow"
  >
    <!-- Subtle Ambient Animated Background -->
    <div
      class="onboarding-ambient-bg fixed inset-0 overflow-hidden pointer-events-none z-0"
      aria-hidden="true"
    >
      <div class="onboarding-orb onboarding-orb--primary" />
      <div class="onboarding-orb onboarding-orb--secondary" />
      <div class="onboarding-orb onboarding-orb--mist" />
    </div>

    <!-- Top Bar -->
    <header class="sticky top-0 z-20 px-4 sm:px-6 py-3.5 backdrop-blur-md bg-[var(--app-header-bg)] border-b border-[var(--border)] flex items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <Button
          type="button"
          severity="secondary"
          variant="text"
          size="small"
          class="inline-flex items-center gap-1 px-2! text-xs! shrink-0"
          data-testid="onboarding-back-home"
          @click="goHome"
        >
          <ChevronLeft :size="15" />
          <span class="hidden sm:inline">
            {{ store.showOnboarding ? t("onboarding.backToIntro") : t("nav.overview") }}
          </span>
        </Button>

        <img
          src="/icon.svg"
          class="w-7 h-7 shrink-0"
          alt="App Icon"
        />
        <span class="text-base font-bold text-text truncate">
          {{ t("nav.brand") }}
        </span>
      </div>

      <div class="flex items-center gap-2">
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
          severity="primary"
          size="small"
          class="inline-flex items-center gap-1.5"
          data-testid="onboarding-signin"
          @click="auth.openAuthModal('signin')"
        >
          <LogIn :size="15" />
          <span>{{ t("auth.signIn") }}</span>
        </Button>

        <Button
          v-else-if="viewMode !== 'sync-ready' && !isNewProjectFlow"
          type="button"
          severity="secondary"
          variant="text"
          size="small"
          data-testid="onboarding-skip"
          @click="handleSkip"
        >
          {{ t("onboarding.skipForNow") }}
        </Button>
      </div>
    </header>

    <!-- Main Stage -->
    <main class="relative z-10 flex-1 w-full px-4 sm:px-6 py-6 sm:py-8 flex flex-col justify-center">
      <!-- 1. Welcome Choice View -->
      <OnboardingWelcome
        v-if="viewMode === 'welcome'"
        @choose-personal="requestModeSetup('personal')"
        @choose-business="requestModeSetup('business')"
        @choose-connect="requestConnect()"
      />

      <!-- 2. Connect to Existing Database View -->
      <Card v-else-if="viewMode === 'connect'" class="w-full max-w-2xl mx-auto">
        <template #content>
          <div class="space-y-5">
            <div class="space-y-1">
              <div class="flex items-center gap-2.5">
                <div class="w-10 h-10 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
                  <CloudDownload :size="20" />
                </div>
                <div>
                  <h1 class="text-2xl font-bold text-text m-0">
                    {{ t("onboarding.connectTitle") }}
                  </h1>
                  <p class="text-xs sm:text-sm text-muted m-0">
                    {{ t("onboarding.connectDescription") }}
                  </p>
                </div>
              </div>
            </div>

            <DatabaseConnectCard
              mode="onboarding"
              :has-existing-local-data="false"
              show-back
              @back="viewMode = 'welcome'"
              @connected="onDatabaseConnected"
            />
          </div>
        </template>
      </Card>

      <!-- 3. Guided 5-Step Configure From Scratch Wizard -->
      <div
        v-else-if="viewMode === 'setup'"
        class="w-full max-w-3xl mx-auto space-y-5"
      >
        <!-- Stepper Header -->
        <Card class="card-compact">
          <template #content>
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="font-semibold text-accent">
                  {{
                    t("onboarding.stepOf", {
                      current: setup.currentStepIndex.value + 1,
                      total: setup.steps.value.length,
                    })
                  }}
                </span>
                <span class="font-semibold text-text">
                  {{ stepLabel(setup.currentStepId.value) }}
                </span>
              </div>

              <!-- Progress Bar -->
              <ProgressBar :value="progressPercent" :showValue="false" class="h-1.5!" />

              <!-- Desktop Clickable Step Pills -->
              <div
                class="hidden sm:grid gap-1.5 pt-1"
                :class="setup.steps.value.length === 6 ? 'grid-cols-6' : 'grid-cols-5'"
              >
                <Button
                  v-for="(stepId, index) in setup.steps.value"
                  :key="stepId"
                  type="button"
                  size="small"
                  :severity="
                    index === setup.currentStepIndex.value
                      ? 'primary'
                      : 'secondary'
                  "
                  :variant="
                    index === setup.currentStepIndex.value ? undefined : 'text'
                  "
                  class="text-xs px-2! py-1.5! justify-center truncate"
                  @click="setup.goToStep(stepId)"
                >
                  <span class="truncate">{{ index + 1 }}. {{ stepLabel(stepId) }}</span>
                </Button>
              </div>
            </div>
          </template>
        </Card>

        <!-- Active Step Card -->
        <Card>
          <template #content>
            <OnboardingAccountsStep
              v-if="setup.currentStepId.value === 'accounts'"
              :setup="setup"
            />
            <OnboardingBudgetStep
              v-else-if="setup.currentStepId.value === 'budget'"
              :setup="setup"
            />
            <OnboardingCategoriesStep
              v-else-if="setup.currentStepId.value === 'categories'"
              :setup="setup"
            />
            <OnboardingFrequentStep
              v-else-if="
                setup.currentStepId.value === 'frequent' ||
                setup.currentStepId.value === 'business_overhead'
              "
              :setup="setup"
            />
            <OnboardingBusinessProfileStep
              v-else-if="setup.currentStepId.value === 'business_profile'"
              :setup="setup"
            />
            <OnboardingBusinessAccountsStep
              v-else-if="setup.currentStepId.value === 'business_accounts'"
              :setup="setup"
            />
            <OnboardingBusinessCatalogStep
              v-else-if="setup.currentStepId.value === 'business_catalog'"
              :setup="setup"
            />
            <OnboardingBusinessBillingStep
              v-else-if="setup.currentStepId.value === 'business_billing'"
              :setup="setup"
            />
            <OnboardingReviewStep
              v-else
              :setup="setup"
            />
          </template>
        </Card>

        <!-- Step Validation Warning (e.g. mandatory 30-day trial disclaimer) -->
        <Message v-if="setup.stepError.value" severity="warn" :closable="false">
          {{ setup.stepError.value }}
        </Message>

        <!-- Navigation Footer -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            class="inline-flex items-center gap-1.5 min-h-11"
            :disabled="setup.submitting.value"
            @click="handleBack"
          >
            <ArrowLeft :size="16" />
            <span>{{ t("onboarding.back") }}</span>
          </Button>

          <div class="flex items-center gap-2.5 ml-auto">
            <Button
              v-if="setup.isCurrentStepSkippable.value"
              type="button"
              severity="secondary"
              variant="text"
              class="min-h-11"
              @click="setup.nextStep()"
            >
              {{ t("onboarding.skipStep") }}
            </Button>

            <Button
              v-if="!setup.isLastStep.value"
              type="button"
              severity="primary"
              class="inline-flex items-center gap-1.5 min-h-11"
              data-testid="onboarding-next"
              @click="setup.nextStep()"
            >
              <span>{{ t("onboarding.next") }}</span>
              <ArrowRight :size="16" />
            </Button>

            <Button
              v-else
              type="button"
              severity="primary"
              class="inline-flex items-center gap-2 min-h-11"
              :disabled="setup.submitting.value"
              data-testid="onboarding-finish"
              @click="handleFinish"
            >
              <Loader2 v-if="setup.submitting.value" :size="16" class="animate-spin" />
              <Check v-else :size="16" />
              <span>
                {{
                  setup.submitting.value
                    ? t("onboarding.finishing")
                    : t("onboarding.finish")
                }}
              </span>
            </Button>
          </div>
        </div>
      </div>

      <!-- 4. Sync Ready Completion Screen (when user opted into Cloud Sync) -->
      <Card
        v-else
        class="w-full max-w-xl mx-auto border-[var(--success-border)]!"
      >
        <template #content>
          <div class="space-y-5 text-center">
            <div class="w-14 h-14 mx-auto rounded-2xl bg-[var(--success-bg)] text-accent flex items-center justify-center">
              <CheckCircle2 :size="30" />
            </div>

            <div class="space-y-2">
              <h1 class="text-2xl sm:text-3xl font-bold text-text m-0">
                {{ t("onboarding.syncReadyTitle") }}
              </h1>
              <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
                {{ t("onboarding.syncReadySubtitle") }}
              </p>
            </div>

            <Card class="card-inner text-left">
              <template #content>
                <div class="space-y-3">
                  <label for="onboarding-created-link" class="block text-xs font-medium text-muted">
                    {{ t("sync.privateLink") }}
                  </label>
                  <InputText
                    id="onboarding-created-link"
                    :modelValue="createdPrivateLink"
                    readonly
                    class="font-mono text-xs"
                    fluid
                  />
                  <div class="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      severity="secondary"
                      class="inline-flex items-center gap-2 min-h-11"
                      @click="copyCreatedLink"
                    >
                      <Check v-if="linkCopied" :size="16" />
                      <Copy v-else :size="16" />
                      <span>{{ linkCopied ? t("sync.copied") : t("sync.copyLink") }}</span>
                    </Button>
                  </div>
                  <p class="text-xs text-muted m-0">
                    {{ t("sync.linkNotice") }}
                  </p>
                </div>
              </template>
            </Card>

            <Button
              type="button"
              severity="primary"
              class="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-12 px-6"
              @click="finishAndOpenDashboard"
            >
              <span>{{ t("onboarding.openDashboard") }}</span>
              <ArrowRight :size="17" />
            </Button>
          </div>
        </template>
      </Card>
    </main>
  </div>
</template>

<script setup lang="ts">
/**
 * Top-level onboarding orchestrator managing Welcome, Connect Existing Device, Guided Setup Wizard, and Sync Ready stages.
 * Mounted by `src/views/OnboardingView.vue` (route `/onboarding`).
 * Connects to `useOnboardingSetup.ts` for wizard state/submission, `useAuth`, `useExpenses`, `useWorkspace`, and `src/lib/sync-link.ts`.
 */
import { computed, onMounted, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  CloudDownload,
  Copy,
  Languages,
  Loader2,
  LogIn,
} from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import ProgressBar from "primevue/progressbar";
import DatabaseConnectCard from "@/components/data/DatabaseConnectCard.vue";
import OnboardingWelcome from "@/components/onboarding/OnboardingWelcome.vue";
import OnboardingAccountsStep from "@/components/onboarding/OnboardingAccountsStep.vue";
import OnboardingBudgetStep from "@/components/onboarding/OnboardingBudgetStep.vue";
import OnboardingCategoriesStep from "@/components/onboarding/OnboardingCategoriesStep.vue";
import OnboardingFrequentStep from "@/components/onboarding/OnboardingFrequentStep.vue";
import OnboardingBusinessProfileStep from "@/components/onboarding/OnboardingBusinessProfileStep.vue";
import OnboardingBusinessAccountsStep from "@/components/onboarding/OnboardingBusinessAccountsStep.vue";
import OnboardingBusinessCatalogStep from "@/components/onboarding/OnboardingBusinessCatalogStep.vue";
import OnboardingBusinessBillingStep from "@/components/onboarding/OnboardingBusinessBillingStep.vue";
import OnboardingReviewStep from "@/components/onboarding/OnboardingReviewStep.vue";
import {
  useOnboardingSetup,
  type OnboardingStepId,
} from "@/composables/useOnboardingSetup";
import type { AppMode } from "@/lib/types";
import { useAuth } from "@/stores/auth";
import { useExpenses } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import { buildPrivateSyncLink } from "@/lib/sync-link";
import { useI18n } from "@/lib/i18n";

// --- Props, Stores & Wizard Context ---
defineProps<{
  backgroundStyle: Record<string, string>;
}>();

const auth = useAuth();
const store = useExpenses();
const workspace = useWorkspace();
const route = useRoute();
const router = useRouter();
const { t, locale, toggleLocale } = useI18n();
const setup = useOnboardingSetup();

// --- Local Navigation & Sync State ---
type ViewMode = "welcome" | "connect" | "setup" | "sync-ready";

const isNewProjectFlow = computed(() => route.query.action === "new-project");

const shouldOpenConnectInitially =
  auth.isAuthenticated &&
  (store.pendingConnection || route.query.view === "connect");

const viewMode = shallowRef<ViewMode>(
  shouldOpenConnectInitially ? "connect" : "welcome",
);
const pendingMode = shallowRef<AppMode | null>(null);
const pendingConnect = shallowRef(false);
const createdSyncKey = shallowRef("");
const linkCopied = shallowRef(false);

// --- Route Query Synchronization ---
// Deep links from `ProductIntroLanding.vue` or workspace switchers can pre-select connect or personal/business setup.
async function syncFromRouteQuery() {
  if (route.query.view === "connect") {
    if (!auth.isAuthenticated) {
      pendingConnect.value = true;
    } else {
      viewMode.value = "connect";
    }
    return;
  }

  const requestedMode = route.query.mode;
  if (requestedMode !== "personal" && requestedMode !== "business") return;

  // Users only have one personal workspace; if it already exists, load and open it instead of creating a duplicate.
  const canReusePersonalWorkspace =
    requestedMode === "personal" &&
    auth.isAuthenticated &&
    workspace.hasPersonalWorkspace &&
    Boolean(workspace.personalWorkspace);

  if (canReusePersonalWorkspace && workspace.personalWorkspace) {
    const loaded = await workspace.selectWorkspace(
      workspace.personalWorkspace.workspaceId,
    );
    if (loaded) {
      store.hydrateFromCloudWorkspace(loaded);
    }
    await router.replace("/");
    return;
  }

  requestModeSetup(requestedMode);
}

onMounted(() => {
  void syncFromRouteQuery();
});

watch(
  () => [route.query.mode, route.query.action, route.query.view] as const,
  () => {
    void syncFromRouteQuery();
  },
);

// --- Auth-Gated Flow Transitions ---
function goHome() {
  void router.push("/");
}

function handleSkip() {
  store.skipOnboarding();
  void router.replace("/");
}

function finishAndOpenDashboard() {
  store.closeOnboarding();
  void router.replace("/");
}

const progressPercent = computed(() =>
  Math.round(((setup.currentStepIndex.value + 1) / setup.steps.value.length) * 100),
);

function startModeSetup(mode: AppMode) {
  setup.selectMode(mode);
  viewMode.value = "setup";
}

function requestModeSetup(mode: AppMode) {
  if (!auth.isAuthenticated) {
    pendingMode.value = mode;
    pendingConnect.value = false;
    // Preserve chosen mode across auth & workspace resolution loading screens
    if (route.query.mode !== mode) {
      void router.replace({
        path: "/onboarding",
        query: { ...route.query, mode },
      });
    }
    auth.openAuthModal("signup");
    return;
  }
  startModeSetup(mode);
}

function requestConnect() {
  if (!auth.isAuthenticated) {
    pendingConnect.value = true;
    pendingMode.value = null;
    if (route.query.view !== "connect") {
      void router.replace({
        path: "/onboarding",
        query: { ...route.query, view: "connect" },
      });
    }
    auth.openAuthModal("signin");
    return;
  }
  viewMode.value = "connect";
}

// Resume the user's intended onboarding branch immediately after Firebase Auth completes.
watch(
  () => auth.isAuthenticated,
  (authenticated) => {
    if (!authenticated) {
      viewMode.value = "welcome";
      return;
    }
    if (pendingConnect.value || store.pendingConnection) {
      pendingConnect.value = false;
      pendingMode.value = null;
      viewMode.value = "connect";
      return;
    }
    if (pendingMode.value) {
      const nextMode = pendingMode.value;
      pendingMode.value = null;
      startModeSetup(nextMode);
    }
  },
);

watch(
  () => auth.authModalOpen,
  (isOpen) => {
    if (!isOpen && !auth.isAuthenticated) {
      pendingMode.value = null;
      pendingConnect.value = false;
    }
  },
);

// --- Stepper Controls & Final Submission ---
const createdPrivateLink = computed(() =>
  createdSyncKey.value
    ? buildPrivateSyncLink(
        createdSyncKey.value,
        location.origin,
        location.pathname,
      )
    : "",
);

function stepLabel(stepId: OnboardingStepId): string {
  return t(`onboarding.steps.${stepId}`);
}

function handleBack() {
  if (setup.isFirstStep.value) {
    if (isNewProjectFlow.value) {
      void router.push("/");
      return;
    }
    viewMode.value = "welcome";
    return;
  }
  setup.prevStep();
}

function onDatabaseConnected() {
  store.closeOnboarding();
  void router.replace("/");
}

async function handleFinish() {
  const result = await setup.submitSetup({
    createNewWorkspace: isNewProjectFlow.value,
  });
  if (!result) return;
  if (result.syncEnabled && result.syncKey) {
    createdSyncKey.value = result.syncKey;
    viewMode.value = "sync-ready";
    return;
  }
  void router.replace("/");
}

async function copyCreatedLink() {
  if (!createdPrivateLink.value) return;
  try {
    await navigator.clipboard.writeText(createdPrivateLink.value);
    store.message = t("sync.linkCopied");
    linkCopied.value = true;
    setTimeout(() => {
      linkCopied.value = false;
    }, 2500);
  } catch {
    // Readonly input is already visible for manual copy
  }
}
</script>

<style scoped>
.onboarding-orb {
  position: absolute;
  border-radius: 9999px;
  will-change: transform, opacity;
}

.onboarding-orb--primary {
  top: -18%;
  right: -12%;
  width: clamp(28rem, 58vw, 56rem);
  height: clamp(28rem, 58vw, 56rem);
  background: radial-gradient(
    circle at center,
    color-mix(in srgb, var(--accent) 16%, transparent) 0%,
    color-mix(in srgb, var(--accent) 6%, transparent) 42%,
    transparent 70%
  );
  animation: onboarding-drift-primary 26s ease-in-out infinite alternate;
}

.onboarding-orb--secondary {
  bottom: -22%;
  left: -14%;
  width: clamp(30rem, 62vw, 60rem);
  height: clamp(30rem, 62vw, 60rem);
  background: radial-gradient(
    circle at center,
    color-mix(in srgb, var(--green) 17%, transparent) 0%,
    color-mix(in srgb, var(--green) 6%, transparent) 44%,
    transparent 72%
  );
  animation: onboarding-drift-secondary 32s ease-in-out -10s infinite alternate;
}

.onboarding-orb--mist {
  top: 24%;
  left: 22%;
  width: clamp(24rem, 48vw, 46rem);
  height: clamp(24rem, 48vw, 46rem);
  background: radial-gradient(
    circle at center,
    rgba(216, 224, 220, 0.08) 0%,
    rgba(216, 224, 220, 0.03) 45%,
    transparent 70%
  );
  animation: onboarding-drift-mist 38s ease-in-out -18s infinite alternate;
}

@keyframes onboarding-drift-primary {
  0% {
    transform: translate3d(0, 0, 0) scale(1);
    opacity: 0.72;
  }
  50% {
    transform: translate3d(-4%, 5%, 0) scale(1.06);
    opacity: 0.95;
  }
  100% {
    transform: translate3d(-8%, 2%, 0) scale(0.98);
    opacity: 0.78;
  }
}

@keyframes onboarding-drift-secondary {
  0% {
    transform: translate3d(0, 0, 0) scale(1);
    opacity: 0.75;
  }
  50% {
    transform: translate3d(5%, -4%, 0) scale(1.05);
    opacity: 0.92;
  }
  100% {
    transform: translate3d(2%, -8%, 0) scale(0.97);
    opacity: 0.7;
  }
}

@keyframes onboarding-drift-mist {
  0% {
    transform: translate3d(-3%, 2%, 0) scale(0.96);
    opacity: 0.65;
  }
  50% {
    transform: translate3d(4%, -3%, 0) scale(1.04);
    opacity: 0.9;
  }
  100% {
    transform: translate3d(1%, 4%, 0) scale(0.98);
    opacity: 0.7;
  }
}

@media (prefers-reduced-motion: reduce) {
  .onboarding-orb {
    animation: none;
    will-change: auto;
  }
}
</style>
