<template>
  <div class="space-y-5">
    <Message v-if="!workspace.isPlatformOwner" severity="error" :closable="false">
      {{ t("admin.unauthorized") }}
    </Message>

    <template v-else>
      <Message v-if="workspace.error" severity="error" :closable="false">
        {{ workspace.error }}
      </Message>

      <!-- Top Bar: Refresh + Quick Log Client Payment -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <SelectButton
          v-model="activeTab"
          :options="tabOptions"
          optionLabel="label"
          optionValue="value"
          :allowEmpty="false"
        />

        <div class="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            size="small"
            class="min-h-10 inline-flex items-center gap-1.5"
            :disabled="workspace.loading"
            @click="workspace.loadBackofficeData()"
          >
            <RefreshCw :size="14" :class="{ 'animate-spin': workspace.loading }" />
            <span>{{ t("common.refresh") }}</span>
          </Button>
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            size="small"
            class="min-h-10 inline-flex items-center gap-1.5"
            @click="newClientOpen = true"
          >
            <Plus :size="15" />
            <span>{{ t("admin.createClientButton") }}</span>
          </Button>
          <Button
            type="button"
            severity="primary"
            size="small"
            class="min-h-10 inline-flex items-center gap-1.5"
            @click="openQuickPayment(null)"
          >
            <BadgeDollarSign :size="15" />
            <span>{{ t("admin.logClientPayment") }}</span>
          </Button>
        </div>
      </div>

      <!-- KPI Overview Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <Card class="card-compact">
          <template #content>
            <div class="grid gap-0.5">
              <span class="text-xs text-muted">{{ t("admin.kpiTotalProjects") }}</span>
              <strong class="text-2xl font-bold font-heading tabular-nums text-text">
                {{ workspace.allWorkspaces.length }}
              </strong>
            </div>
          </template>
        </Card>
        <Card class="card-compact">
          <template #content>
            <div class="grid gap-0.5">
              <span class="text-xs text-muted">{{ t("admin.kpiBusinessStores") }}</span>
              <strong class="text-2xl font-bold font-heading tabular-nums text-accent">
                {{ businessCount }}
              </strong>
            </div>
          </template>
        </Card>
        <Card class="card-compact">
          <template #content>
            <div class="grid gap-0.5">
              <span class="text-xs text-muted">{{ t("admin.kpiTrials") }}</span>
              <strong class="text-2xl font-bold font-heading tabular-nums text-text">
                {{ activeTrialCount }}
              </strong>
              <span v-if="trialsEndingSoonCount" class="text-[11px] text-[var(--warning-colour)] tabular-nums">
                {{ trialsEndingSoonCount }} {{ t("admin.endingSoonShort") }}
              </span>
            </div>
          </template>
        </Card>
        <Card class="card-compact">
          <template #content>
            <div class="grid gap-0.5">
              <span class="text-xs text-muted">{{ t("admin.kpiOverdue") }}</span>
              <strong class="text-2xl font-bold font-heading tabular-nums text-[var(--warning-colour)]">
                {{ overdueCount }}
              </strong>
            </div>
          </template>
        </Card>
        <Card class="card-compact">
          <template #content>
            <div class="grid gap-0.5">
              <span class="text-xs text-muted">{{ t("admin.kpiMrr") }}</span>
              <strong class="text-2xl font-bold font-heading tabular-nums text-accent">
                {{ money(estimatedMrrCents, "NZD") }}
              </strong>
              <span class="text-[11px] text-muted tabular-nums">
                ARR {{ money(estimatedMrrCents * 12, "NZD") }}
              </span>
            </div>
          </template>
        </Card>
        <Card class="card-compact">
          <template #content>
            <div class="grid gap-0.5">
              <span class="text-xs text-muted">{{ t("admin.kpiManagedAi") }}</span>
              <strong class="text-2xl font-bold font-heading tabular-nums text-text">
                {{ managedAiCount }}
              </strong>
            </div>
          </template>
        </Card>
      </div>

      <!-- TAB 1: All Projects & Stores -->
      <Card v-if="activeTab === 'projects'">
        <template #content>
          <div class="space-y-4">
            <!-- Smart Action Queue Filters -->
            <div class="flex flex-wrap items-center gap-1.5">
              <Button
                v-for="q in queueOptions"
                :key="q.value"
                type="button"
                size="small"
                :severity="queueFilter === q.value ? 'primary' : 'secondary'"
                :variant="queueFilter === q.value ? undefined : 'outlined'"
                class="text-xs!"
                @click="queueFilter = q.value"
              >
                {{ q.label }}
              </Button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <InputText
                v-model="search"
                :placeholder="t('admin.searchProjectsPlaceholder')"
                fluid
              />
              <Select
                v-model="modeFilter"
                :options="modeFilterOptions"
                optionLabel="label"
                optionValue="value"
                fluid
              />
              <Select
                v-model="statusFilter"
                :options="statusFilterOptions"
                optionLabel="label"
                optionValue="value"
                fluid
              />
            </div>

            <DataTable
              :value="filteredWorkspaces"
              responsiveLayout="scroll"
              stripedRows
              class="text-xs"
            >
              <Column :header="t('admin.colStore')">
                <template #body="{ data }">
                  <div class="grid gap-0.5">
                    <div class="flex items-center gap-1.5">
                      <strong class="text-text">{{ data.name }}</strong>
                      <Tag
                        v-if="data.businessSize"
                        :value="t(`business.sizes.${data.businessSize}.label`)"
                        severity="secondary"
                        class="text-[9px]!"
                      />
                    </div>
                    <span class="text-[11px] text-muted">{{ data.ownerEmail }}</span>
                  </div>
                </template>
              </Column>
              <Column :header="t('admin.colMode')">
                <template #body="{ data }">
                  <div class="flex flex-col gap-0.5">
                    <Tag
                      :value="data.mode"
                      :severity="data.mode === 'business' ? 'info' : 'secondary'"
                      class="text-[10px]! uppercase w-fit"
                    />
                    <span v-if="data.billing?.billingProvider === 'stripe'" class="text-[10px] text-accent font-semibold">
                      Stripe
                    </span>
                  </div>
                </template>
              </Column>
              <Column :header="t('billing.colStatus')">
                <template #body="{ data }">
                  <div class="grid gap-0.5">
                    <Tag
                      :value="data.lifecycleStatus"
                      :severity="statusSeverity(data.lifecycleStatus)"
                      class="text-[10px]! uppercase w-fit"
                    />
                    <span
                      v-if="data.lifecycleStatus === 'trial' && trialLeftFor(data) !== null"
                      class="text-[10px] tabular-nums"
                      :class="(trialLeftFor(data) ?? 30) <= 7 ? 'text-[var(--warning-colour)] font-semibold' : 'text-muted'"
                    >
                      {{ trialLeftFor(data) }}d left
                    </span>
                  </div>
                </template>
              </Column>
              <Column :header="t('admin.colFee')">
                <template #body="{ data }">
                  <div class="tabular-nums">
                    <strong class="text-text">
                      {{
                        money(
                          data.billing.monthlyBaseCents +
                            (data.managedAi?.enabled ? data.managedAi.extraMonthlyFeeCents : 0),
                          "NZD",
                        )
                      }}
                    </strong>
                    <Tag
                      v-if="data.managedAi?.enabled"
                      value="AI"
                      severity="success"
                      class="ml-1 text-[9px]!"
                    />
                  </div>
                </template>
              </Column>
              <Column :header="t('admin.colUsage')">
                <template #body="{ data }">
                  <span class="text-muted tabular-nums">
                    {{ data.stats?.memberCount ?? 1 }}u · {{ data.stats?.saleCount ?? 0 }}s · {{ data.stats?.expenseCount ?? 0 }}e
                  </span>
                </template>
              </Column>
              <Column :header="t('billing.colAction')">
                <template #body="{ data }">
                  <div class="flex flex-wrap items-center gap-1">
                    <Button
                      type="button"
                      severity="primary"
                      size="small"
                      class="text-xs!"
                      :disabled="openingWorkspaceId === data.id"
                      @click="openStoreAsUser(data)"
                    >
                      <Eye :size="13" />
                      <span>{{ t("admin.openAsUser") }}</span>
                    </Button>
                    <Button
                      type="button"
                      severity="secondary"
                      variant="outlined"
                      size="small"
                      class="text-xs!"
                      @click="controllingWorkspaceId = data.id"
                    >
                      <SlidersHorizontal :size="13" />
                      <span>{{ t("admin.control") }}</span>
                    </Button>
                    <Button
                      type="button"
                      :severity="isHardBlockedStatus(data.lifecycleStatus) ? 'success' : 'warn'"
                      variant="text"
                      size="small"
                      rounded
                      :aria-label="
                        isHardBlockedStatus(data.lifecycleStatus)
                          ? t('admin.quickActivate')
                          : t('admin.quickBlockUnpaid')
                      "
                      :title="
                        isHardBlockedStatus(data.lifecycleStatus)
                          ? t('admin.quickActivate')
                          : t('admin.quickBlockUnpaid')
                      "
                      :disabled="togglingWorkspaceId === data.id"
                      @click="toggleWorkspacePaymentLock(data)"
                    >
                      <Unlock v-if="isHardBlockedStatus(data.lifecycleStatus)" :size="15" />
                      <Lock v-else :size="15" />
                    </Button>
                    <Button
                      type="button"
                      severity="success"
                      variant="text"
                      size="small"
                      rounded
                      :aria-label="t('admin.logClientPayment')"
                      :title="t('admin.logClientPayment')"
                      @click="openQuickPayment(data)"
                    >
                      <BadgeDollarSign :size="15" />
                    </Button>
                  </div>
                </template>
              </Column>
            </DataTable>
          </div>
        </template>
      </Card>

      <!-- TAB 2: Email Logs -->
      <Card v-else-if="activeTab === 'emails'">
        <template #content>
          <DataTable
            :value="workspace.emailLogs"
            responsiveLayout="scroll"
            stripedRows
            class="text-xs"
          >
            <Column :header="t('expenses.date')">
              <template #body="{ data }">
                <span class="tabular-nums text-muted">
                  {{ new Date(data.createdAt).toLocaleString() }}
                </span>
              </template>
            </Column>
            <Column field="template" :header="t('admin.colTemplate')" />
            <Column field="subject" :header="t('support.subjectLabel')" />
            <Column :header="t('admin.colRecipients')">
              <template #body="{ data }">
                <span>{{ (data.to || []).join(", ") }}</span>
              </template>
            </Column>
            <Column :header="t('billing.colStatus')">
              <template #body="{ data }">
                <Tag
                  :value="data.status"
                  :severity="data.status === 'sent' ? 'success' : data.status === 'failed' ? 'danger' : 'info'"
                  class="text-[10px]! uppercase"
                />
              </template>
            </Column>
          </DataTable>
        </template>
      </Card>

      <!-- TAB 3: Support Tickets -->
      <Card v-else-if="activeTab === 'tickets'">
        <template #content>
          <DataTable
            :value="workspace.supportTickets"
            responsiveLayout="scroll"
            stripedRows
            class="text-xs"
          >
            <Column :header="t('expenses.date')">
              <template #body="{ data }">
                <span class="tabular-nums text-muted">
                  {{ new Date(data.createdAt).toLocaleString() }}
                </span>
              </template>
            </Column>
            <Column field="workspaceName" :header="t('admin.colStore')" />
            <Column field="userEmail" :header="t('auth.emailLabel')" />
            <Column field="subject" :header="t('support.subjectLabel')" />
            <Column field="message" :header="t('support.messageLabel')" />
            <Column :header="t('billing.colStatus')">
              <template #body="{ data }">
                <Select
                  :modelValue="data.status"
                  :options="ticketStatusOptions"
                  optionLabel="label"
                  optionValue="value"
                  size="small"
                  @update:modelValue="(st) => handleTicketStatusChange(data.id, st)"
                />
              </template>
            </Column>
          </DataTable>
        </template>
      </Card>

      <!-- TAB 4: Global Platform Config -->
      <Card v-else>
        <template #content>
          <form class="space-y-6" @submit.prevent="saveGlobalConfig">
            <!-- Business Access & Payment Gate Policy -->
            <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-4">
              <div class="space-y-0.5">
                <h3 class="text-sm sm:text-base font-bold text-text m-0">
                  {{ t("admin.businessAccessTitle") }}
                </h3>
                <p class="text-xs text-muted m-0">
                  {{ t("admin.businessAccessSubtitle") }}
                </p>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div class="flex flex-col gap-1.5">
                  <label for="cfg-biz-policy" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.businessPolicyLabel") }}
                  </label>
                  <Select
                    v-model="configDraft.businessModePolicy"
                    inputId="cfg-biz-policy"
                    :options="businessPolicyOptions"
                    optionLabel="label"
                    optionValue="value"
                    fluid
                  />
                </div>

                <div class="flex flex-col gap-1.5">
                  <label for="cfg-trial-days" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.defaultTrialDaysLabel") }}
                  </label>
                  <InputText
                    id="cfg-trial-days"
                    v-model="configDraft.defaultTrialDaysText"
                    inputmode="numeric"
                    fluid
                  />
                </div>

                <div class="flex flex-col gap-1.5">
                  <label for="cfg-grace-days" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.graceDays") }}
                  </label>
                  <InputText
                    id="cfg-grace-days"
                    v-model="configDraft.defaultGraceDaysText"
                    inputmode="numeric"
                    fluid
                  />
                </div>
              </div>
            </div>

            <!-- Business Plans Pricing & Limits -->
            <div class="space-y-3">
              <div class="space-y-0.5">
                <h3 class="text-sm sm:text-base font-bold text-text m-0">
                  {{ t("admin.plansEditorTitle") }}
                </h3>
                <p class="text-xs text-muted m-0">
                  {{ t("admin.plansEditorSubtitle") }}
                </p>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div
                  v-for="plan in planDrafts"
                  :key="plan.id"
                  class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-3"
                >
                  <div class="flex items-center justify-between gap-2">
                    <strong class="text-sm font-bold text-text">{{ plan.id }}</strong>
                    <div class="flex items-center gap-2">
                      <span class="text-xs text-muted">
                        {{ plan.enabled ? t("admin.planEnabled") : t("admin.planDisabled") }}
                      </span>
                      <ToggleSwitch v-model="plan.enabled" />
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div class="flex flex-col gap-1">
                      <label class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {{ t("admin.planNameLabel") }}
                      </label>
                      <InputText v-model="plan.name" fluid />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {{ t("admin.monthlyBaseFee") }} (NZD)
                      </label>
                      <InputText v-model="plan.monthlyPriceText" inputmode="decimal" fluid />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {{ t("admin.annualFeeLabel") }} (NZD)
                      </label>
                      <InputText v-model="plan.annualPriceText" inputmode="decimal" fluid />
                    </div>
                  </div>

                  <div class="grid grid-cols-3 gap-2.5">
                    <div class="flex flex-col gap-1">
                      <label class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {{ t("admin.planTrialDays") }}
                      </label>
                      <InputText v-model="plan.trialDaysText" inputmode="numeric" fluid />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {{ t("admin.planMaxUsers") }}
                      </label>
                      <InputText v-model="plan.maxUsersText" inputmode="numeric" fluid />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {{ t("admin.planMaxProducts") }}
                      </label>
                      <InputText v-model="plan.maxProductsText" inputmode="numeric" fluid />
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-white/8">
                    <div class="flex flex-col gap-1">
                      <label class="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        Stripe Monthly Price ID (optional)
                      </label>
                      <InputText v-model="plan.stripeMonthlyPriceId" placeholder="price_..." fluid />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        Stripe Annual Price ID (optional)
                      </label>
                      <InputText v-model="plan.stripeAnnualPriceId" placeholder="price_..." fluid />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Support & Bank Details -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/8">
              <div class="flex flex-col gap-1.5">
                <label for="cfg-whatsapp" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.whatsappNumberLabel") }}
                </label>
                <InputText id="cfg-whatsapp" v-model="configDraft.supportWhatsappNumber" placeholder="64210000000" fluid />
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="cfg-email" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.supportEmailLabel") }}
                </label>
                <InputText id="cfg-email" v-model="configDraft.supportEmail" type="email" fluid />
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="cfg-bank-name" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.bankAccountName") }}
                </label>
                <InputText id="cfg-bank-name" v-model="configDraft.bankAccountName" fluid />
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="cfg-bank-num" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.bankAccountNumber") }}
                </label>
                <InputText id="cfg-bank-num" v-model="configDraft.bankAccountNumber" fluid />
              </div>
            </div>

            <div class="flex flex-col gap-1.5">
              <label for="cfg-announce" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {{ t("admin.globalAnnouncementLabel") }}
              </label>
              <InputText
                id="cfg-announce"
                v-model="announcementText"
                :placeholder="t('admin.globalAnnouncementPlaceholder')"
                fluid
              />
            </div>

            <div class="flex justify-end">
              <Button type="submit" severity="primary" class="min-h-11" :disabled="savingConfig">
                {{ t("common.save") }}
              </Button>
            </div>
          </form>
        </template>
      </Card>

      <StoreControlDrawer
        :target="controllingWorkspace"
        @close="controllingWorkspaceId = null"
      />

      <QuickClientPaymentDrawer
        v-model="quickPayOpen"
        :preselected-workspace="quickPayWorkspace"
        @recorded="workspace.loadBackofficeData()"
      />

      <NewClientStoreDrawer
        v-model="newClientOpen"
        @created="workspace.loadBackofficeData()"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Platform Owner Admin Backoffice view (`/admin`): multi-tenant store oversight,
 * smart triage queues, email & support ticket logs, client payment/provisioning drawers,
 * store impersonation, and global pricing/policy configuration.
 *
 * Connected to:
 * - Gated by `workspace.isPlatformOwner` (`src/stores/workspace.ts`, `src/main.ts` router guard).
 * - Invokes admin store actions backed by `src/lib/workspace-cloud.ts` and Cloud Functions (`functions/src/provisioning.ts`, `functions/src/billing.ts`, `functions/src/stripe.ts`).
 * - Renders `StoreControlDrawer.vue`, `QuickClientPaymentDrawer.vue`, and `NewClientStoreDrawer.vue`.
 */
import { computed, onMounted, reactive, ref, shallowRef } from "vue";
import { useRouter } from "vue-router";
import { BadgeDollarSign, Eye, Lock, Plus, RefreshCw, SlidersHorizontal, Unlock } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import StoreControlDrawer from "@/components/admin/StoreControlDrawer.vue";
import QuickClientPaymentDrawer from "@/components/admin/QuickClientPaymentDrawer.vue";
import NewClientStoreDrawer from "@/components/admin/NewClientStoreDrawer.vue";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { money, parseOptionalMoney } from "@/lib/finance";
import {
  DEFAULT_PRICING_PLANS,
  getPlanAnnualPriceCents,
  getTrialDaysRemaining,
  isWorkspaceHardBlocked,
  type BillingPlan,
  type BusinessModePolicy,
  type WorkspaceDocument,
  type WorkspaceLifecycleStatus,
} from "@/lib/saas-types";
import { useI18n } from "@/lib/i18n";

const workspace = useWorkspace();
const store = useExpenses();
const router = useRouter();
const { t } = useI18n();

// --- Tabs, Filters & Drawer State ---
const activeTab = shallowRef<"projects" | "emails" | "tickets" | "config">("projects");
const search = shallowRef("");
const modeFilter = shallowRef<"all" | "business" | "personal">("all");
const statusFilter = shallowRef<"all" | WorkspaceLifecycleStatus>("all");
const queueFilter = shallowRef<"all" | "trials_ending" | "overdue" | "blocked" | "inactive" | "near_quota">("all");

// Store the selected ID rather than a static snapshot so `StoreControlDrawer` always
// receives live updates after `adminUpdateWorkspace` replaces the item in `allWorkspaces`.
const controllingWorkspaceId = shallowRef<string | null>(null);
const controllingWorkspace = computed<WorkspaceDocument | null>(
  () => workspace.allWorkspaces.find((w) => w.id === controllingWorkspaceId.value) ?? null,
);
const quickPayOpen = shallowRef(false);
const quickPayWorkspace = ref<WorkspaceDocument | null>(null);
const newClientOpen = shallowRef(false);
const savingConfig = shallowRef(false);
const togglingWorkspaceId = shallowRef<string | null>(null);
const openingWorkspaceId = shallowRef<string | null>(null);

// --- Platform Config & Plan Drafts ---
interface PlanDraft {
  id: string;
  name: string;
  tagline: string;
  businessSize?: BillingPlan["businessSize"];
  monthlyPriceText: string;
  annualPriceText: string;
  trialDaysText: string;
  maxUsersText: string;
  maxProductsText: string;
  includedAiRequests?: number;
  stripeMonthlyPriceId: string;
  stripeAnnualPriceId: string;
  enabled: boolean;
  gstIncluded: boolean;
  recommended?: boolean;
  features: string[];
}

function toPlanDrafts(plans: readonly BillingPlan[]): PlanDraft[] {
  const source = plans.length ? plans : DEFAULT_PRICING_PLANS;
  return source.map((plan) => ({
    id: plan.id,
    name: plan.name,
    tagline: plan.tagline,
    businessSize: plan.businessSize,
    monthlyPriceText: (plan.monthlyPriceCents / 100).toFixed(2),
    annualPriceText: (getPlanAnnualPriceCents(plan) / 100).toFixed(2),
    trialDaysText: String(plan.trialDays),
    maxUsersText: String(plan.maxUsers),
    maxProductsText: String(plan.maxProducts),
    includedAiRequests: plan.includedAiRequests,
    stripeMonthlyPriceId: plan.stripeMonthlyPriceId ?? "",
    stripeAnnualPriceId: plan.stripeAnnualPriceId ?? "",
    enabled: plan.enabled !== false,
    gstIncluded: plan.gstIncluded,
    recommended: plan.recommended,
    features: [...plan.features],
  }));
}

const configDraft = reactive({
  businessModePolicy: (workspace.platformConfig.businessModePolicy ?? "open") as BusinessModePolicy,
  defaultTrialDaysText: String(workspace.platformConfig.defaultTrialDays ?? 30),
  defaultGraceDaysText: String(workspace.platformConfig.defaultGraceDays ?? 7),
  supportWhatsappNumber: workspace.platformConfig.supportWhatsappNumber,
  supportEmail: workspace.platformConfig.supportEmail,
  bankAccountName: workspace.platformConfig.bankAccountName,
  bankAccountNumber: workspace.platformConfig.bankAccountNumber,
});
const planDrafts = ref<PlanDraft[]>(toPlanDrafts(workspace.platformConfig.pricingPlans));
const announcementText = shallowRef(
  workspace.platformConfig.globalAnnouncement?.message ?? "",
);

const businessPolicyOptions = computed(() => [
  { value: "open" as const, label: t("admin.policyOpen") },
  { value: "require_payment" as const, label: t("admin.policyRequirePayment") },
  { value: "disabled" as const, label: t("admin.policyDisabled") },
]);

const tabOptions = computed(() => [
  { value: "projects" as const, label: t("admin.tabs.projects") },
  { value: "emails" as const, label: t("admin.tabs.emails") },
  { value: "tickets" as const, label: t("admin.tabs.tickets") },
  { value: "config" as const, label: t("admin.tabs.config") },
]);

const modeFilterOptions = computed(() => [
  { value: "all" as const, label: t("admin.filterAllModes") },
  { value: "business" as const, label: "Business" },
  { value: "personal" as const, label: "Personal" },
]);

const statusFilterOptions = computed(() => [
  { value: "all" as const, label: t("admin.filterAllStatuses") },
  { value: "pending_payment" as const, label: t("billing.status.pending_payment") },
  { value: "trial" as const, label: t("billing.status.trial") },
  { value: "active" as const, label: t("billing.status.active") },
  { value: "complimentary" as const, label: t("billing.status.complimentary") },
  { value: "past_due" as const, label: t("billing.status.past_due") },
  { value: "read_only" as const, label: t("billing.status.read_only") },
  { value: "paused" as const, label: t("billing.status.paused") },
  { value: "suspended" as const, label: t("billing.status.suspended") },
]);

// --- KPI Aggregations & Smart Action Queues ---
function trialLeftFor(ws: WorkspaceDocument): number | null {
  if (ws.lifecycleStatus !== "trial") return null;
  return getTrialDaysRemaining(ws.billing.trialEndsAt);
}

const activeTrialCount = computed(
  () => workspace.allWorkspaces.filter((w) => w.lifecycleStatus === "trial").length,
);

const trialsEndingSoonCount = computed(
  () =>
    workspace.allWorkspaces.filter((w) => {
      const rem = trialLeftFor(w);
      return rem !== null && rem <= 7;
    }).length,
);

const queueOptions = computed(() => [
  { value: "all" as const, label: t("common.all") },
  { value: "trials_ending" as const, label: `${t("admin.queues.trialsEnding")} (${trialsEndingSoonCount.value})` },
  { value: "overdue" as const, label: t("admin.queues.overdue") },
  { value: "blocked" as const, label: t("admin.queues.blocked") },
  { value: "inactive" as const, label: t("admin.queues.inactive") },
  { value: "near_quota" as const, label: t("admin.queues.nearQuota") },
]);

const ticketStatusOptions = [
  { value: "open" as const, label: "Open" },
  { value: "in_progress" as const, label: "In Progress" },
  { value: "resolved" as const, label: "Resolved" },
];

const businessCount = computed(
  () => workspace.allWorkspaces.filter((w) => w.mode === "business").length,
);

const overdueCount = computed(
  () =>
    workspace.allWorkspaces.filter(
      (w) =>
        w.lifecycleStatus === "pending_payment" ||
        w.lifecycleStatus === "past_due" ||
        w.lifecycleStatus === "read_only" ||
        w.lifecycleStatus === "suspended",
    ).length,
);

const managedAiCount = computed(
  () => workspace.allWorkspaces.filter((w) => w.managedAi?.enabled).length,
);

const estimatedMrrCents = computed(() =>
  workspace.allWorkspaces
    .filter(
      (w) =>
        w.mode === "business" &&
        w.lifecycleStatus !== "archived" &&
        w.lifecycleStatus !== "complimentary" &&
        w.lifecycleStatus !== "paused",
    )
    .reduce(
      (sum, w) =>
        sum +
        (w.billing.monthlyBaseCents || 0) +
        (w.managedAi?.enabled ? w.managedAi.extraMonthlyFeeCents || 0 : 0),
      0,
    ),
);

// --- Workspace Filtering & Status Helpers ---
function matchesSmartQueue(
  ws: WorkspaceDocument,
  queue: typeof queueFilter.value,
  inactiveCutoffMs: number,
): boolean {
  if (queue === "all") return true;
  if (queue === "trials_ending") {
    const rem = trialLeftFor(ws);
    return rem !== null && rem <= 7;
  }
  if (queue === "overdue") {
    return ws.lifecycleStatus === "past_due" || ws.lifecycleStatus === "read_only";
  }
  if (queue === "blocked") {
    return isWorkspaceHardBlocked(ws.lifecycleStatus) || ws.lifecycleStatus === "paused";
  }
  if (queue === "inactive") {
    return (ws.stats?.lastActivityAt ?? 0) <= inactiveCutoffMs;
  }
  if (queue === "near_quota") {
    const userPct = (ws.stats?.memberCount ?? 1) / Math.max(1, ws.quotas?.maxUsers ?? 5);
    const prodPct = (ws.stats?.productCount ?? 0) / Math.max(1, ws.quotas?.maxProducts ?? 1000);
    return userPct >= 0.8 || prodPct >= 0.8;
  }
  return true;
}

const filteredWorkspaces = computed(() => {
  const q = search.value.trim().toLowerCase();
  const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
  return workspace.allWorkspaces.filter((w) => {
    if (modeFilter.value !== "all" && w.mode !== modeFilter.value) return false;
    if (statusFilter.value !== "all" && w.lifecycleStatus !== statusFilter.value) {
      return false;
    }
    if (!matchesSmartQueue(w, queueFilter.value, fourteenDaysAgo)) {
      return false;
    }
    if (!q) return true;
    return (
      w.name.toLowerCase().includes(q) ||
      w.ownerEmail.toLowerCase().includes(q) ||
      w.id.toLowerCase().includes(q)
    );
  });
});

function isHardBlockedStatus(status: WorkspaceLifecycleStatus): boolean {
  return isWorkspaceHardBlocked(status);
}

function statusSeverity(
  status: WorkspaceLifecycleStatus,
): "success" | "info" | "warn" | "danger" | "secondary" {
  if (status === "active" || status === "complimentary") return "success";
  if (status === "trial") return "info";
  if (status === "past_due" || status === "pending_payment" || status === "paused") return "warn";
  if (status === "read_only" || status === "suspended") return "danger";
  return "secondary";
}

// --- Owner Actions (Lock, Payment, Impersonation, Config Save) ---
async function toggleWorkspacePaymentLock(ws: WorkspaceDocument) {
  togglingWorkspaceId.value = ws.id;
  try {
    const nextStatus: WorkspaceLifecycleStatus = isWorkspaceHardBlocked(ws.lifecycleStatus)
      ? "active"
      : "pending_payment";
    // Persists via `src/stores/workspace.ts` -> Cloud Function `adminUpdateWorkspace`.
    await workspace.adminUpdateWorkspace(ws.id, {
      ownerUid: ws.ownerUid,
      lifecycleStatus: nextStatus,
      ...(nextStatus === "active" ? { billing: { overdueDays: 0 } } : {}),
    });
    store.message = t("admin.storeUpdatedToast");
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    togglingWorkspaceId.value = null;
  }
}

function openQuickPayment(ws: WorkspaceDocument | null) {
  quickPayWorkspace.value = ws;
  quickPayOpen.value = true;
}

async function openStoreAsUser(ws: WorkspaceDocument) {
  if (openingWorkspaceId.value) return;
  openingWorkspaceId.value = ws.id;
  try {
    // Starts read-only impersonation in `src/stores/workspace.ts` and hydrates the ledger store.
    const loaded = await workspace.enterImpersonation(ws.id, false);
    if (loaded) {
      store.hydrateFromCloudWorkspace(loaded);
      await router.push("/");
    }
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    openingWorkspaceId.value = null;
  }
}

async function handleTicketStatusChange(
  ticketId: string,
  status: "open" | "in_progress" | "resolved",
) {
  try {
    await workspace.setTicketStatus(ticketId, status);
  } catch (reason) {
    store.error = friendlyError(reason);
  }
}

function parseNonNegativeInt(text: string, fallback: number): number {
  const parsed = Number.parseInt(text, 10);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : fallback;
}

async function saveGlobalConfig() {
  savingConfig.value = true;
  try {
    const nextPlans: BillingPlan[] = planDrafts.value.map((draft) => {
      const monthlyCents = parseOptionalMoney(draft.monthlyPriceText);
      const annualCents = parseOptionalMoney(draft.annualPriceText) || monthlyCents * 10;
      return {
        id: draft.id,
        name: draft.name.trim() || draft.id,
        tagline: draft.tagline,
        ...(draft.businessSize ? { businessSize: draft.businessSize } : {}),
        monthlyPriceCents: monthlyCents,
        annualPriceCents: annualCents,
        gstIncluded: draft.gstIncluded,
        maxUsers: Math.max(1, parseNonNegativeInt(draft.maxUsersText, 5)),
        maxProducts: Math.max(10, parseNonNegativeInt(draft.maxProductsText, 500)),
        ...(draft.includedAiRequests !== undefined
          ? { includedAiRequests: draft.includedAiRequests }
          : {}),
        trialDays: parseNonNegativeInt(draft.trialDaysText, 30),
        ...(draft.stripeMonthlyPriceId.trim()
          ? { stripeMonthlyPriceId: draft.stripeMonthlyPriceId.trim() }
          : {}),
        ...(draft.stripeAnnualPriceId.trim()
          ? { stripeAnnualPriceId: draft.stripeAnnualPriceId.trim() }
          : {}),
        enabled: draft.enabled,
        recommended: draft.recommended,
        features: draft.features,
      };
    });

    await workspace.updateGlobalPlatformConfig({
      ...workspace.platformConfig,
      businessModePolicy: configDraft.businessModePolicy,
      defaultTrialDays: Math.max(0, Number.parseInt(configDraft.defaultTrialDaysText, 10) || 0),
      defaultGraceDays: Math.max(0, Number.parseInt(configDraft.defaultGraceDaysText, 10) || 0),
      pricingPlans: nextPlans,
      supportWhatsappNumber: configDraft.supportWhatsappNumber.replace(/[^\d]/g, ""),
      supportEmail: configDraft.supportEmail.trim(),
      bankAccountName: configDraft.bankAccountName.trim(),
      bankAccountNumber: configDraft.bankAccountNumber.trim(),
      globalAnnouncement: announcementText.value.trim()
        ? { severity: "info", message: announcementText.value.trim() }
        : null,
    });
    store.message = t("admin.configSavedToast");
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    savingConfig.value = false;
  }
}

// --- Lifecycle Bootstrap ---
onMounted(async () => {
  if (workspace.isPlatformOwner) {
    await workspace.loadBackofficeData();
    configDraft.businessModePolicy = workspace.platformConfig.businessModePolicy ?? "open";
    configDraft.defaultTrialDaysText = String(workspace.platformConfig.defaultTrialDays ?? 30);
    configDraft.defaultGraceDaysText = String(workspace.platformConfig.defaultGraceDays ?? 7);
    configDraft.supportWhatsappNumber = workspace.platformConfig.supportWhatsappNumber;
    configDraft.supportEmail = workspace.platformConfig.supportEmail;
    configDraft.bankAccountName = workspace.platformConfig.bankAccountName;
    configDraft.bankAccountNumber = workspace.platformConfig.bankAccountNumber;
    planDrafts.value = toPlanDrafts(workspace.platformConfig.pricingPlans);
    announcementText.value = workspace.platformConfig.globalAnnouncement?.message ?? "";
  }
});
</script>
