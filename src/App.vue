<template>
  <div
    v-if="isAppLoading"
    class="min-h-svh w-full flex flex-col items-center justify-center gap-4 px-6 text-center"
    :style="appBackgroundStyle"
    role="status"
    aria-live="polite"
    aria-busy="true"
    data-testid="app-loading-screen"
  >
    <img src="/icon.svg" class="h-14 w-14 animate-pulse" alt="App Icon" />
    <div class="inline-flex items-center gap-2 text-sm font-medium text-muted">
      <Loader2 :size="16" class="animate-spin text-accent" />
      <span>{{ t("common.loadingWorkspace") }}</span>
    </div>
  </div>
  <template v-else>
    <RouterView v-if="route.path === '/onboarding'" />
    <ProductIntroLanding
      v-else-if="store.showOnboarding"
      :background-style="appBackgroundStyle"
    />
    <WorkspaceBlockedGate
      v-else-if="workspace.isHardBlocked"
      :background-style="appBackgroundStyle"
    />
    <SidebarLayout v-else class="max-h-svh relative!" :style="appBackgroundStyle">
    <SidebarBackdrop v-if="isMobile && open" class="absolute!" />

    <Sidebar
      id="menu-demo"
      :variant="isMobile ? 'sidebar' : 'inset'"
      :collapsible="isMobile ? 'offcanvas' : 'icon'"
      :overlay="isMobile"
      v-model:open="open"
    >
      <SidebarSpacer />
      <SidebarAside>
        <SidebarPanel
          :class="
            isMobile
              ? 'bg-[var(--surface-drawer)]/90! backdrop-blur-md'
              : 'bg-transparent!'
          "
        >
          <SidebarHeader>
            <SidebarMenu>
              <SidebarMenuItem>
                <div
                  class="flex w-full items-center gap-2"
                  :class="
                    !isMobile && !open
                      ? 'flex-col justify-center'
                      : 'flex-row justify-between'
                  "
                >
                  <img
                    src="/icon.svg"
                    :class="
                      !isMobile && !open
                        ? 'h-8 w-8 shrink-0'
                        : 'h-12 w-12 shrink-0'
                    "
                    alt="App Icon"
                  />
                  <SidebarTrigger
                    v-if="!isMobile"
                    v-tooltip.right="{ value: sidebarToggleLabel, showDelay: 250 }"
                    target="menu-demo"
                    variant="text"
                    severity="secondary"
                    :aria-label="sidebarToggleLabel"
                    :title="sidebarToggleLabel"
                    data-testid="desktop-sidebar-toggle"
                    class="shrink-0"
                  >
                    <PanelLeftClose v-if="open" :size="20" />
                    <PanelLeftOpen v-else :size="20" />
                  </SidebarTrigger>
                </div>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem v-for="item in navigation" :key="item.path">
                    <SidebarMenuButton :is-active="currentTab === item.path">
                      <RouterLink
                        :to="item.path"
                        :aria-label="item.label"
                        :class="{ active: currentTab === item.path }"
                        class="inline-flex w-full min-w-0 items-center gap-2.5 whitespace-nowrap"
                      >
                        <component
                          :is="item.icon"
                          :size="18"
                          class="shrink-0"
                        />
                        <span class="truncate">{{ item.label }}</span>
                      </RouterLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup class="mt-3">
              <SidebarGroupLabel>
                <span>{{ t("nav.settingsGroup") }}</span>
              </SidebarGroupLabel>
              <SidebarGroupAction
                :title="t('nav.settingsOverview')"
                :aria-label="t('nav.settingsOverview')"
                @click="router.push('/settings')"
              >
                <ChevronRight :size="15" />
              </SidebarGroupAction>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem
                    v-for="item in settingsNavigation"
                    :key="item.path"
                  >
                    <SidebarMenuButton :is-active="currentTab === item.path">
                      <RouterLink
                        :to="item.path"
                        :aria-label="item.label"
                        :class="{ active: currentTab === item.path }"
                        class="inline-flex w-full min-w-0 items-center gap-2.5 whitespace-nowrap"
                      >
                        <component
                          :is="item.icon"
                          :size="18"
                          class="shrink-0"
                        />
                        <span class="truncate">{{ item.label }}</span>
                      </RouterLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarAccountMenu :expanded="isMobile || open" />
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
          <SidebarRail />
        </SidebarPanel>
      </SidebarAside>
    </Sidebar>

    <SidebarMain class="overflow-hidden bg-[var(--app-workspace-bg)]! border border-white/10">
      <div
        class="workspace-scroll flex-1 overflow-y-auto flex flex-col px-3.5 sm:px-4 gap-3 sm:gap-4"
        :class="isMobile ? MOBILE_DOCK_CONTENT_PADDING : 'pb-4'"
      >
        <div
          class="page-heading sticky top-0 z-10 -mx-3.5 sm:-mx-4 px-3.5 sm:px-4 py-3 backdrop-blur-md bg-[var(--app-header-bg)] border-b border-[var(--border)] flex items-center justify-between gap-2.5"
        >
          <div class="flex items-center gap-2 min-w-0">
            <SidebarTrigger
              v-if="isMobile"
              v-tooltip.bottom="{ value: sidebarToggleLabel, showDelay: 250 }"
              target="menu-demo"
              variant="text"
              severity="secondary"
              :aria-label="sidebarToggleLabel"
              :title="sidebarToggleLabel"
              data-testid="mobile-sidebar-toggle"
              class="shrink-0"
            >
              <Menu :size="20" />
            </SidebarTrigger>
            <Button
              v-if="backNavigation"
              asChild
              v-slot="slotProps"
              severity="secondary"
              variant="text"
              size="small"
              rounded
            >
              <RouterLink
                :to="backNavigation.to"
                :class="[
                  slotProps.class,
                  'inline-flex items-center gap-0.5 text-accent! text-xs! font-semibold! no-underline shrink-0 px-2.5! py-1!',
                ]"
                :aria-label="`${t('common.back')} (${backNavigation.label})`"
              >
                <ChevronLeft :size="15" />
                <span class="hidden sm:inline">{{ backNavigation.label }}</span>
              </RouterLink>
            </Button>
            <h1
              class="text-xl sm:text-3xl font-bold tracking-tight m-0 truncate"
            >
              {{ pageHeading }}
            </h1>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <Button
              v-if="route.path === '/'"
              type="button"
              severity="secondary"
              variant="outlined"
              class="rounded-full! px-2.5! sm:px-3! py-2! text-xs! sm:text-sm! font-semibold! inline-flex items-center gap-1.5"
              :aria-label="t('customizer.openButton')"
              :title="t('customizer.openButton')"
              data-testid="customize-dashboard-btn"
              @click="uiPrefs.openCustomizer('layout')"
            >
              <SlidersHorizontal :size="15" />
              <span class="hidden sm:inline">{{ t("customizer.openButton") }}</span>
            </Button>
            <!-- Icon-only below sm so long page titles are not truncated on phones -->
            <template v-if="store.isBusinessMode">
              <Button
                type="button"
                severity="secondary"
                variant="outlined"
                class="quick-payment-btn rounded-full! px-2.5! sm:px-3! py-2! text-xs! sm:text-sm! font-semibold! inline-flex items-center gap-1.5"
                :aria-label="t('quickPayment.button')"
                :title="t('quickPayment.button')"
                data-testid="header-quick-payment"
                @click="store.openQuickPayment('out')"
              >
                <ArrowLeftRight :size="16" />
                <span class="hidden sm:inline">{{ t("quickPayment.button") }}</span>
              </Button>
              <Button
                class="record-sale rounded-full! px-3! sm:px-3.5! py-2! text-xs! sm:text-sm! font-semibold!"
                :aria-label="t('business.recordSale')"
                :title="t('business.recordSale')"
                @click="store.openSale()"
              >
                <Plus :size="17" />
                <span class="hidden sm:inline">{{ t("business.recordSale") }}</span>
              </Button>
            </template>
            <Button
              v-else
              class="add-expense rounded-full! px-3! sm:px-3.5! py-2! text-xs! sm:text-sm! font-semibold!"
              :aria-label="t('common.addExpense')"
              :title="t('common.addExpense')"
              @click="store.openExpense()"
            >
              <Plus :size="17" />
              <span class="hidden sm:inline">{{ t("common.addExpense") }}</span>
            </Button>
          </div>
        </div>

        <!-- Platform Owner Impersonation Session Banner -->
        <Message
          v-if="workspace.impersonation"
          severity="warn"
          :closable="false"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 w-full text-xs">
            <div class="flex items-center gap-2 min-w-0">
              <Shield :size="16" class="shrink-0" />
              <span class="font-semibold truncate">
                {{
                  t("admin.impersonationBanner", {
                    store: workspace.impersonation.workspaceName,
                    mode: workspace.impersonation.writeEnabled
                      ? t("admin.writeEnabled")
                      : t("admin.readOnly"),
                  })
                }}
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
              <Button
                type="button"
                size="small"
                :severity="workspace.impersonation.writeEnabled ? 'danger' : 'secondary'"
                variant="outlined"
                @click="workspace.toggleImpersonationWrite()"
              >
                {{
                  workspace.impersonation.writeEnabled
                    ? t("admin.switchReadOnly")
                    : t("admin.enableWriteAccess")
                }}
              </Button>
              <Button
                type="button"
                size="small"
                severity="primary"
                @click="exitImpersonationToAdmin"
              >
                {{ t("admin.returnBackoffice") }}
              </Button>
            </div>
          </div>
        </Message>

        <EmailVerificationGate />

        <!-- Global Announcement or Per-Store Support Banner -->
        <Message
          v-if="workspace.platformConfig.globalAnnouncement?.message"
          :severity="workspace.platformConfig.globalAnnouncement.severity"
          :closable="false"
        >
          <span class="text-xs">{{ workspace.platformConfig.globalAnnouncement.message }}</span>
        </Message>
        <Message
          v-if="workspace.activeWorkspace?.supportBanner?.message"
          :severity="workspace.activeWorkspace.supportBanner.severity"
          :closable="false"
        >
          <span class="text-xs">{{ workspace.activeWorkspace.supportBanner.message }}</span>
        </Message>

        <!-- Business Trial Countdown / Past-Due / Read-Only Action Banner -->
        <Message
          v-if="businessLifecycleBanner"
          :severity="businessLifecycleBanner.severity"
          :closable="false"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 w-full text-xs">
            <span>{{ businessLifecycleBanner.message }}</span>
            <Button
              v-if="route.path !== '/settings/billing' && workspace.can('manage_billing')"
              type="button"
              size="small"
              severity="primary"
              @click="router.push('/settings/billing')"
            >
              {{ t("billing.activatePlanCta") }}
            </Button>
          </div>
        </Message>

        <div
          v-if="
            !route.path.startsWith('/settings') &&
            !['/shops', '/products', '/chat', '/plan', '/docs', '/admin'].includes(route.path)
          "
          class="grid sm:inline-flex flex-wrap items-end gap-2.5 p-2.5 sm:p-0 rounded-2xl sm:rounded-none bg-[var(--surface)]/70 sm:bg-transparent border border-[var(--border)] sm:border-0"
          :class="store.modeConfig.showUsdDisplayToggle ? 'grid-cols-2' : 'grid-cols-1'"
        >
          <div class="flex flex-col gap-1 text-[11px] sm:text-xs font-medium text-muted min-w-0">
            <label for="month-input">{{ t("common.month") }}</label>
            <DatePicker
              v-model="selectedMonth"
              view="month"
              inputId="month-input"
              dateFormat="mm/yy"
              :manualInput="false"
              fluid
            />
          </div>
          <div
            v-if="store.modeConfig.showUsdDisplayToggle"
            class="flex flex-col gap-1 text-[11px] sm:text-xs font-medium text-muted min-w-0"
          >
            <label for="currency-input">{{ t("common.display") }}</label>
            <Select
              v-model="store.currency"
              inputId="currency-input"
              :options="store.currencyOptions"
              optionLabel="label"
              optionValue="value"
              optionDisabled="disabled"
              aria-label="View currency"
              fluid
            />
          </div>
        </div>

        <p
          v-if="store.currency === 'USD'"
          class="text-xs text-muted flex flex-wrap items-center gap-2 m-0"
        >
          <span>
            {{ store.rates.status }} · {{ store.rates.date }} · 1 NZD =
            {{ store.rates.rate }} USD
          </span>
          <Button
            type="button"
            variant="link"
            size="small"
            class="p-0! h-auto!"
            @click="store.rates.refresh"
          >
            {{ t("common.refreshRate") }}
          </Button>
        </p>

        <div v-if="!store.syncConnected && !workspace.activeWorkspace" class="shrink-0">
          <Button
            asChild
            v-slot="slotProps"
            severity="success"
            variant="outlined"
            size="small"
            rounded
          >
            <RouterLink
              :class="[
                slotProps.class,
                'inline-flex w-fit items-center gap-1.5 text-xs! font-semibold! no-underline',
              ]"
              to="/settings/data"
            >
              {{ store.syncKey ? store.syncStatus : t("common.connectDevices") }}
            </RouterLink>
          </Button>
        </div>

        <Message v-if="store.error || workspace.error" severity="error" :closable="false">
          {{ store.error || workspace.error }}
        </Message>

        <Message
          v-if="store.expenses.some((expense) => expense.currency === 'USD')"
          severity="warn"
          :closable="false"
        >
          <div class="flex flex-wrap items-center gap-2">
            <span>{{ t("common.currencyExcludedNotice") }}</span>
            <Button
              type="button"
              variant="link"
              size="small"
              class="p-0! h-auto!"
              @click="store.migrateUSD"
            >
              {{ t("common.convertWithRate") }}
            </Button>
          </div>
        </Message>

        <RouterView />
      </div>

      <ExpenseForm
        v-if="store.editor"
        :key="store.editor === 'new' ? 'new' : store.editor.id"
        :expense="store.editor === 'new' ? undefined : store.editor"
        @close="
          store.editor = null;
          store.repeat = null;
        "
      />

      <SaleForm
        v-if="store.saleEditor"
        :key="store.saleEditor === 'new' ? 'new-sale' : store.saleEditor.id"
        :existing="store.saleEditor === 'new' ? undefined : store.saleEditor"
        @close="store.saleEditor = null"
      />

      <IncomeForm
        v-if="store.incomeEditor"
        :key="store.incomeEditor === 'new' ? 'new-income' : store.incomeEditor.id"
        :existing="store.incomeEditor === 'new' ? undefined : store.incomeEditor"
        :default-account-id="store.incomeDefaultAccountId ?? undefined"
        @close="store.incomeEditor = null"
      />

      <DailyCloseDrawer v-if="store.isBusinessMode" />
      <QuickPaymentDrawer v-if="store.isBusinessMode" />

      <DashboardCustomizer />

      <!-- Hidden while the drawer is open so it does not float above the backdrop -->
      <MobileDockBar
        v-if="isMobile"
        v-show="!open"
        :items="mobileDockItems"
        :current-path="currentTab"
        :label="t('nav.mobileDockLabel')"
      />

      <Toast
        position="bottom-center"
        :class="isMobile ? MOBILE_DOCK_TOAST_OFFSET : ''"
      />

      <Toast
        group="pwa-update"
        position="bottom-right"
        :class="isMobile ? MOBILE_DOCK_TOAST_OFFSET : ''"
      >
        <template #message="slotProps">
          <div class="flex flex-col gap-2.5 flex-1">
            <span class="text-sm font-medium">{{ slotProps.message.summary }}</span>
            <div>
              <Button
                type="button"
                severity="primary"
                size="small"
                :disabled="!!store.editor"
                @click="updateServiceWorker()"
              >
                {{ t("common.update") }}
              </Button>
            </div>
          </div>
        </template>
      </Toast>

      <ConfirmDialog />
    </SidebarMain>
    </SidebarLayout>
  </template>

  <AuthModal />
</template>

<script setup lang="ts">
/**
 * Root application shell: orchestrates auth/workspace loading, onboarding & hard-block gates,
 * adaptive background theming, responsive PrimeVue sidebar + mobile dock, global entry drawers,
 * and mode/role route enforcement.
 *
 * Connected to:
 * - Stores: `src/stores/expenses.ts`, `src/stores/auth.ts`, `src/stores/workspace.ts`, `src/stores/ui-preferences.ts`.
 * - Mode/RBAC config: `src/lib/modes.ts` (`primaryNav`, `settingsNav`, `mobileDock`) and `src/lib/saas-types.ts`.
 * - Global drawers/modals: `ExpenseForm`, `SaleForm`, `IncomeForm`, `DailyCloseDrawer`, `QuickPaymentDrawer`, `AuthModal`.
 */
import { provide, watch, watchEffect, computed, shallowRef, onMounted, onBeforeUnmount, type Component } from "vue";
import { useRoute, useRouter, RouterLink } from "vue-router";
import { useRegisterSW } from "virtual:pwa-register/vue";
import {
  LayoutDashboard,
  Receipt,
  ChartNoAxesCombined,
  Plus,
  Store,
  Scale,
  Sparkles,
  Wallet,
  Tags,
  CalendarClock,
  Bot,
  Database,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronLeft,
  ChevronRight,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Target,
  BadgeDollarSign,
  Package,
  Truck,
  Building2,
  ArrowLeftRight,
  CreditCard,
  Users,
  BookOpen,
  Shield,
  Loader2,
} from "lucide-vue-next";
import ExpenseForm from "@/components/ExpenseForm.vue";
import SaleForm from "@/components/business/SaleForm.vue";
import DailyCloseDrawer from "@/components/business/DailyCloseDrawer.vue";
import QuickPaymentDrawer from "@/components/business/QuickPaymentDrawer.vue";
import IncomeForm from "@/components/IncomeForm.vue";
import AuthModal from "@/components/auth/AuthModal.vue";
import EmailVerificationGate from "@/components/auth/EmailVerificationGate.vue";
import SidebarAccountMenu from "@/components/SidebarAccountMenu.vue";
import DashboardCustomizer from "@/components/DashboardCustomizer.vue";
import MobileDockBar from "@/components/MobileDockBar.vue";
import ProductIntroLanding from "@/components/onboarding/ProductIntroLanding.vue";
import WorkspaceBlockedGate from "@/components/billing/WorkspaceBlockedGate.vue";
import { useSidebarSwipe } from "@/composables/useSidebarSwipe";
import { useExpenses } from "@/stores/expenses";
import { useAuth } from "@/stores/auth";
import { useWorkspace } from "@/stores/workspace";
import { useUiPreferences } from "@/stores/ui-preferences";
import { buildAppBackgroundStyle } from "@/lib/dashboard-layout";
import { useI18n } from "@/lib/i18n";
import {
  isRouteAllowedInMode,
  normalizeRoutePath,
  type ModeNavItem,
} from "@/lib/modes";
import { canAccessRouteForRole } from "@/lib/saas-types";
import DatePicker from "primevue/datepicker";
import Select from "primevue/select";
import Button from "primevue/button";
import Message from "primevue/message";
import Toast from "primevue/toast";
import ConfirmDialog from "primevue/confirmdialog";
import { useToast } from "primevue/usetoast";
import SidebarLayout from "primevue/sidebarlayout";
import SidebarMain from "primevue/sidebarmain";
import Sidebar from "primevue/sidebar";
import SidebarBackdrop from "primevue/sidebarbackdrop";
import SidebarSpacer from "primevue/sidebarspacer";
import SidebarAside from "primevue/sidebaraside";
import SidebarPanel from "primevue/sidebarpanel";
import SidebarHeader from "primevue/sidebarheader";
import SidebarContent from "primevue/sidebarcontent";
import SidebarFooter from "primevue/sidebarfooter";
import SidebarGroup from "primevue/sidebargroup";
import SidebarGroupAction from "primevue/sidebargroupaction";
import SidebarGroupLabel from "primevue/sidebargrouplabel";
import SidebarGroupContent from "primevue/sidebargroupcontent";
import SidebarMenu from "primevue/sidebarmenu";
import SidebarMenuItem from "primevue/sidebarmenuitem";
import SidebarMenuButton from "primevue/sidebarmenubutton";
import SidebarRail from "primevue/sidebarrail";
import SidebarTrigger from "primevue/sidebartrigger";

// --- Stores & Routing ---
const store = useExpenses();
const auth = useAuth();
const workspace = useWorkspace();
const uiPrefs = useUiPreferences();

// --- Workspace Lifecycle & Impersonation ---
const isAppLoading = computed(() => workspace.isResolvingWorkspace);

async function exitImpersonationToAdmin() {
  await workspace.exitImpersonation();
  await router.push("/admin");
}

// Mirrors `src/stores/workspace.ts` lifecycle states and `functions/src/billing.ts`
// so trial countdowns and overdue/read-only alerts surface consistently across routes.
const businessLifecycleBanner = computed<{
  severity: "info" | "warn" | "error";
  message: string;
} | null>(() => {
  const ws = workspace.activeWorkspace;
  if (!ws || ws.mode !== "business" || workspace.impersonation) return null;
  if (ws.lifecycleStatus === "read_only") {
    return {
      severity: "error",
      message: t("billing.bannerReadOnlyTitle") + " — " + t("billing.bannerReadOnlyDetail"),
    };
  }
  if (ws.lifecycleStatus === "paused") {
    return {
      severity: "warn",
      message: t("billing.bannerPausedDetail"),
    };
  }
  if (ws.lifecycleStatus === "past_due") {
    return {
      severity: "warn",
      message: t("billing.bannerOverdueTitle", { days: ws.billing.overdueDays || 1 }),
    };
  }
  if (ws.lifecycleStatus === "trial" && workspace.isTrialEndingSoon && workspace.trialDaysRemaining !== null) {
    return {
      severity: workspace.trialDaysRemaining <= 3 ? "warn" : "info",
      message: t("billing.trialCountdownBanner", {
        days: workspace.trialDaysRemaining,
        plan: ws.billing.planName,
      }),
    };
  }
  return null;
});
const route = useRoute();
const router = useRouter();
const toast = useToast();
const { t } = useI18n();

// --- Responsive Sidebar & Swipe Gestures ---
// The mobile dock grows by the iOS home-indicator inset, so content padding and
// floating toasts must include it or they end up hidden behind the dock.
const MOBILE_DOCK_CONTENT_PADDING = "pb-[calc(env(safe-area-inset-bottom,0px)+6rem)]";
const MOBILE_DOCK_TOAST_OFFSET = "bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)]!";

const isMobile = shallowRef(false);
const open = shallowRef(true);
const isSwipeDisabled = computed(
  () =>
    isAppLoading.value ||
    route.path === "/onboarding" ||
    store.showOnboarding ||
    workspace.isHardBlocked ||
    Boolean(store.editor),
);

useSidebarSwipe({
  isMobile,
  isOpen: open,
  disabled: isSwipeDisabled,
  onOpen: () => {
    open.value = true;
  },
  onClose: () => {
    open.value = false;
  },
});

// --- Adaptive Surface Background & CSS Variables ---
const GRAIN_SVG_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23grain)' opacity='0.075'/%3E%3C/svg%3E";

const DEFAULT_APP_BACKGROUND_STYLE: Record<string, string> = {
  "--surface": "color-mix(in srgb, #16201d 64%, transparent)",
  "--surface-card": "color-mix(in srgb, #1c2220 54%, rgba(255, 255, 255, 0.05))",
  "--surface-card-hover": "color-mix(in srgb, #1c2220 60%, rgba(255, 255, 255, 0.09))",
  "--surface-drawer": "color-mix(in srgb, #16201d 94%, #060908)",
  "--surface-drawer-border": "rgba(255, 255, 255, 0.14)",
  "--input-bg": "color-mix(in srgb, #16201d 76%, rgba(0, 0, 0, 0.24))",
  "--pill-bg": "color-mix(in srgb, #1c2220 68%, rgba(255, 255, 255, 0.08))",
  "--app-workspace-bg": "color-mix(in srgb, #16201d 44%, transparent)",
  "--app-header-bg": "color-mix(in srgb, #16201d 84%, transparent)",
  "--p-sidebar-layout-background": "transparent",
  "--p-sidebar-main-inset-background": "#16201d",
  backgroundColor: "#1c2220",
  backgroundImage: [
    `url("${GRAIN_SVG_DATA_URI}")`,
    "radial-gradient(circle at 14% 12%, rgba(216, 224, 220, 0.16) 0%, transparent 46%)",
    "radial-gradient(circle at 86% 16%, color-mix(in srgb, var(--accent) 16%, transparent) 0%, transparent 52%)",
    "radial-gradient(circle at 76% 88%, color-mix(in srgb, var(--green) 18%, transparent) 0%, transparent 56%)",
    "radial-gradient(circle at 24% 82%, rgba(164, 176, 170, 0.13) 0%, transparent 50%)",
    "linear-gradient(135deg, #28302d 0%, #1f2724 38%, #182420 72%, #141a18 100%)",
  ].join(", "),
  backgroundRepeat:
    "repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat",
  backgroundSize:
    "160px 160px, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%",
};

const appBackgroundStyle = computed<Record<string, string>>(() => {
  if (uiPrefs.backgroundPreset === "emerald-forest") {
    return DEFAULT_APP_BACKGROUND_STYLE;
  }
  return buildAppBackgroundStyle(
    uiPrefs.backgroundPreset,
    uiPrefs.customGradient,
    GRAIN_SVG_DATA_URI,
  );
});

provide("appBackgroundStyle", appBackgroundStyle);

// Sync adaptive surface CSS custom properties onto :root so teleported
// PrimeVue overlays (Drawer, Dialog, Select, DatePicker, Toast) match the background.
watchEffect(() => {
  if (typeof document === "undefined") return;
  const rootStyle = document.documentElement.style;
  for (const [key, value] of Object.entries(appBackgroundStyle.value)) {
    if (key.startsWith("--")) {
      rootStyle.setProperty(key, value);
    }
  }
});

// --- Global Keyboard Shortcuts & Viewport Listeners ---
const sidebarToggleLabel = computed(() => {
  const actionLabel = open.value ? t("nav.collapseSidebar") : t("nav.expandSidebar");
  const shortcutHint = isMobile.value ? "" : " (⌘B / Ctrl+B)";
  return `${actionLabel}${shortcutHint}`;
});
let mql: MediaQueryList | null = null;
let onMqlChange: ((event: MediaQueryListEvent) => void) | null = null;

function handleGlobalKeydown(event: KeyboardEvent) {
  // Toggle sidebar via Cmd+B (macOS) or Ctrl+B / Ctrl+\ / Cmd+\
  const isBKey = event.key === "b" || event.key === "B" || event.code === "KeyB";
  const isBackslashKey = event.key === "\\" || event.code === "Backslash";
  const isModifierPressed = event.metaKey || event.ctrlKey;

  if (isModifierPressed && !event.altKey && (isBKey || isBackslashKey)) {
    const target = event.target as HTMLElement | null;
    const isEditingText =
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable);
    // Avoid hijacking Ctrl+B inside editable inputs/textareas.
    if (isEditingText && isBKey && !event.metaKey) {
      return;
    }
    event.preventDefault();
    open.value = !open.value;
  }
}

onMounted(() => {
  if (typeof window !== "undefined") {
    window.addEventListener("keydown", handleGlobalKeydown);
  }
  if (store.pendingConnection) {
    if (store.showOnboarding && route.path !== "/onboarding") {
      void router.replace({ path: "/onboarding", query: { view: "connect" } });
    } else if (!store.showOnboarding && route.path !== "/settings/data") {
      void router.replace("/settings/data");
    }
  }
  if (typeof window === "undefined" || !window.matchMedia) return;
  mql = window.matchMedia("(max-width: 1023px)");
  isMobile.value = mql.matches;
  open.value = !isMobile.value;
  onMqlChange = (event: MediaQueryListEvent) => {
    isMobile.value = event.matches;
    open.value = !event.matches;
  };
  mql.addEventListener("change", onMqlChange);
});

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", handleGlobalKeydown);
  }
  if (mql && onMqlChange) {
    mql.removeEventListener("change", onMqlChange);
  }
});

// --- Navigation & Mode Routing ---
const NAV_ICONS: Record<ModeNavItem["iconName"], Component> = {
  LayoutDashboard,
  Receipt,
  ChartNoAxesCombined,
  Sparkles,
  Scale,
  Store,
  Target,
  BadgeDollarSign,
  Package,
  Truck,
  Wallet,
  Tags,
  CalendarClock,
  Bot,
  Database,
  Settings: SettingsIcon,
  Building2,
  CreditCard,
  Users,
  BookOpen,
  Shield,
};

function resolveNavItems(items: readonly ModeNavItem[]) {
  // Filter by role permissions when signed into a cloud workspace so staff/viewers
  // do not see links that `router.beforeEach` (`src/main.ts`) immediately rejects.
  const visibleItems = workspace.activeWorkspace
    ? items.filter((item) =>
        canAccessRouteForRole(
          item.path,
          workspace.activeRole,
          workspace.isPlatformOwner,
        ),
      )
    : items;

  return visibleItems.map((item) => ({
    path: item.path,
    label: t(item.labelKey),
    icon: NAV_ICONS[item.iconName],
  }));
}

const currentTab = computed(() => route.path);

const navigation = computed(() =>
  resolveNavItems(store.modeConfig.primaryNav),
);

const mobileDockItems = computed(() =>
  resolveNavItems(store.modeConfig.mobileDock),
);

const backNavigation = computed<{ to: string; label: string } | null>(() => {
  if (route.path.startsWith("/settings/")) {
    return { to: "/settings", label: t("nav.settingsGroup") };
  }
  if (route.path === "/shops") {
    return {
      to: "/products",
      label: t(store.modeConfig.terminology.productsNavKey),
    };
  }
  return null;
});

const settingsNavigation = computed(() =>
  resolveNavItems(store.modeConfig.settingsNav),
);

const pageHeading = computed(() => {
  const navMatch = [
    ...store.modeConfig.primaryNav,
    ...store.modeConfig.settingsNav,
  ].find((item) => item.path === route.path);
  if (navMatch) return t(navMatch.labelKey);
  const key = route.meta.titleKey as string | undefined;
  if (key) return t(key);
  return (route.meta.title as string) || t("nav.overview");
});

// --- Route Sync, Scroll Reset & PWA Update Toasts ---
// Reactive counterpart to `router.beforeEach` (`src/main.ts`): handles async
// workspace/mode/role changes after initial mount without needing a full reload.
watch(
  () => [
    isAppLoading.value,
    route.path,
    workspace.activeWorkspace?.mode ?? store.mode,
    workspace.activeRole,
    workspace.isPlatformOwner,
  ] as const,
  ([resolving, path, activeMode, activeRole, isOwner]) => {
    if (resolving) return;
    const normalized = normalizeRoutePath(path);
    if (normalized === "/") return;
    if (normalized === "/admin") {
      if (!isOwner) {
        void router.replace("/");
      }
      return;
    }
    if (
      workspace.activeWorkspace &&
      !canAccessRouteForRole(normalized, activeRole, isOwner)
    ) {
      void router.replace("/");
      return;
    }
    if (!isRouteAllowedInMode(normalized, activeMode)) {
      void router.replace("/");
    }
  },
  { immediate: true },
);

watch(
  () => route.path,
  () => {
    if (isMobile.value) {
      open.value = false;
    }
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
    if (typeof document !== "undefined") {
      const workspace = document.querySelector(".workspace-scroll, .workspace");
      if (workspace) {
        workspace.scrollTop = 0;
        workspace.scrollLeft = 0;
      }
    }
  },
);

const { needRefresh, updateServiceWorker } = useRegisterSW();
watch(
  () => store.message,
  (value) => {
    if (!value) return;
    toast.add({
      severity: "secondary",
      summary: value,
      life: 3500,
    });
    store.message = "";
  },
);

watch(
  needRefresh,
  (available) => {
    if (!available) return;
    toast.add({
      group: "pwa-update",
      severity: "info",
      summary: t("common.updateAvailable"),
    });
  },
  { immediate: true },
);

// --- Month Selector Adapter ---
const selectedMonth = computed<Date | null>({
  get() {
    if (!store.month) return null;
    const parts = store.month.split("-");
    if (parts.length < 2) return null;
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    if (isNaN(year) || isNaN(month) || month < 1 || month > 12) return null;
    return new Date(year, month - 1, 1);
  },
  set(val: Date | null) {
    if (val instanceof Date && !isNaN(val.getTime())) {
      const year = val.getFullYear();
      const monthNumber = val.getMonth() + 1;
      const formattedMonth = String(monthNumber).padStart(2, "0");
      store.month = `${year}-${formattedMonth}`;
    } else {
      store.month = new Date().toLocaleDateString("en-CA").slice(0, 7);
    }
  },
});
</script>
