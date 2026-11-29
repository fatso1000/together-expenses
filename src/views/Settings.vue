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
      <RouterLink to="/settings/ai" class="block text-inherit no-underline group">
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
      <RouterLink to="/settings/accounts" class="block text-inherit no-underline group">
        <Card class="h-full hover:border-accent! hover:-translate-y-0.5 transition-all">
          <template #content>
            <div class="flex flex-col justify-between gap-4 h-full">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center justify-center w-11 h-11 rounded-xl bg-black/25 border border-white/8 text-accent shrink-0">
                  <Wallet :size="22" />
                </div>
                <Tag
                  :value="store.displayMoney(store.totalMoney)"
                  severity="secondary"
                  class="text-xs! font-heading tabular-nums"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm sm:text-base font-semibold m-0 text-text">{{ t("settings.accountsSetup") }}</h3>
                  <ChevronRight class="shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-text" :size="17" />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed line-clamp-2">
                  {{ t("settings.accountsDescription") }}
                </p>
              </div>

              <div class="flex items-center justify-between text-[11px] text-muted pt-2.5 border-t border-white/8 tabular-nums">
                <span>{{ t("accounts.globalShort") }}: {{ store.displayMoney(store.globalBalance) }}</span>
                <span class="text-accent">{{ t("accounts.nzShort") }}: {{ store.displayMoney(store.nzBalance) }}</span>
              </div>
            </div>
          </template>
        </Card>
      </RouterLink>

      <!-- Categories Visual Card -->
      <RouterLink to="/settings/categories" class="block text-inherit no-underline group">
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
      <RouterLink to="/settings/frequent" class="block text-inherit no-underline group">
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
                  <h3 class="text-sm sm:text-base font-semibold m-0 text-text">{{ t("frequent.title") }}</h3>
                  <ChevronRight class="shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-text" :size="17" />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed line-clamp-2">
                  {{ t("frequent.subtitle") }}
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

      <!-- Data & Backup Visual Card -->
      <RouterLink to="/settings/data" class="block text-inherit no-underline group">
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
} from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Tag from "primevue/tag";
import AiProviderIcon from "@/components/icons/AiProviderIcon.vue";
import { useExpenses } from "@/stores/expenses";
import { useUiPreferences } from "@/stores/ui-preferences";
import { AI_PROVIDERS, getActiveProviderDisplay } from "@/lib/ai-provider";
import { BACKGROUND_PRESETS } from "@/lib/dashboard-layout";
import { useI18n } from "@/lib/i18n";

const store = useExpenses();
const uiPrefs = useUiPreferences();
const { t, locale, toggleLocale } = useI18n();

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
