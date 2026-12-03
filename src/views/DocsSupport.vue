<template>
  <div class="space-y-5">
    <!-- Hero + Search + Support CTA -->
    <Card>
      <template #content>
        <div class="space-y-4">
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div class="flex items-start gap-3">
              <div class="w-11 h-11 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
                <BookOpen :size="22" />
              </div>
              <div>
                <h2 class="text-lg sm:text-xl font-bold text-text m-0">
                  {{ t("docs.title") }}
                </h2>
                <p class="text-xs sm:text-sm text-muted m-0">
                  {{ t("docs.subtitle") }}
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <a
                v-if="whatsappUrl"
                :href="whatsappUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="no-underline"
              >
                <Button
                  type="button"
                  severity="primary"
                  size="small"
                  class="min-h-10 inline-flex items-center gap-1.5"
                >
                  <MessageCircle :size="15" />
                  <span>{{ t("support.chatOnWhatsapp") }}</span>
                </Button>
              </a>
              <Button
                type="button"
                severity="secondary"
                variant="outlined"
                size="small"
                class="min-h-10 inline-flex items-center gap-1.5"
                @click="supportOpen = true"
              >
                <Mail :size="15" />
                <span>{{ t("support.emailSupport") }}</span>
              </Button>
            </div>
          </div>

          <InputText
            v-model="searchQuery"
            :placeholder="t('docs.searchPlaceholder')"
            fluid
          />
        </div>
      </template>
    </Card>

    <!-- Documentation Sections Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card
        v-for="section in filteredSections"
        :key="section.id"
        class="h-full"
      >
        <template #content>
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-base font-bold text-text m-0">{{ section.title }}</h3>
              <Tag :value="section.badge" severity="secondary" class="text-[10px]!" />
            </div>
            <p class="text-xs text-muted m-0 leading-relaxed">
              {{ section.summary }}
            </p>
            <ul class="space-y-1.5 text-xs text-text m-0 pl-4">
              <li v-for="step in section.points" :key="step" class="leading-relaxed">
                {{ step }}
              </li>
            </ul>
          </div>
        </template>
      </Card>
    </div>

    <div
      v-if="!filteredSections.length"
      class="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-muted"
    >
      {{ t("docs.noResults") }}
    </div>

    <!-- Bottom Contact Card -->
    <Card class="border-[var(--success-border)]!">
      <template #content>
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-1">
            <strong class="block text-sm font-bold text-text">{{ t("docs.stillNeedHelp") }}</strong>
            <p class="text-xs text-muted m-0">
              {{ t("docs.contactSummary", { email: workspace.platformConfig.supportEmail, phone: `+${workspace.platformConfig.supportWhatsappNumber}` }) }}
            </p>
          </div>
          <Button
            type="button"
            severity="primary"
            class="min-h-11 inline-flex items-center gap-1.5 shrink-0"
            @click="supportOpen = true"
          >
            <LifeBuoy :size="16" />
            <span>{{ t("support.openContact") }}</span>
          </Button>
        </div>
      </template>
    </Card>

    <SupportContactDrawer v-model="supportOpen" />
  </div>
</template>

<script setup lang="ts">
/**
 * Docs & Support route view (`/docs`): searchable mode-aware user documentation cards
 * plus direct WhatsApp and email support drawer triggers.
 *
 * Connected to:
 * - Reads mode from `src/stores/expenses.ts`, support contact config from `src/stores/workspace.ts`, and user email from `src/stores/auth.ts`.
 * - Builds WhatsApp deep links with `buildWhatsappSupportUrl` (`src/lib/saas-types.ts`) and renders `SupportContactDrawer.vue`.
 */
import { computed, shallowRef } from "vue";
import { BookOpen, LifeBuoy, Mail, MessageCircle } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import InputText from "primevue/inputtext";
import Tag from "primevue/tag";
import SupportContactDrawer from "@/components/SupportContactDrawer.vue";
import { useExpenses } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import { useAuth } from "@/stores/auth";
import { buildWhatsappSupportUrl } from "@/lib/saas-types";
import { useI18n } from "@/lib/i18n";

const store = useExpenses();
const workspace = useWorkspace();
const auth = useAuth();
const { t } = useI18n();

const searchQuery = shallowRef("");
const supportOpen = shallowRef(false);

interface DocSection {
  id: string;
  badge: string;
  title: string;
  summary: string;
  points: string[];
  modes: Array<"personal" | "business">;
}

const allSections = computed<DocSection[]>(() => [
  {
    id: "getting-started",
    badge: t("docs.badges.basics"),
    title: t("docs.sections.gettingStartedTitle"),
    summary: t("docs.sections.gettingStartedSummary"),
    points: [
      t("docs.sections.gettingStartedP1"),
      t("docs.sections.gettingStartedP2"),
      t("docs.sections.gettingStartedP3"),
    ],
    modes: ["personal", "business"],
  },
  {
    id: "quick-payments",
    badge: t("docs.badges.daily"),
    title: t("docs.sections.quickPaymentsTitle"),
    summary: t("docs.sections.quickPaymentsSummary"),
    points: [
      t("docs.sections.quickPaymentsP1"),
      t("docs.sections.quickPaymentsP2"),
      t("docs.sections.quickPaymentsP3"),
    ],
    modes: ["business"],
  },
  {
    id: "sales-till",
    badge: t("docs.badges.daily"),
    title: t("docs.sections.salesTillTitle"),
    summary: t("docs.sections.salesTillSummary"),
    points: [
      t("docs.sections.salesTillP1"),
      t("docs.sections.salesTillP2"),
      t("docs.sections.salesTillP3"),
    ],
    modes: ["business"],
  },
  {
    id: "expenses-ocr",
    badge: t("docs.badges.daily"),
    title: t("docs.sections.expensesOcrTitle"),
    summary: t("docs.sections.expensesOcrSummary"),
    points: [
      t("docs.sections.expensesOcrP1"),
      t("docs.sections.expensesOcrP2"),
      t("docs.sections.expensesOcrP3"),
    ],
    modes: ["personal", "business"],
  },
  {
    id: "inventory-stock",
    badge: t("docs.badges.operations"),
    title: t("docs.sections.inventoryTitle"),
    summary: t("docs.sections.inventorySummary"),
    points: [
      t("docs.sections.inventoryP1"),
      t("docs.sections.inventoryP2"),
      t("docs.sections.inventoryP3"),
    ],
    modes: ["business"],
  },
  {
    id: "overheads-gst",
    badge: t("docs.badges.finance"),
    title: t("docs.sections.overheadsGstTitle"),
    summary: t("docs.sections.overheadsGstSummary"),
    points: [
      t("docs.sections.overheadsGstP1"),
      t("docs.sections.overheadsGstP2"),
      t("docs.sections.overheadsGstP3"),
    ],
    modes: ["business"],
  },
  {
    id: "team-roles",
    badge: t("docs.badges.admin"),
    title: t("docs.sections.teamTitle"),
    summary: t("docs.sections.teamSummary"),
    points: [
      t("docs.sections.teamP1"),
      t("docs.sections.teamP2"),
      t("docs.sections.teamP3"),
    ],
    modes: ["business"],
  },
  {
    id: "billing-invoices",
    badge: t("docs.badges.billing"),
    title: t("docs.sections.billingTitle"),
    summary: t("docs.sections.billingSummary"),
    points: [
      t("docs.sections.billingP1"),
      t("docs.sections.billingP2"),
      t("docs.sections.billingP3"),
    ],
    modes: ["business"],
  },
  {
    id: "sync-backups",
    badge: t("docs.badges.data"),
    title: t("docs.sections.syncTitle"),
    summary: t("docs.sections.syncSummary"),
    points: [
      t("docs.sections.syncP1"),
      t("docs.sections.syncP2"),
      t("docs.sections.syncP3"),
    ],
    modes: ["personal", "business"],
  },
  {
    id: "ai-advisor",
    badge: t("docs.badges.ai"),
    title: t("docs.sections.aiTitle"),
    summary: t("docs.sections.aiSummary"),
    points: [
      t("docs.sections.aiP1"),
      t("docs.sections.aiP2"),
      t("docs.sections.aiP3"),
    ],
    modes: ["personal", "business"],
  },
]);

const filteredSections = computed(() => {
  const mode = store.mode;
  const q = searchQuery.value.trim().toLowerCase();
  return allSections.value.filter((section) => {
    if (!section.modes.includes(mode)) return false;
    if (!q) return true;
    const haystack = [section.title, section.summary, section.badge, ...section.points]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
});

const whatsappUrl = computed(() =>
  buildWhatsappSupportUrl({
    phoneDigits: workspace.platformConfig.supportWhatsappNumber,
    workspaceName: workspace.activeWorkspace?.name || store.profile.name,
    workspaceId: workspace.activeWorkspace?.id,
    userEmail: auth.user.email,
    topic: "App Help & Documentation",
  }),
);
</script>
