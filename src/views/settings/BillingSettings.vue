<template>
  <div class="space-y-5">
    <!-- Stripe Checkout Return Feedback -->
    <Message v-if="checkoutFeedback === 'success'" severity="success" :closable="false">
      {{ t("billing.checkoutSuccessToast") }}
    </Message>
    <Message v-else-if="checkoutFeedback === 'cancelled'" severity="info" :closable="false">
      {{ t("billing.checkoutCancelledToast") }}
    </Message>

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
          <Button
            type="button"
            size="small"
            severity="primary"
            :disabled="stripeBusy || !canManageBilling"
            @click="payWithStripe()"
          >
            {{ t("billing.payOnlineStripe") }}
          </Button>
          <Button
            v-if="whatsappUrl"
            as="a"
            :href="whatsappUrl"
            target="_blank"
            rel="noopener noreferrer"
            size="small"
            severity="secondary"
            variant="outlined"
            class="inline-flex items-center gap-1.5 no-underline"
          >
            <MessageCircle :size="14" />
            <span>{{ t("support.chatOnWhatsapp") }}</span>
          </Button>
        </div>
      </div>
    </Message>

    <!-- 30-Day Free Trial Progress Card -->
    <Card v-if="lifecycleStatus === 'trial' && workspace.trialDaysRemaining !== null" class="border-[var(--accent)]/40!">
      <template #content>
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong class="block text-sm font-bold text-text">
                {{ t("billing.trialProgressTitle", { days: workspace.trialDaysRemaining }) }}
              </strong>
              <span class="text-xs text-muted">
                {{
                  t("billing.trialProgressSubtitle", {
                    endDate: trialEndDateLabel,
                    price: money(monthlyTotalCents, "NZD"),
                  })
                }}
              </span>
            </div>
            <Button
              type="button"
              severity="primary"
              size="small"
              class="min-h-10 inline-flex items-center gap-1.5"
              :disabled="stripeBusy || !canManageBilling"
              @click="payWithStripe()"
            >
              <CreditCard :size="15" />
              <span>{{ t("billing.activatePlanCta") }}</span>
            </Button>
          </div>
          <ProgressBar :value="trialProgressPercent" :showValue="false" class="h-2!" />
        </div>
      </template>
    </Card>

    <!-- Current Plan, Online Stripe Subscription & Quotas -->
    <Card>
      <template #content>
        <div class="space-y-5">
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

            <div class="flex items-center gap-2">
              <Tag
                v-if="workspace.activeWorkspace?.businessSize"
                :value="t(`business.sizes.${workspace.activeWorkspace.businessSize}.label`)"
                severity="secondary"
                class="text-xs!"
              />
              <Tag
                :value="lifecycleLabel"
                :severity="lifecycleSeverity"
                class="text-xs! uppercase"
              />
            </div>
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
                        : billingSummary.billingProvider === "stripe"
                          ? t("billing.autoRenewStripe")
                          : t("billing.noDelayedPayments")
                    }}
                  </span>
                </div>
              </template>
            </Card>
          </div>

          <!-- Usage & Plan Limits -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3 space-y-1.5 text-xs">
              <div class="flex justify-between gap-2">
                <span class="text-muted">{{ t("admin.planMaxUsers") }}</span>
                <strong class="tabular-nums text-text">{{ workspace.members.length }} / {{ maxUsers }}</strong>
              </div>
              <ProgressBar :value="memberUsagePct" :showValue="false" class="h-1.5!" />
            </div>

            <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3 space-y-1.5 text-xs">
              <div class="flex justify-between gap-2">
                <span class="text-muted">{{ t("admin.planMaxProducts") }}</span>
                <strong class="tabular-nums text-text">{{ store.products.length }} / {{ maxProducts.toLocaleString() }}</strong>
              </div>
              <ProgressBar :value="productUsagePct" :showValue="false" class="h-1.5!" />
            </div>

            <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3 space-y-1.5 text-xs">
              <div class="flex justify-between gap-2">
                <span class="text-muted">{{ t("billing.aiUsageMonth") }}</span>
                <strong class="tabular-nums text-text">
                  {{ workspace.currentMonthAiUsage?.requests ?? 0 }} / {{ maxAiRequests }}
                </strong>
              </div>
              <ProgressBar :value="aiUsagePct" :showValue="false" class="h-1.5!" />
            </div>
          </div>

          <!-- Online Subscription via Stripe -->
          <div class="rounded-xl border border-[var(--success-border)] bg-[var(--success-bg)]/25 p-4 space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="space-y-0.5">
                <strong class="block text-sm font-bold text-text">
                  {{ t("billing.onlineSubscriptionTitle") }}
                </strong>
                <span class="block text-xs text-muted">
                  {{ t("billing.onlineSubscriptionSubtitle") }}
                </span>
              </div>
              <SelectButton
                v-model="selectedInterval"
                :options="intervalOptions"
                optionLabel="label"
                optionValue="value"
                :allowEmpty="false"
                size="small"
              />
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-end">
              <div class="md:col-span-2 flex flex-col gap-1">
                <label for="billing-plan-select" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.businessPlanLabel") }}
                </label>
                <Select
                  v-model="selectedPlanId"
                  inputId="billing-plan-select"
                  :options="planSelectOptions"
                  optionLabel="label"
                  optionValue="value"
                  fluid
                />
              </div>

              <div class="flex flex-wrap gap-2">
                <Button
                  type="button"
                  severity="primary"
                  class="min-h-11 flex-1 inline-flex items-center justify-center gap-1.5"
                  :disabled="stripeBusy || !canManageBilling"
                  @click="payWithStripe()"
                >
                  <CreditCard :size="15" />
                  <span>{{ t("billing.payOnlineStripe") }}</span>
                </Button>
                <Button
                  v-if="hasStripeCustomer"
                  type="button"
                  severity="secondary"
                  variant="outlined"
                  class="min-h-11 inline-flex items-center justify-center gap-1.5"
                  :disabled="stripeBusy || !canManageBilling"
                  @click="openPortal"
                >
                  <ExternalLink :size="14" />
                  <span>{{ t("billing.manageStripePortal") }}</span>
                </Button>
              </div>
            </div>
          </div>

          <!-- Bank Transfer Fallback Instructions -->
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
                <div class="flex items-center gap-1">
                  <Button
                    type="button"
                    severity="secondary"
                    variant="text"
                    size="small"
                    @click="previewInvoice = data"
                  >
                    {{ t("billing.viewInvoice") }}
                  </Button>
                  <a
                    v-if="data.invoicePdfUrl || data.hostedInvoiceUrl"
                    :href="data.invoicePdfUrl || data.hostedInvoiceUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="no-underline"
                  >
                    <Button type="button" severity="info" variant="text" size="small">
                      PDF
                    </Button>
                  </a>
                </div>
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
/**
 * Business Billing & Invoices settings view (`/settings/billing`): displays active plan,
 * 30-day trial countdown, quota meters, Stripe Checkout & Customer Portal launchers,
 * NZ bank transfer instructions, printable invoices, and email/alert preferences.
 *
 * Connected to:
 * - Reads workspace billing/invoices/quotas from `src/stores/workspace.ts`.
 * - Triggers Stripe Checkout & Portal via `workspace.startStripeCheckout` / `workspace.openStripePortal` -> `functions/src/stripe.ts`.
 */
import { computed, reactive, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import { Bell, CreditCard, ExternalLink, FileText, LifeBuoy, MessageCircle } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import ProgressBar from "primevue/progressbar";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import SupportContactDrawer from "@/components/SupportContactDrawer.vue";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { useAuth } from "@/stores/auth";
import {
  buildWhatsappSupportUrl,
  DEFAULT_PRICING_PLANS,
  getPlanEffectivePriceCents,
  type BillingInterval,
  type InvoiceStatus,
  type StoreInvoice,
} from "@/lib/saas-types";
import { formatIsoDate, money } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";

const workspace = useWorkspace();
const store = useExpenses();
const auth = useAuth();
const route = useRoute();
const { t } = useI18n();

// --- Plan Selection & Billing Summary ---
const supportOpen = shallowRef(false);
const savingPrefs = shallowRef(false);
const stripeBusy = shallowRef(false);
const previewInvoice = ref<StoreInvoice | null>(null);

const selectedPlanId = shallowRef(workspace.activeWorkspace?.billing.planId ?? "small-shop");
const selectedInterval = shallowRef<BillingInterval>(
  workspace.activeWorkspace?.billing.billingInterval ?? "month",
);

const checkoutFeedback = computed(() => String(route.query.checkout || ""));

const intervalOptions = computed(() => [
  { value: "month" as const, label: t("billing.monthlyOption") },
  { value: "year" as const, label: t("billing.annualOption") },
]);

const availablePlans = computed(() =>
  workspace.enabledPricingPlans.length
    ? workspace.enabledPricingPlans
    : [...DEFAULT_PRICING_PLANS],
);

const planSelectOptions = computed(() =>
  availablePlans.value.map((p) => {
    const price = getPlanEffectivePriceCents(p, selectedInterval.value);
    const unit = selectedInterval.value === "year" ? t("billing.perYear") : t("billing.perMonth");
    return {
      value: p.id,
      label: `${p.name} — ${money(price, "NZD")}/${unit} (${p.maxUsers} users · ${p.maxProducts.toLocaleString()} items)`,
    };
  }),
);

const hasStripeCustomer = computed(() =>
  Boolean(workspace.activeWorkspace?.billing.stripeCustomerId),
);

const billingSummary = computed(() => {
  const b = workspace.activeWorkspace?.billing;
  return {
    planName: b?.planName ?? "Small Shop",
    billingProvider: b?.billingProvider ?? "manual",
    monthlyBaseCents: b?.monthlyBaseCents ?? 3300,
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

const canManageBilling = computed(
  () =>
    Boolean(workspace.activeWorkspace) &&
    !workspace.isReadOnlyImpersonation &&
    workspace.can("manage_billing"),
);

// --- Trial Progress & Quota Usage ---
const trialEndDateLabel = computed(() => {
  const ts = workspace.activeWorkspace?.billing.trialEndsAt;
  return ts ? formatIsoDate(new Date(ts)) : billingSummary.value.nextInvoiceDate || "—";
});

const trialProgressPercent = computed(() => {
  const rem = workspace.trialDaysRemaining ?? 0;
  const total = workspace.platformConfig.defaultTrialDays || 30;
  return Math.min(100, Math.max(0, Math.round(((total - rem) / total) * 100)));
});

const maxUsers = computed(() => workspace.activeWorkspace?.quotas?.maxUsers ?? 5);
const maxProducts = computed(() => workspace.activeWorkspace?.quotas?.maxProducts ?? 1000);
const maxAiRequests = computed(
  () => workspace.activeWorkspace?.managedAi?.monthlyRequestLimit ?? 300,
);
const memberUsagePct = computed(() =>
  Math.min(100, Math.round((workspace.members.length / Math.max(1, maxUsers.value)) * 100)),
);
const productUsagePct = computed(() =>
  Math.min(100, Math.round((store.products.length / Math.max(1, maxProducts.value)) * 100)),
);
const aiUsagePct = computed(() =>
  Math.min(
    100,
    Math.round(
      ((workspace.currentMonthAiUsage?.requests ?? 0) / Math.max(1, maxAiRequests.value)) * 100,
    ),
  ),
);

// --- Lifecycle Status Badges & Action Banners ---
const lifecycleSeverity = computed<"success" | "info" | "warn" | "danger" | "secondary">(() => {
  switch (lifecycleStatus.value) {
    case "active":
    case "complimentary":
      return "success";
    case "trial":
      return "info";
    case "pending_payment":
    case "past_due":
    case "paused":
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
  if (lifecycleStatus.value === "paused") {
    return {
      severity: "warn",
      title: t("billing.status.paused"),
      detail: t("billing.bannerPausedDetail"),
    };
  }
  if (lifecycleStatus.value === "suspended") {
    return {
      severity: "error",
      title: t("billing.bannerSuspendedTitle"),
      detail: workspace.activeWorkspace?.blockClientMessage || t("billing.bannerSuspendedDetail"),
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
      detail:
        workspace.activeWorkspace?.billing.paymentFailureReason ||
        t("billing.bannerOverdueDetail", {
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

// --- Notification Preferences & Store Sync ---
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
    selectedPlanId.value = ws.billing.planId || "small-shop";
    selectedInterval.value = ws.billing.billingInterval ?? "month";
    billingEmail.value = ws.billing.billingEmail;
    alertEmailsCsv.value = (ws.notificationPrefs?.alertEmails ?? []).join(", ");
    notifPrefs.billingEmails = ws.notificationPrefs?.billingEmails ?? true;
    notifPrefs.overdueAlerts = ws.notificationPrefs?.overdueAlerts ?? true;
    notifPrefs.lowStockDigest = ws.notificationPrefs?.lowStockDigest ?? true;
    notifPrefs.systemAlerts = ws.notificationPrefs?.systemAlerts ?? true;
  },
);

// --- Stripe Checkout, Portal & Notification Actions ---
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

async function payWithStripe() {
  if (stripeBusy.value || !canManageBilling.value) return;
  stripeBusy.value = true;
  try {
    // Calls `src/stores/workspace.ts` -> `functions/src/stripe.ts -> createStripeCheckoutSession`.
    const url = await workspace.startStripeCheckout({
      planId: selectedPlanId.value,
      interval: selectedInterval.value,
    });
    window.location.assign(url);
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    stripeBusy.value = false;
  }
}

async function openPortal() {
  if (stripeBusy.value || !canManageBilling.value) return;
  stripeBusy.value = true;
  try {
    // Calls `src/stores/workspace.ts` -> `functions/src/stripe.ts -> createStripePortalSession`.
    const url = await workspace.openStripePortal();
    window.location.assign(url);
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    stripeBusy.value = false;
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
