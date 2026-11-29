<template>
  <div class="space-y-5">
    <Message v-if="!workspace.isPlatformOwner" severity="error" :closable="false">
      {{ t("admin.unauthorized") }}
    </Message>

    <template v-else>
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
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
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
            </div>
          </template>
        </Card>
        <Card class="card-compact col-span-2 lg:col-span-1">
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
                    <strong class="text-text">{{ data.name }}</strong>
                    <span class="text-[11px] text-muted">{{ data.ownerEmail }}</span>
                  </div>
                </template>
              </Column>
              <Column :header="t('admin.colMode')">
                <template #body="{ data }">
                  <Tag
                    :value="data.mode"
                    :severity="data.mode === 'business' ? 'info' : 'secondary'"
                    class="text-[10px]! uppercase"
                  />
                </template>
              </Column>
              <Column :header="t('billing.colStatus')">
                <template #body="{ data }">
                  <Tag
                    :value="data.lifecycleStatus"
                    :severity="statusSeverity(data.lifecycleStatus)"
                    class="text-[10px]! uppercase"
                  />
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
                      @click="controllingWorkspace = data"
                    >
                      <SlidersHorizontal :size="13" />
                      <span>{{ t("admin.control") }}</span>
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
                  @update:modelValue="(st) => workspace.setTicketStatus(data.id, st)"
                />
              </template>
            </Column>
          </DataTable>
        </template>
      </Card>

      <!-- TAB 4: Global Platform Config -->
      <Card v-else>
        <template #content>
          <form class="space-y-4" @submit.prevent="saveGlobalConfig">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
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
        @close="controllingWorkspace = null"
      />

      <QuickClientPaymentDrawer
        v-model="quickPayOpen"
        :preselected-workspace="quickPayWorkspace"
        @recorded="workspace.loadBackofficeData()"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef } from "vue";
import { useRouter } from "vue-router";
import { BadgeDollarSign, Eye, RefreshCw, SlidersHorizontal } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import StoreControlDrawer from "@/components/admin/StoreControlDrawer.vue";
import QuickClientPaymentDrawer from "@/components/admin/QuickClientPaymentDrawer.vue";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { money } from "@/lib/finance";
import type {
  WorkspaceDocument,
  WorkspaceLifecycleStatus,
} from "@/lib/saas-types";
import { useI18n } from "@/lib/i18n";

const workspace = useWorkspace();
const store = useExpenses();
const router = useRouter();
const { t } = useI18n();

const activeTab = shallowRef<"projects" | "emails" | "tickets" | "config">("projects");
const search = shallowRef("");
const modeFilter = shallowRef<"all" | "business" | "personal">("all");
const statusFilter = shallowRef<"all" | WorkspaceLifecycleStatus>("all");

const controllingWorkspace = ref<WorkspaceDocument | null>(null);
const quickPayOpen = shallowRef(false);
const quickPayWorkspace = ref<WorkspaceDocument | null>(null);
const savingConfig = shallowRef(false);

const configDraft = reactive({
  supportWhatsappNumber: workspace.platformConfig.supportWhatsappNumber,
  supportEmail: workspace.platformConfig.supportEmail,
  bankAccountName: workspace.platformConfig.bankAccountName,
  bankAccountNumber: workspace.platformConfig.bankAccountNumber,
});
const announcementText = shallowRef(
  workspace.platformConfig.globalAnnouncement?.message ?? "",
);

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
  { value: "trial" as const, label: t("billing.status.trial") },
  { value: "active" as const, label: t("billing.status.active") },
  { value: "past_due" as const, label: t("billing.status.past_due") },
  { value: "read_only" as const, label: t("billing.status.read_only") },
  { value: "suspended" as const, label: t("billing.status.suspended") },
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
    .filter((w) => w.mode === "business" && w.lifecycleStatus !== "archived")
    .reduce(
      (sum, w) =>
        sum +
        (w.billing.monthlyBaseCents || 0) +
        (w.managedAi?.enabled ? w.managedAi.extraMonthlyFeeCents || 0 : 0),
      0,
    ),
);

const filteredWorkspaces = computed(() => {
  const q = search.value.trim().toLowerCase();
  return workspace.allWorkspaces.filter((w) => {
    if (modeFilter.value !== "all" && w.mode !== modeFilter.value) return false;
    if (statusFilter.value !== "all" && w.lifecycleStatus !== statusFilter.value) {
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

function statusSeverity(
  status: WorkspaceLifecycleStatus,
): "success" | "info" | "warn" | "danger" | "secondary" {
  if (status === "active") return "success";
  if (status === "trial") return "info";
  if (status === "past_due") return "warn";
  if (status === "read_only" || status === "suspended") return "danger";
  return "secondary";
}

function openQuickPayment(ws: WorkspaceDocument | null) {
  quickPayWorkspace.value = ws;
  quickPayOpen.value = true;
}

async function openStoreAsUser(ws: WorkspaceDocument) {
  try {
    const loaded = await workspace.enterImpersonation(ws.id, false);
    if (loaded) {
      store.hydrateFromCloudWorkspace(loaded);
      await router.push("/");
    }
  } catch (reason) {
    store.error = friendlyError(reason);
  }
}

async function saveGlobalConfig() {
  savingConfig.value = true;
  try {
    await workspace.updateGlobalPlatformConfig({
      ...workspace.platformConfig,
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

onMounted(async () => {
  if (workspace.isPlatformOwner) {
    await workspace.loadBackofficeData();
    configDraft.supportWhatsappNumber = workspace.platformConfig.supportWhatsappNumber;
    configDraft.supportEmail = workspace.platformConfig.supportEmail;
    configDraft.bankAccountName = workspace.platformConfig.bankAccountName;
    configDraft.bankAccountNumber = workspace.platformConfig.bankAccountNumber;
    announcementText.value = workspace.platformConfig.globalAnnouncement?.message ?? "";
  }
});
</script>
