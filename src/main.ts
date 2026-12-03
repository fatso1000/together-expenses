/**
 * Application entry point: configures PrimeVue 5 (Aura dark theme + DrawerPreset),
 * Pinia stores, Vue Router with mode/role/platform-owner navigation guards, and i18n.
 *
 * Connected to:
 * - Mounts `src/App.vue` and routes to `src/views/*.vue` and `src/views/settings/*.vue`.
 * - Enforces mode and RBAC route boundaries via `src/lib/modes.ts` and `src/lib/saas-types.ts`.
 * - Reads workspace/auth state from `src/stores/workspace.ts` and `src/stores/expenses.ts`.
 */
import { createApp } from "vue";
import { createPinia, getActivePinia } from "pinia";
import { createRouter, createWebHashHistory } from "vue-router";
import App from "@/App.vue";
import Dashboard from "@/views/Dashboard.vue";
import Expenses from "@/views/Expenses.vue";
import MoneyPlan from "@/views/MoneyPlan.vue";
import Sales from "@/views/Sales.vue";
import Reports from "@/views/Reports.vue";
import AiChat from "@/views/AiChat.vue";
import Products from "@/views/Products.vue";
import Shops from "@/views/Shops.vue";
import Settings from "@/views/Settings.vue";
import AccountsSettings from "@/views/settings/AccountsSettings.vue";
import CategoriesSettings from "@/views/settings/CategoriesSettings.vue";
import FrequentPaymentsSettings from "@/views/settings/FrequentPaymentsSettings.vue";
import AiSettings from "@/views/settings/AiSettings.vue";
import DataSettings from "@/views/settings/DataSettings.vue";
import BillingSettings from "@/views/settings/BillingSettings.vue";
import TeamSettings from "@/views/settings/TeamSettings.vue";
import DocsSupport from "@/views/DocsSupport.vue";
import AdminBackoffice from "@/views/AdminBackoffice.vue";
import Onboarding from "@/views/Onboarding.vue";
import { i18nPlugin } from "@/lib/i18n";
import { isRouteAllowedInMode, normalizeRoutePath } from "@/lib/modes";
import { canAccessRouteForRole } from "@/lib/saas-types";
import { readData } from "@/lib/storage";
import { useExpenses } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import "@/styles.css";
import PrimeVue from "primevue/config";
import ToastService from "primevue/toastservice";
import ConfirmationService from "primevue/confirmationservice";
import Tooltip from "primevue/tooltip";
import { definePreset } from "@primeuix/themes";
import Aura from "@primeuix/themes/aura";
import { DrawerPreset } from "@/theme";

// --- PrimeVue Theme Configuration ---
// Permanent dark theme preset paired with `index.html` (`class="p-dark"`).
const ExpensesTheme = definePreset(Aura, {
  ...DrawerPreset,
  semantic: {
    ...DrawerPreset.semantic,
    typography: {
      fontFamily: "'Meiryo UI', Meiryo, sans-serif",
    },
  },
});

// --- Router Definition & Route Metadata ---
export const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior() {
    return { top: 0, left: 0 };
  },
  routes: [
    {
      path: "/",
      component: Dashboard,
      meta: { titleKey: "nav.overview", title: "Overview" },
    },
    {
      path: "/expenses",
      component: Expenses,
      meta: { titleKey: "nav.expenses", title: "Expenses" },
    },
    {
      path: "/plan",
      component: MoneyPlan,
      meta: { titleKey: "nav.moneyPlan", title: "Money Plan", modes: ["personal"] },
    },
    {
      path: "/sales",
      component: Sales,
      meta: { titleKey: "business.nav.sales", title: "Sales & Cash-Up", modes: ["business"] },
    },
    {
      path: "/reports",
      component: Reports,
      meta: { titleKey: "nav.reports", title: "Reports" },
    },
    {
      path: "/chat",
      component: AiChat,
      meta: { titleKey: "nav.aiChat", title: "AI Chat" },
    },
    {
      path: "/products",
      component: Products,
      meta: { titleKey: "nav.products", title: "Products" },
    },
    {
      path: "/shops",
      component: Shops,
      meta: { titleKey: "nav.shops", title: "Shops" },
    },
    {
      path: "/settings",
      component: Settings,
      meta: { titleKey: "settings.title", title: "Settings" },
    },
    {
      path: "/settings/accounts",
      component: AccountsSettings,
      meta: { titleKey: "nav.settingsAccounts", title: "Accounts & Salary" },
    },
    {
      path: "/settings/categories",
      component: CategoriesSettings,
      meta: { titleKey: "nav.settingsCategories", title: "Categories" },
    },
    {
      path: "/settings/frequent",
      component: FrequentPaymentsSettings,
      meta: { titleKey: "nav.settingsFrequent", title: "Frequent Payments" },
    },
    {
      path: "/settings/ai",
      component: AiSettings,
      meta: { titleKey: "nav.settingsAi", title: "AI Settings" },
    },
    {
      path: "/settings/data",
      component: DataSettings,
      meta: { titleKey: "nav.settingsData", title: "Data & Backup" },
    },
    {
      path: "/settings/billing",
      component: BillingSettings,
      meta: { titleKey: "nav.settingsBilling", title: "Billing & Invoices", modes: ["business"] },
    },
    {
      path: "/settings/team",
      component: TeamSettings,
      meta: { titleKey: "nav.settingsTeam", title: "Team & Access", modes: ["business"] },
    },
    {
      path: "/onboarding",
      component: Onboarding,
      meta: { titleKey: "onboarding.pageTitle", title: "Onboarding" },
    },
    {
      path: "/docs",
      component: DocsSupport,
      meta: { titleKey: "docs.navTitle", title: "Docs & Support" },
    },
    {
      path: "/admin",
      component: AdminBackoffice,
      meta: { titleKey: "admin.navTitle", title: "Admin Backoffice", requiresPlatformOwner: true },
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});
// --- Navigation Guards (Platform Owner -> Role -> Mode) ---
// Guard chain mirrors `src/App.vue`'s reactive route watcher so direct hash URLs
// and in-app mode switches obey the exact same access rules.
router.beforeEach((to) => {
  const normalizedPath = normalizeRoutePath(to.path);
  const pinia = getActivePinia();
  if (pinia) {
    const workspace = useWorkspace(pinia);
    // Defer mode/role redirects while auth and workspace mode are still resolving;
    // App.vue renders the loading screen and validates the route once resolved.
    if (workspace.isResolvingWorkspace) {
      return true;
    }
    // 1. Platform Owner gate (`/admin` requiresPlatformOwner).
    if (normalizedPath === "/admin") {
      return workspace.isPlatformOwner ? true : { path: "/" };
    }
    // 2. Store RBAC role check (e.g., staff cannot open `/reports` or `/settings/billing`).
    if (
      workspace.activeWorkspace &&
      !canAccessRouteForRole(
        normalizedPath,
        workspace.activeRole,
        workspace.isPlatformOwner,
      )
    ) {
      return { path: "/" };
    }
    // 3. Mode gate (e.g., `/plan` is Personal-only, `/sales` and `/settings/billing` are Business-only).
    const expenses = useExpenses(pinia);
    const activeMode = workspace.activeWorkspace?.mode ?? expenses.mode;
    if (!isRouteAllowedInMode(normalizedPath, activeMode)) {
      return { path: "/" };
    }
    return true;
  }
  // Pre-Pinia initial navigation fallback: allow `/admin` to resolve after store hydration,
  // and check localStorage profile mode for all other routes.
  if (normalizedPath === "/admin") {
    return true;
  }
  try {
    if (typeof localStorage !== "undefined") {
      const mode = readData(localStorage).profile?.mode ?? "personal";
      if (!isRouteAllowedInMode(normalizedPath, mode)) {
        return { path: "/" };
      }
    }
  } catch {
    // Allow navigation on storage read failure
  }
  return true;
});

// --- Post-Navigation Title & Scroll Reset ---
router.afterEach((to) => {
  document.title = `${to.meta.title} · Expenses`;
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
});

// --- Vue App Bootstrap ---
const app = createApp(App);

app.use(PrimeVue, {
  theme: {
    preset: ExpensesTheme,
    options: {
      darkModeSelector: ".p-dark",
    },
  },
  license: import.meta.env.VITE_PRIMEVUE_LICENSE,
});
app.use(ToastService);
app.use(ConfirmationService);
app.directive("tooltip", Tooltip);
app.use(createPinia());
app.use(router);
app.use(i18nPlugin);
app.mount("#app");
