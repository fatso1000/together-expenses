<template>
  <div
    class="min-h-svh w-full flex flex-col overflow-y-auto"
    :style="backgroundStyle"
    data-testid="workspace-blocked-gate"
  >
    <header class="sticky top-0 z-20 px-4 sm:px-6 py-3.5 backdrop-blur-md bg-[var(--app-header-bg)] border-b border-[var(--border)] flex items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <img src="/icon.svg" class="w-8 h-8 shrink-0" alt="App Icon" />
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
          type="button"
          severity="secondary"
          variant="text"
          size="small"
          class="inline-flex items-center gap-1.5"
          @click="auth.signOut()"
        >
          <LogOut :size="15" />
          <span>{{ t("auth.signOut") }}</span>
        </Button>
      </div>
    </header>

    <main class="flex-1 w-full px-4 sm:px-6 py-8 sm:py-12 flex items-center justify-center">
      <Card class="w-full max-w-2xl border-[var(--warning-border)]!">
        <template #content>
          <div class="space-y-6">
            <div class="flex items-start gap-3.5">
              <div class="w-11 h-11 rounded-xl bg-[var(--warning-bg)] border border-[var(--warning-border)] text-[var(--warning-colour)] flex items-center justify-center shrink-0">
                <Lock :size="20" />
              </div>
              <div class="space-y-1 min-w-0">
                <span class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--warning-colour)]">
                  {{ statusEyebrow }}
                </span>
                <h1 class="text-2xl sm:text-3xl font-bold text-text m-0 leading-tight">
                  {{ heading }}
                </h1>
                <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
                  {{ subtitle }}
                </p>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-white/8">
              <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-1">
                <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("billing.currentPlan") }}
                </span>
                <strong class="block text-base font-bold text-text">
                  {{ activeWs?.name || t("business.brand") }}
                </strong>
                <span class="block text-xs text-muted">
                  {{ planName }} · {{ activeWs?.ownerEmail }}
                </span>
              </div>

              <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-1">
                <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("billing.estimatedMonthlyTotal") }}
                </span>
                <strong class="block text-2xl font-bold font-heading tabular-nums text-accent">
                  {{ money(monthlyTotalCents, "NZD") }}
                </strong>
                <span class="block text-xs text-muted">
                  / {{ t("billing.perMonth") }} · {{ t("billing.inclGst") }}
                </span>
              </div>
            </div>

            <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <strong class="text-sm font-semibold text-text">
                  {{ t("billing.bankInstructionsTitle") }}
                </strong>
                <Button
                  type="button"
                  severity="secondary"
                  variant="outlined"
                  size="small"
                  class="inline-flex items-center gap-1.5"
                  @click="copyReference"
                >
                  <Check v-if="copied" :size="14" />
                  <Copy v-else :size="14" />
                  <span>{{ copied ? t("sync.copied") : t("billing.copyReference") }}</span>
                </Button>
              </div>

              <div class="grid gap-1.5 text-xs">
                <div class="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-white/6">
                  <span class="text-muted">{{ t("admin.bankAccountName") }}</span>
                  <strong class="text-text">{{ workspace.platformConfig.bankAccountName }}</strong>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-white/6">
                  <span class="text-muted">{{ t("admin.bankAccountNumber") }}</span>
                  <strong class="font-mono tabular-nums text-text">{{ workspace.platformConfig.bankAccountNumber }}</strong>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 py-1">
                  <span class="text-muted">{{ t("billing.referenceHint") }}</span>
                  <strong class="font-mono tabular-nums text-accent">{{ paymentReference }}</strong>
                </div>
              </div>
            </div>

            <Message v-if="workspace.error" severity="error" :closable="false">
              {{ workspace.error }}
            </Message>

            <Message v-if="statusNotice" severity="info" :closable="false">
              {{ statusNotice }}
            </Message>

            <div class="flex flex-wrap items-center gap-2.5">
              <Button
                v-if="status !== 'archived'"
                type="button"
                severity="primary"
                class="min-h-11 inline-flex items-center gap-2"
                :disabled="stripeBusy"
                @click="payWithStripeNow"
              >
                <CreditCard :size="16" />
                <span>{{ t("billing.payOnlineStripe") }}</span>
              </Button>

              <Button
                v-if="whatsappUrl"
                as="a"
                :href="whatsappUrl"
                target="_blank"
                rel="noopener noreferrer"
                severity="secondary"
                variant="outlined"
                class="min-h-11 inline-flex items-center gap-2 no-underline"
              >
                <MessageCircle :size="16" />
                <span>{{ t("billing.sendPaymentWhatsapp") }}</span>
              </Button>

              <Button
                type="button"
                severity="secondary"
                variant="outlined"
                class="min-h-11 inline-flex items-center gap-2"
                :disabled="checking"
                @click="checkStatus"
              >
                <RefreshCw :size="15" :class="{ 'animate-spin': checking }" />
                <span>{{ t("billing.checkActivationStatus") }}</span>
              </Button>

              <Button
                v-if="activeWs?.allowExportWhileBlocked !== false"
                type="button"
                severity="secondary"
                variant="text"
                class="min-h-11 inline-flex items-center gap-1.5"
                @click="downloadLocalBackup"
              >
                <Download :size="15" />
                <span>{{ t("billing.exportMyData") }}</span>
              </Button>

              <Button
                type="button"
                severity="secondary"
                variant="text"
                class="min-h-11 inline-flex items-center gap-1.5"
                @click="supportOpen = true"
              >
                <Mail :size="15" />
                <span>{{ t("support.emailSupport") }}</span>
              </Button>
            </div>

            <div
              v-if="alternativeWorkspaces.length"
              class="pt-4 border-t border-white/8 space-y-2.5"
            >
              <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
                {{ t("billing.switchAnotherWorkspace") }}
              </span>
              <div class="flex flex-wrap gap-2">
                <Button
                  v-for="item in alternativeWorkspaces"
                  :key="item.workspaceId"
                  type="button"
                  severity="secondary"
                  variant="outlined"
                  size="small"
                  class="min-h-10"
                  @click="switchToWorkspace(item.workspaceId)"
                >
                  {{ item.workspaceName }}
                </Button>
              </div>
            </div>
          </div>
        </template>
      </Card>
    </main>

    <SupportContactDrawer
      v-model="supportOpen"
      default-topic="billing"
      :default-subject="`Payment Confirmation — ${activeWs?.name || 'Business'} (${paymentReference})`"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * Full-screen paywall and lifecycle gate shown when the active workspace is
 * hard-blocked (pending payment, suspended, or archived).
 *
 * Connected to:
 * - Rendered by `App.vue` instead of the main shell when `isWorkspaceHardBlocked` holds.
 * - Starts Stripe Checkout via `useWorkspace().startStripeCheckout`, checks activation status,
 *   exports JSON backup from `useExpenses().data`, and opens `SupportContactDrawer.vue`.
 */
import { computed, shallowRef } from "vue";
import {
  Check,
  Copy,
  CreditCard,
  Download,
  Languages,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  RefreshCw,
} from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Message from "primevue/message";
import SupportContactDrawer from "@/components/SupportContactDrawer.vue";
import { useAuth } from "@/stores/auth";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { buildWhatsappSupportUrl, isWorkspaceHardBlocked } from "@/lib/saas-types";
import { money } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";

defineProps<{
  backgroundStyle: Record<string, string>;
}>();

const auth = useAuth();
const workspace = useWorkspace();
const store = useExpenses();
const { t, locale, toggleLocale } = useI18n();

const checking = shallowRef(false);
const stripeBusy = shallowRef(false);
const copied = shallowRef(false);
const statusNotice = shallowRef("");
const supportOpen = shallowRef(false);

const activeWs = computed(() => workspace.activeWorkspace);
const status = computed(() => activeWs.value?.lifecycleStatus ?? "pending_payment");

const planName = computed(() => activeWs.value?.billing.planName || "Small Shop");
const monthlyTotalCents = computed(() => {
  const base = activeWs.value?.billing.monthlyBaseCents ?? 3300;
  const ai = activeWs.value?.managedAi?.enabled
    ? activeWs.value.managedAi.extraMonthlyFeeCents
    : 0;
  return base + ai;
});

const paymentReference = computed(() => {
  const prefix = workspace.platformConfig.bankReferencePrefix || "TGB";
  const shortId = (activeWs.value?.id || "LOCAL").slice(0, 6).toUpperCase();
  return `${prefix}-${shortId}`;
});

const statusEyebrow = computed(() =>
  t(`billing.status.${status.value}`),
);

const heading = computed(() => {
  if (status.value === "pending_payment") {
    return t("billing.gatePendingTitle");
  }
  if (status.value === "archived") {
    return t("billing.gateArchivedTitle");
  }
  return t("billing.gateSuspendedTitle");
});

const subtitle = computed(() => {
  if (activeWs.value?.blockClientMessage) {
    return activeWs.value.blockClientMessage;
  }
  if (status.value === "pending_payment") {
    return t("billing.gatePendingSubtitle");
  }
  if (status.value === "archived") {
    return t("billing.gateArchivedSubtitle");
  }
  return t("billing.gateSuspendedSubtitle");
});

const whatsappUrl = computed(() =>
  buildWhatsappSupportUrl({
    phoneDigits: workspace.platformConfig.supportWhatsappNumber,
    workspaceName: activeWs.value?.name,
    workspaceId: activeWs.value?.id,
    userEmail: activeWs.value?.billing.billingEmail || auth.user.email,
    topic: `Activate Plan (${planName.value} · Ref ${paymentReference.value})`,
  }),
);

const alternativeWorkspaces = computed(() =>
  workspace.memberships.filter(
    (m) =>
      m.workspaceId !== activeWs.value?.id &&
      !isWorkspaceHardBlocked(m.lifecycleStatus),
  ),
);

async function copyReference() {
  try {
    await navigator.clipboard.writeText(paymentReference.value);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch {
    // Reference text remains visible for manual copy
  }
}

async function checkStatus() {
  checking.value = true;
  statusNotice.value = "";
  try {
    const fresh = await workspace.refreshActiveWorkspace();
    if (fresh && isWorkspaceHardBlocked(fresh.lifecycleStatus)) {
      statusNotice.value = t("billing.gateStillPending");
    }
  } finally {
    checking.value = false;
  }
}

async function payWithStripeNow() {
  stripeBusy.value = true;
  statusNotice.value = "";
  try {
    const url = await workspace.startStripeCheckout();
    window.location.assign(url);
  } catch (reason) {
    statusNotice.value = friendlyError(reason);
  } finally {
    stripeBusy.value = false;
  }
}

function downloadLocalBackup() {
  try {
    const payload = JSON.stringify(store.data, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(activeWs.value?.name || "workspace").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    statusNotice.value = t("billing.exportSuccessNotice");
  } catch (reason) {
    statusNotice.value = friendlyError(reason);
  }
}

async function switchToWorkspace(workspaceId: string) {
  const loaded = await workspace.selectWorkspace(workspaceId);
  if (loaded) {
    store.hydrateFromCloudWorkspace(loaded);
  }
}
</script>
