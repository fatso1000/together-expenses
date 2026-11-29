<template>
  <div class="space-y-5">
    <!-- Overdue / Lifecycle Status Warning Banner -->
    <Message
      v-if="statusBanner"
      :severity="statusBanner.severity"
      :closable="false"
    >
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
        <div class="space-y-0.5">
          <strong class="block text-sm font-semibold">{{ statusBanner.title }}</strong>
          <span class="text-xs opacity-90">{{ statusBanner.detail }}</span>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <a
            v-if="whatsappUrl"
            :href="whatsappUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="no-underline"
          >
            <Button type="button" size="small" severity="secondary" variant="outlined" class="inline-flex items-center gap-1.5">
              <MessageCircle :size="14" />
              <span>{{ t("support.chatOnWhatsapp") }}</span>
            </Button>
          </a>
          <Button
            type="button"
            size="small"
            severity="primary"
            @click="supportOpen = true"
          >
            {{ t("billing.reportPayment") }}
          </Button>
        </div>
      </div>
    </Message>

    <!-- Current Plan & Monthly Cost Breakdown -->
    <Card>
      <template #content>
        <div class="space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-start gap-3">
              <div class="w-10 h-10 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
                <CreditCard :size="20" />
              </div>
              <div>
                <h2 class="text-lg font-bold text-text m-0">
                  {{ t("billing.planOverviewTitle") }}
                </h2>
                <p class="text-xs text-muted m-0">
                  {{ t("billing.planOverviewSubtitle") }}
                </p>
              </div>
            </div>

            <Tag
              :value="lifecycleLabel"
              :severity="lifecycleSeverity"
              class="text-xs! uppercase"
            />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card class="card-inner">
              <template #content>
                <div class="grid gap-1">
                  <span class="text-xs text-muted">{{ t("billing.currentPlan") }}</span>
                  <strong class="text-lg font-bold text-text">{{ billingSummary.planName }}</strong>
                  <span class="text-xs text-muted">
                    {{ money(billingSummary.monthlyBaseCents, "NZD") }} / {{ t("billing.perMonth") }}
                  </span>
                </div>
              </template>
            </Card>

            <Card class="card-inner">
              <template #content>
                <div class="grid gap-1">
                  <span class="text-xs text-muted">{{ t("billing.estimatedMonthlyTotal") }}</span>
                  <strong class="text-2xl font-bold font-heading tabular-nums text-accent">
                    {{ money(monthlyTotalCents, "NZD") }}
                  </strong>
                  <span class="text-xs text-muted">
                    {{
                      billingSummary.aiAddonCents > 0
                        ? t("billing.includesAiAddon", { amount: money(billingSummary.aiAddonCents, "NZD") })
                        : t("billing.inclGst")
                    }}
                  </span>
                </div>
              </template>
            </Card>

            <Card class="card-inner">
              <template #content>
                <div class="grid gap-1">
                  <span class="text-xs text-muted">{{ t("billing.nextInvoiceDate") }}</span>
                  <strong class="text-lg font-bold tabular-nums text-text">
                    {{ billingSummary.nextInvoiceDate || "—" }}
                  </strong>
                  <span class="text-xs text-muted">
                    {{
                      billingSummary.overdueDays > 0
                        ? t("billing.daysOverdue", { days: billingSummary.overdueDays })
                        : t("billing.noDelayedPayments")
                    }}
                  </span>
                </div>
              </template>
            </Card>
          </div>

          <!-- Bank Transfer Payment Instructions -->
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="space-y-1 text-xs">
              <strong class="block text-sm font-semibold text-text">
                {{ t("billing.bankInstructionsTitle") }}
              </strong>
              <p class="m-0 text-muted">
                {{ workspace.platformConfig.bankAccountName }} ·
                <span class="font-mono text-text">{{ workspace.platformConfig.bankAccountNumber }}</span>
              </p>
              <p class="m-0 text-muted">
                {{ t("billing.referenceHint") }}:
                <span class="font-mono text-accent">
                  {{ workspace.platformConfig.bankReferencePrefix }}-{{ (workspace.activeWorkspace?.id || "LOCAL").slice(0, 6).toUpperCase() }}
                </span>
              </p>
            </div>

            <div class="flex flex-wrap gap-2 shrink-0">
              <Button
                type="button"
                severity="secondary"
                variant="outlined"
                size="small"
                class="min-h-10 inline-flex items-center gap-1.5"
                @click="supportOpen = true"
              >
                <LifeBuoy :size="14" />
                <span>{{ t("billing.contactBillingSupport") }}</span>
              </Button>
            </div>
          </div>
        </div>
      </template>
    </Card>

    <!-- Invoices History Table -->
    <Card>
      <template #content>
        <div class="space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <FileText :size="18" class="text-accent" />
              <div>
                <h3 class="text-base font-bold text-text m-0">
                  {{ t("billing.invoicesTitle") }}
                </h3>
                <p class="text-xs text-muted m-0">
                  {{ t("billing.invoicesSubtitle") }}
                </p>
              </div>
            </div>
            <Tag
              :value="`${workspace.invoices.length} ${t('billing.invoicesCount')}`"
              severity="secondary"
              class="text-xs!"
            />
          </div>

          <DataTable
            v-if="workspace.invoices.length"
            :value="workspace.invoices"
            responsiveLayout="scroll"
            stripedRows
            class="text-xs"
          >
            <Column field="invoiceNumber" :header="t('billing.colInvoice')" />
            <Column field="period" :header="t('billing.colPeriod')" />
            <Column field="dueDate" :header="t('billing.colDueDate')" />
            <Column :header="t('billing.colAmount')">
              <template #body="{ data }">
                <span class="font-bold font-heading tabular-nums text-text">
                  {{ money(data.totalCents, "NZD") }}
                </span>
              </template>
            </Column>
            <Column :header="t('billing.colStatus')">
              <template #body="{ data }">
                <Tag
                  :value="data.status"
                  :severity="invoiceSeverity(data.status)"
                  class="text-[10px]! uppercase"
                />
              </template>
            </Column>
            <Column :header="t('billing.colAction')">
              <template #body="{ data }">
                <Button
                  type="button"
                  severity="secondary"
                  variant="text"
                  size="small"
                  @click="previewInvoice = data"
                >
                  {{ t("billing.viewInvoice") }}
                </Button>
              </template>
            </Column>
          </DataTable>

          <div
            v-else
            class="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-muted"
          >
            {{ t("billing.noInvoicesYet") }}
          </div>
        </div>
      </template>
    </Card>

    <!-- Store Email & Alert Preferences -->
    <Card>
      <template #content>
        <form class="space-y-4" @submit.prevent="saveNotifications">
          <div class="flex items-center gap-2.5">
            <Bell :size="18" class="text-accent" />
            <div>
              <h3 class="text-base font-bold text-text m-0">
                {{ t("billing.notificationsTitle") }}
              </h3>
              <p class="text-xs text-muted m-0">
                {{ t("billing.notificationsSubtitle") }}
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="flex flex-col gap-1.5">
              <label for="billing-email-input" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {{ t("billing.invoiceEmailLabel") }}
              </label>
              <InputText
                id="billing-email-input"
                v-model="billingEmail"
                type="email"
                placeholder="accounts@yourbusiness.co.nz"
                fluid
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label for="alert-emails-input" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {{ t("billing.extraAlertEmailsLabel") }}
              </label>
              <InputText
                id="alert-emails-input"
                v-model="alertEmailsCsv"
                placeholder="manager@shop.co.nz, owner@shop.co.nz"
                fluid
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]">
              <span class="text-xs font-medium text-text">{{ t("billing.prefBillingEmails") }}</span>
              <ToggleSwitch v-model="notifPrefs.billingEmails" />
            </div>
            <div class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]">
              <span class="text-xs font-medium text-text">{{ t("billing.prefOverdueAlerts") }}</span>
              <ToggleSwitch v-model="notifPrefs.overdueAlerts" />
            </div>
            <div class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]">
              <span class="text-xs font-medium text-text">{{ t("billing.prefLowStock") }}</span>
              <ToggleSwitch v-model="notifPrefs.lowStockDigest" />
            </div>
            <div class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]">
              <span class="text-xs font-medium text-text">{{ t("billing.prefSystemAlerts") }}</span>
              <ToggleSwitch v-model="notifPrefs.systemAlerts" />
            </div>
          </div>

          <div class="flex justify-end">
            <Button
              type="submit"
              severity="primary"
              class="min-h-11"
              :disabled="savingPrefs || !workspace.activeWorkspace"
            >
              {{ t("common.save") }}
            </Button>
          </div>
        </form>
      </template>
    </Card>

    <!-- Printable Invoice Preview Dialog -->
    <Dialog
      :visible="Boolean(previewInvoice)"
      modal
      :draggable="false"
      class="w-full! max-w-lg!"
      :header="previewInvoice ? `${t('billing.colInvoice')} ${previewInvoice.invoiceNumber}` : ''"
      @update:visible="(val) => { if (!val) previewInvoice = null; }"
    >
      <div v-if="previewInvoice" class="space-y-4 text-xs">
        <div class="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border)]">
          <div>
            <strong class="block text-sm text-text">{{ previewInvoice.workspaceName }}</strong>
            <span class="text-muted">{{ t("billing.colPeriod") }}: {{ previewInvoice.period }}</span>
          </div>
          <Tag
            :value="previewInvoice.status"
            :severity="invoiceSeverity(previewInvoice.status)"
            class="uppercase"
          />
        </div>

        <div class="space-y-2">
          <div
            v-for="line in previewInvoice.lineItems"
            :key="line.description"
            class="flex items-center justify-between gap-2 py-1.5 border-b border-white/6"
          >
            <span class="text-text">{{ line.description }}</span>
            <strong class="tabular-nums text-text">{{ money(line.totalCents, "NZD") }}</strong>
          </div>
        </div>

        <div class="space-y-1 text-right tabular-nums pt-2">
          <div class="text-muted">Subtotal (ex GST): {{ money(previewInvoice.subtotalCents, "NZD") }}</div>
          <div class="text-muted">NZ GST (15%): {{ money(previewInvoice.gstCents, "NZD") }}</div>
          <div class="text-base font-bold font-heading text-accent">
            Total Due: {{ money(previewInvoice.totalCents, "NZD") }}
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
          <Button type="button" severity="secondary" variant="outlined" @click="printWindow">
            {{ t("billing.printInvoice") }}
          </Button>
          <Button type="button" severity="primary" @click="previewInvoice = null">
            {{ t("common.close") }}
          </Button>
        </div>
      </div>
    </Dialog>

    <SupportContactDrawer
      v-model="supportOpen"
      default-topic="billing"
      :default-subject="`Billing / Invoice — ${workspace.activeWorkspace?.name || store.profile.name}`"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, shallowRef, watch } from "vue";
import { Bell, CreditCard, FileText, LifeBuoy, MessageCircle } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import SupportContactDrawer from "@/components/SupportContactDrawer.vue";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { useAuth } from "@/stores/auth";
import {
  buildWhatsappSupportUrl,
  type InvoiceStatus,
  type StoreInvoice,
} from "@/lib/saas-types";
import { money } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";

const workspace = useWorkspace();
const store = useExpenses();
const auth = useAuth();
const { t } = useI18n();

const supportOpen = shallowRef(false);
const savingPrefs = shallowRef(false);
const previewInvoice = ref<StoreInvoice | null>(null);

const billingSummary = computed(() => {
  const b = workspace.activeWorkspace?.billing;
  return {
    planName: b?.planName ?? "Small Shop",
    monthlyBaseCents: b?.monthlyBaseCents ?? 2900,
    aiAddonCents: workspace.activeWorkspace?.managedAi?.enabled
      ? workspace.activeWorkspace.managedAi.extraMonthlyFeeCents
      : 0,
    nextInvoiceDate: b?.nextInvoiceDate ?? "",
    overdueDays: b?.overdueDays ?? 0,
    graceDays: b?.graceDays ?? workspace.platformConfig.defaultGraceDays,
    billingEmail: b?.billingEmail ?? auth.user.email ?? "",
  };
});

const monthlyTotalCents = computed(
  () => billingSummary.value.monthlyBaseCents + billingSummary.value.aiAddonCents,
);

const lifecycleStatus = computed(
  () => workspace.activeWorkspace?.lifecycleStatus ?? "trial",
);

const lifecycleLabel = computed(() =>
  t(`billing.status.${lifecycleStatus.value}`),
);

const lifecycleSeverity = computed<"success" | "info" | "warn" | "danger" | "secondary">(() => {
  switch (lifecycleStatus.value) {
    case "active":
      return "success";
    case "trial":
      return "info";
    case "pending_payment":
    case "past_due":
      return "warn";
    case "read_only":
    case "suspended":
      return "danger";
    default:
      return "secondary";
  }
});

const statusBanner = computed<{
  severity: "warn" | "error" | "info";
  title: string;
  detail: string;
} | null>(() => {
  if (lifecycleStatus.value === "pending_payment") {
    return {
      severity: "warn",
      title: t("billing.gatePendingTitle"),
      detail: t("billing.gatePendingSubtitle"),
    };
  }
  if (lifecycleStatus.value === "suspended") {
    return {
      severity: "error",
      title: t("billing.bannerSuspendedTitle"),
      detail: t("billing.bannerSuspendedDetail"),
    };
  }
  if (lifecycleStatus.value === "read_only") {
    return {
      severity: "error",
      title: t("billing.bannerReadOnlyTitle"),
      detail: t("billing.bannerReadOnlyDetail"),
    };
  }
  if (lifecycleStatus.value === "past_due" || billingSummary.value.overdueDays > 0) {
    return {
      severity: "warn",
      title: t("billing.bannerOverdueTitle", { days: billingSummary.value.overdueDays }),
      detail: t("billing.bannerOverdueDetail", {
        remaining: Math.max(0, billingSummary.value.graceDays - billingSummary.value.overdueDays),
      }),
    };
  }
  return null;
});

const whatsappUrl = computed(() =>
  buildWhatsappSupportUrl({
    phoneDigits: workspace.platformConfig.supportWhatsappNumber,
    workspaceName: workspace.activeWorkspace?.name || store.profile.name,
    workspaceId: workspace.activeWorkspace?.id,
    userEmail: billingSummary.value.billingEmail,
    topic: "Invoice & Billing",
  }),
);

const billingEmail = shallowRef(billingSummary.value.billingEmail);
const alertEmailsCsv = shallowRef(
  (workspace.activeWorkspace?.notificationPrefs?.alertEmails ?? []).join(", "),
);
const notifPrefs = reactive({
  billingEmails: workspace.activeWorkspace?.notificationPrefs?.billingEmails ?? true,
  overdueAlerts: workspace.activeWorkspace?.notificationPrefs?.overdueAlerts ?? true,
  lowStockDigest: workspace.activeWorkspace?.notificationPrefs?.lowStockDigest ?? true,
  systemAlerts: workspace.activeWorkspace?.notificationPrefs?.systemAlerts ?? true,
});

watch(
  () => workspace.activeWorkspace,
  (ws) => {
    if (!ws) return;
    billingEmail.value = ws.billing.billingEmail;
    alertEmailsCsv.value = (ws.notificationPrefs?.alertEmails ?? []).join(", ");
    notifPrefs.billingEmails = ws.notificationPrefs?.billingEmails ?? true;
    notifPrefs.overdueAlerts = ws.notificationPrefs?.overdueAlerts ?? true;
    notifPrefs.lowStockDigest = ws.notificationPrefs?.lowStockDigest ?? true;
    notifPrefs.systemAlerts = ws.notificationPrefs?.systemAlerts ?? true;
  },
);

function invoiceSeverity(status: InvoiceStatus): "success" | "warn" | "danger" | "secondary" {
  if (status === "paid") return "success";
  if (status === "open") return "warn";
  if (status === "overdue") return "danger";
  return "secondary";
}

function printWindow() {
  if (typeof window !== "undefined") {
    window.print();
  }
}

async function saveNotifications() {
  savingPrefs.value = true;
  try {
    const alertEmails = alertEmailsCsv.value
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    await workspace.saveNotificationPreferences(
      {
        ...notifPrefs,
        alertEmails,
      },
      billingEmail.value,
    );
    store.message = t("billing.notificationsSaved");
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    savingPrefs.value = false;
  }
}
</script>
