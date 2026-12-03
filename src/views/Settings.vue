<template>
  <div class="settings-hub flex flex-col gap-4">
    <!-- Top Quick-Controls Bar: Language + Appearance Shortcut -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <Card class="card-compact">
        <template #content>
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div class="flex items-center justify-center w-10 h-10 rounded-xl bg-black/25 border border-white/8 text-accent shrink-0">
                <Languages :size="19" />
              </div>
              <div class="min-w-0">
                <span class="block text-sm font-semibold text-text truncate">{{ t("common.toggleLanguage") }}</span>
                <span class="block text-xs text-muted">{{ locale === "en" ? "English" : "Español (Argentina)" }}</span>
              </div>
            </div>
            <Button
              type="button"
              severity="secondary"
              variant="outlined"
              size="small"
              rounded
              class="inline-flex items-center gap-1.5 shrink-0"
              @click="switchLanguage"
            >
              <span class="uppercase font-semibold">{{ locale }}</span>
            </Button>
          </div>
        </template>
      </Card>

      <!-- Visual Appearance & Homepage Layout Card -->
      <Card class="card-compact">
        <template #content>
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="w-10 h-10 rounded-xl border border-white/15 shrink-0 shadow-inner"
                :style="{ background: activeBackgroundSwatch }"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <span class="block text-sm font-semibold text-text truncate">{{ t("customizer.appearanceTitle") }}</span>
                <span class="block text-xs text-muted truncate">
                  {{ activeBackgroundName }} · {{ uiPrefs.visibleWidgets.length }} {{ t("customizer.activeCount") }}
                </span>
              </div>
            </div>
            <Button
              type="button"
              severity="secondary"
              variant="outlined"
              size="small"
              rounded
              class="inline-flex items-center gap-1.5 shrink-0"
              @click="uiPrefs.openCustomizer('background')"
            >
              <Palette :size="14" />
              <span>{{ t("customizer.openButton") }}</span>
            </Button>
          </div>
        </template>
      </Card>
    </div>

    <!-- Visual Configuration Cards Grid -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
      <!-- AI Providers Visual Card -->
      <RouterLink
        v-if="canAccessSettingsPath('/settings/ai')"
        to="/settings/ai"
        class="block text-inherit no-underline group"
      >
        <Card class="h-full hover:border-accent! hover:-translate-y-0.5 transition-all">
          <template #content>
            <div class="flex flex-col justify-between gap-4 h-full">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center justify-center w-11 h-11 rounded-xl bg-[var(--success-bg)] border border-[var(--success-border)] text-accent shrink-0">
                  <AiProviderIcon :provider="aiInfo.provider" :size="22" />
                </div>
                <Tag
                  :value="aiInfo.ready ? `${aiInfo.shortName} · ${aiInfo.model}` : t('aiSettings.apiKeyRequired')"
                  :severity="aiInfo.ready ? 'success' : 'secondary'"
                  class="text-[10px]! max-w-[160px] truncate"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm sm:text-base font-semibold m-0 text-text">{{ t("aiSettings.title") }}</h3>
                  <ChevronRight class="shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-text" :size="17" />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed line-clamp-2">
                  {{ t("aiSettings.description") }}
                </p>
              </div>

              <!-- Supported Provider Brand Strip -->
              <div class="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-white/8">
                <Tag
                  v-for="provider in AI_PROVIDERS"
                  :key="provider.id"
                  :severity="aiInfo.provider === provider.id ? 'success' : 'secondary'"
                  class="text-[10px]!"
                >
                  <span class="inline-flex items-center gap-1">
                    <AiProviderIcon :provider="provider.id" :size="12" />
                    <span>{{ provider.shortName }}</span>
                  </span>
                </Tag>
              </div>
            </div>
          </template>
        </Card>
      </RouterLink>

      <!-- Accounts & Salary Visual Card -->
      <RouterLink
        v-if="canAccessSettingsPath('/settings/accounts')"
        to="/settings/accounts"
        class="block text-inherit no-underline group"
      >
        <Card class="h-full hover:border-accent! hover:-translate-y-0.5 transition-all">
          <template #content>
            <div class="flex flex-col justify-between gap-4 h-full">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center justify-center w-11 h-11 rounded-xl bg-black/25 border border-white/8 text-accent shrink-0">
                  <Wallet :size="22" />
                </div>
                <Tag
                  :value="
                    store.isBusinessMode
                      ? store.displayMoney(store.businessTotalCash)
                      : store.displayMoney(store.totalMoney)
                  "
                  severity="secondary"
                  class="text-xs! font-heading tabular-nums"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm sm:text-base font-semibold m-0 text-text">
                    {{
                      store.isBusinessMode
                        ? t("business.nav.businessSetup")
                        : t("settings.accountsSetup")
                    }}
                  </h3>
                  <ChevronRight class="shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-text" :size="17" />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed line-clamp-2">
                  {{
                    store.isBusinessMode
                      ? t("business.accounts.sectionSubtitle")
                      : t("settings.accountsDescription")
                  }}
                </p>
              </div>

              <div
                v-if="store.isBusinessMode"
                class="flex items-center justify-between text-[11px] text-muted pt-2.5 border-t border-white/8 tabular-nums gap-2"
              >
                <span class="truncate">
                  {{ store.businessAccountBalances[0]?.account.name || t("business.accounts.cashTill") }}:
                  {{ store.displayMoney(store.businessAccountBalances[0]?.currentBalanceCents ?? 0) }}
                </span>
                <span class="text-accent truncate">
                  {{ store.businessAccountBalances[1]?.account.name || t("business.accounts.businessBank") }}:
                  {{ store.displayMoney(store.businessAccountBalances[1]?.currentBalanceCents ?? 0) }}
                </span>
              </div>
              <div
                v-else
                class="flex items-center justify-between text-[11px] text-muted pt-2.5 border-t border-white/8 tabular-nums"
              >
                <span>{{ t("accounts.globalShort") }}: {{ store.displayMoney(store.globalBalance) }}</span>
                <span class="text-accent">{{ t("accounts.nzShort") }}: {{ store.displayMoney(store.nzBalance) }}</span>
              </div>
            </div>
          </template>
        </Card>
      </RouterLink>

      <!-- Categories Visual Card -->
      <RouterLink
        v-if="canAccessSettingsPath('/settings/categories')"
        to="/settings/categories"
        class="block text-inherit no-underline group"
      >
        <Card class="h-full hover:border-accent! hover:-translate-y-0.5 transition-all">
          <template #content>
            <div class="flex flex-col justify-between gap-4 h-full">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center justify-center w-11 h-11 rounded-xl bg-black/25 border border-white/8 text-accent shrink-0">
                  <Tags :size="22" />
                </div>
                <Tag
                  :value="`${store.categoryDefinitions.length} ${t('settings.categories').toLowerCase()}`"
                  severity="secondary"
                  class="text-[10px]!"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm sm:text-base font-semibold m-0 text-text">{{ t("settings.categories") }}</h3>
                  <ChevronRight class="shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-text" :size="17" />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed line-clamp-2">
                  {{ t("categories.subtitle") }}
                </p>
              </div>

              <!-- Category Color Swatch Dots -->
              <div class="flex items-center gap-1.5 pt-2.5 border-t border-white/8">
                <span
                  v-for="cat in store.categoryDefinitions.slice(0, 9)"
                  :key="cat.id"
                  class="w-3.5 h-3.5 rounded-full border border-white/20"
                  :style="{ backgroundColor: cat.color }"
                  :title="cat.name"
                />
                <span v-if="store.categoryDefinitions.length > 9" class="text-[10px] text-muted ml-1">
                  +{{ store.categoryDefinitions.length - 9 }}
                </span>
              </div>
            </div>
          </template>
        </Card>
      </RouterLink>

      <!-- Frequent Payments Visual Card -->
      <RouterLink
        v-if="canAccessSettingsPath('/settings/frequent')"
        to="/settings/frequent"
        class="block text-inherit no-underline group"
      >
        <Card class="h-full hover:border-accent! hover:-translate-y-0.5 transition-all">
          <template #content>
            <div class="flex flex-col justify-between gap-4 h-full">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center justify-center w-11 h-11 rounded-xl bg-black/25 border border-white/8 text-accent shrink-0">
                  <CalendarClock :size="22" />
                </div>
                <Tag
                  :value="`${activeBillsCount} ${t('frequent.active').toLowerCase()}`"
                  severity="info"
                  class="text-[10px]!"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm sm:text-base font-semibold m-0 text-text">
                    {{ store.isBusinessMode ? t("business.overhead.title") : t("frequent.title") }}
                  </h3>
                  <ChevronRight class="shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-text" :size="17" />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed line-clamp-2">
                  {{ store.isBusinessMode ? t("business.overhead.subtitle") : t("frequent.subtitle") }}
                </p>
              </div>

              <div class="flex items-center justify-between text-[11px] text-muted pt-2.5 border-t border-white/8 tabular-nums">
                <span>{{ t("frequent.weeklyCommitment") }}</span>
                <strong class="text-text">{{ store.displayMoney(store.frequentWeeklyCommitment) }}</strong>
              </div>
            </div>
          </template>
        </Card>
      </RouterLink>

      <!-- Business Billing & Invoices Card -->
      <RouterLink
        v-if="store.isBusinessMode && canAccessSettingsPath('/settings/billing')"
        to="/settings/billing"
        class="block text-inherit no-underline group"
      >
        <Card class="h-full hover:border-accent! hover:-translate-y-0.5 transition-all">
          <template #content>
            <div class="flex flex-col justify-between gap-4 h-full">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center justify-center w-11 h-11 rounded-xl bg-black/25 border border-white/8 text-accent shrink-0">
                  <CreditCard :size="22" />
                </div>
                <Tag
                  :value="t(`billing.status.${workspace.activeWorkspace?.lifecycleStatus ?? 'trial'}`)"
                  :severity="workspace.overdueInvoices.length ? 'danger' : 'info'"
                  class="text-[10px]! uppercase"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm sm:text-base font-semibold m-0 text-text">{{ t("nav.settingsBilling") }}</h3>
                  <ChevronRight class="shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-text" :size="17" />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed line-clamp-2">
                  {{ t("billing.planOverviewSubtitle") }}
                </p>
              </div>

              <div class="flex items-center justify-between text-[11px] text-muted pt-2.5 border-t border-white/8 tabular-nums">
                <span>{{ workspace.activeWorkspace?.billing.planName || "Small Shop" }}</span>
                <strong class="text-accent">
                  {{ store.displayMoney(workspace.activeWorkspace?.billing.monthlyBaseCents ?? 3300) }}/{{ t("billing.perMonth") }}
                </strong>
              </div>
            </div>
          </template>
        </Card>
      </RouterLink>

      <!-- Business Team & Access Card -->
      <RouterLink
        v-if="store.isBusinessMode && canAccessSettingsPath('/settings/team')"
        to="/settings/team"
        class="block text-inherit no-underline group"
      >
        <Card class="h-full hover:border-accent! hover:-translate-y-0.5 transition-all">
          <template #content>
            <div class="flex flex-col justify-between gap-4 h-full">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center justify-center w-11 h-11 rounded-xl bg-black/25 border border-white/8 text-accent shrink-0">
                  <Users :size="22" />
                </div>
                <Tag
                  :value="`${workspace.members.length || 1} ${t('team.usersCount')}`"
                  severity="secondary"
                  class="text-[10px]!"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm sm:text-base font-semibold m-0 text-text">{{ t("nav.settingsTeam") }}</h3>
                  <ChevronRight class="shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-text" :size="17" />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed line-clamp-2">
                  {{ t("team.inviteSubtitle") }}
                </p>
              </div>

              <div class="flex items-center justify-between text-[11px] text-muted pt-2.5 border-t border-white/8">
                <span>{{ t("team.rolesSummary") }}</span>
              </div>
            </div>
          </template>
        </Card>
      </RouterLink>

      <!-- Docs & Support Visual Card -->
      <RouterLink to="/docs" class="block text-inherit no-underline group">
        <Card class="h-full hover:border-accent! hover:-translate-y-0.5 transition-all">
          <template #content>
            <div class="flex flex-col justify-between gap-4 h-full">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center justify-center w-11 h-11 rounded-xl bg-black/25 border border-white/8 text-accent shrink-0">
                  <BookOpen :size="22" />
                </div>
                <Tag :value="t('support.whatsappBadge')" severity="success" class="text-[10px]!" />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm sm:text-base font-semibold m-0 text-text">{{ t("docs.navTitle") }}</h3>
                  <ChevronRight class="shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-text" :size="17" />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed line-clamp-2">
                  {{ t("docs.subtitle") }}
                </p>
              </div>

              <div class="flex items-center justify-between text-[11px] text-muted pt-2.5 border-t border-white/8">
                <span>{{ t("support.emailSupport") }} & WhatsApp</span>
              </div>
            </div>
          </template>
        </Card>
      </RouterLink>

      <!-- Data & Backup Visual Card -->
      <RouterLink
        v-if="canAccessSettingsPath('/settings/data')"
        to="/settings/data"
        class="block text-inherit no-underline group"
      >
        <Card class="h-full hover:border-accent! hover:-translate-y-0.5 transition-all">
          <template #content>
            <div class="flex flex-col justify-between gap-4 h-full">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center justify-center w-11 h-11 rounded-xl bg-black/25 border border-white/8 text-accent shrink-0">
                  <Database :size="22" />
                </div>
                <Tag
                  :value="store.syncConnected ? t('sync.statusSynced') : t('sync.statusLocal')"
                  :severity="store.syncConnected ? 'success' : 'secondary'"
                  class="text-[10px]!"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm sm:text-base font-semibold m-0 text-text">{{ t("nav.settingsData") }}</h3>
                  <ChevronRight class="shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-text" :size="17" />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed line-clamp-2">
                  {{ t("settings.backupDescription") }}
                </p>
              </div>

              <div class="flex items-center justify-between text-[11px] text-muted pt-2.5 border-t border-white/8 tabular-nums">
                <span>{{ store.expenses.length }} {{ t("settings.dataOverviewExpenses").toLowerCase() }}</span>
                <span>{{ store.products.length }} {{ t("settings.dataOverviewProducts").toLowerCase() }}</span>
              </div>
            </div>
          </template>
        </Card>
      </RouterLink>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Settings Hub view (`/settings`): renders quick language/appearance toggles and
 * role-filtered navigation cards linking to every settings subpage.
 *
 * Connected to:
 * - Reads mode, balances, categories, and sync status from `src/stores/expenses.ts`.
 * - Enforces RBAC visibility via `canAccessRouteForRole` (`src/lib/saas-types.ts`) and `src/stores/workspace.ts`.
 * - Opens `DashboardCustomizer` via `src/stores/ui-preferences.ts`.
 */
import { computed } from "vue";
import { RouterLink } from "vue-router";
import {
  Wallet,
  Tags,
  CalendarClock,
  Database,
  ChevronRight,
  Languages,
  Palette,
  CreditCard,
  Users,
  BookOpen,
} from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Tag from "primevue/tag";
import AiProviderIcon from "@/components/icons/AiProviderIcon.vue";
import { useExpenses } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import { useUiPreferences } from "@/stores/ui-preferences";
import { AI_PROVIDERS, getActiveProviderDisplay } from "@/lib/ai-provider";
import { BACKGROUND_PRESETS } from "@/lib/dashboard-layout";
import { canAccessRouteForRole } from "@/lib/saas-types";
import { useI18n } from "@/lib/i18n";

const store = useExpenses();
const workspace = useWorkspace();
const uiPrefs = useUiPreferences();
const { t, locale, toggleLocale } = useI18n();

// --- Role-Based Settings Card Visibility ---
function canAccessSettingsPath(path: string): boolean {
  if (!workspace.activeWorkspace) return true;
  return canAccessRouteForRole(
    path,
    workspace.activeRole,
    workspace.isPlatformOwner,
  );
}

// --- Active Theme & AI Summary ---
const aiInfo = computed(() => getActiveProviderDisplay());
const activeBillsCount = computed(
  () => store.frequentPayments.filter((p) => p.active).length,
);

const activeBackgroundSwatch = computed(() => {
  if (uiPrefs.backgroundPreset === "custom") {
    return `linear-gradient(135deg, ${uiPrefs.customGradient.startColor} 0%, ${uiPrefs.customGradient.endColor} 100%)`;
  }
  return (
    BACKGROUND_PRESETS.find((p) => p.id === uiPrefs.backgroundPreset)?.swatchGradient ??
    BACKGROUND_PRESETS[0].swatchGradient
  );
});

const activeBackgroundName = computed(() => {
  if (uiPrefs.backgroundPreset === "custom") {
    return t("customizer.customGradientTitle");
  }
  return (
    BACKGROUND_PRESETS.find((p) => p.id === uiPrefs.backgroundPreset)?.name ??
    BACKGROUND_PRESETS[0].name
  );
});

function switchLanguage() {
  toggleLocale();
  store.message = t("common.languageChanged");
}
</script>
