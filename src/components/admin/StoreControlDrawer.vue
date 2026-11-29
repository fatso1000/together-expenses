<template>
  <Drawer
    :visible="Boolean(target)"
    position="right"
    class="w-full! sm:w-[540px]! max-w-full!"
    @update:visible="(val) => { if (!val) emit('close'); }"
  >
    <template #header>
      <div v-if="target" class="min-w-0">
        <h3 class="text-base sm:text-lg font-bold text-text m-0 truncate">
          {{ target.name }}
        </h3>
        <p class="text-xs text-muted m-0 truncate">
          {{ target.ownerEmail }} · ID: {{ target.id.slice(0, 8) }}
        </p>
      </div>
    </template>

    <div v-if="target" class="space-y-5 pt-2 pb-6">
      <Message v-if="errorMsg" severity="error" :closable="false">{{ errorMsg }}</Message>
      <Message v-if="successMsg" severity="success" :closable="false">{{ successMsg }}</Message>

      <!-- 1. Lifecycle & Billing Controls -->
      <Card class="card-inner">
        <template #content>
          <div class="space-y-3.5">
            <strong class="block text-sm font-bold text-text">{{ t("admin.lifecycleAndBilling") }}</strong>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="flex flex-col gap-1">
                <label for="ctrl-status" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.lifecycleStatus") }}
                </label>
                <Select
                  v-model="lifecycleStatus"
                  inputId="ctrl-status"
                  :options="lifecycleOptions"
                  optionLabel="label"
                  optionValue="value"
                  fluid
                />
              </div>

              <div class="flex flex-col gap-1">
                <label for="ctrl-fee" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.monthlyBaseFee") }} (NZD)
                </label>
                <InputText id="ctrl-fee" v-model="monthlyFeeText" inputmode="decimal" fluid />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="flex flex-col gap-1">
                <label for="ctrl-overdue" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.overdueDays") }}
                </label>
                <InputText id="ctrl-overdue" v-model="overdueDaysText" inputmode="numeric" fluid />
              </div>
              <div class="flex flex-col gap-1">
                <label for="ctrl-grace" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.graceDays") }}
                </label>
                <InputText id="ctrl-grace" v-model="graceDaysText" inputmode="numeric" fluid />
              </div>
            </div>

            <div class="flex flex-wrap gap-2">
              <Button type="button" severity="primary" size="small" :disabled="busy" @click="saveControls">
                {{ t("common.save") }}
              </Button>
              <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy" @click="generateInvoice">
                {{ t("admin.generateAndEmailInvoice") }}
              </Button>
              <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy" @click="exportJson">
                {{ t("admin.exportStoreJson") }}
              </Button>
            </div>
          </div>
        </template>
      </Card>

      <!-- 2. Owner-Supported Managed AI (PLATFORM OWNER ONLY) -->
      <Card class="card-inner border-[var(--success-border)]!">
        <template #content>
          <div class="space-y-3.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <Sparkles :size="16" class="text-accent" />
                <strong class="text-sm font-bold text-text">{{ t("admin.managedAiTitle") }}</strong>
              </div>
              <ToggleSwitch v-model="aiEnabled" />
            </div>

            <p class="text-xs text-muted m-0 leading-relaxed">
              {{ t("admin.managedAiHint") }}
            </p>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="flex flex-col gap-1">
                <label for="ctrl-ai-provider" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.aiProvider") }}
                </label>
                <Select
                  v-model="aiProvider"
                  inputId="ctrl-ai-provider"
                  :options="aiProviderOptions"
                  optionLabel="label"
                  optionValue="value"
                  fluid
                />
              </div>

              <div class="flex flex-col gap-1">
                <label for="ctrl-ai-model" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("aiSettings.modelName") }}
                </label>
                <InputText id="ctrl-ai-model" v-model="aiModel" fluid />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="flex flex-col gap-1">
                <label for="ctrl-ai-fee" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.aiExtraFee") }} (NZD/mo)
                </label>
                <InputText id="ctrl-ai-fee" v-model="aiExtraFeeText" inputmode="decimal" fluid />
              </div>
              <div class="flex flex-col gap-1">
                <label for="ctrl-ai-limit" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.aiMonthlyReqLimit") }}
                </label>
                <InputText id="ctrl-ai-limit" v-model="aiRequestLimitText" inputmode="numeric" fluid />
              </div>
            </div>

            <Button type="button" severity="primary" size="small" :disabled="busy" @click="saveManagedAi">
              {{ t("admin.saveManagedAi") }}
            </Button>
          </div>
        </template>
      </Card>

      <!-- 3. Assign User to Store -->
      <Card class="card-inner">
        <template #content>
          <form class="space-y-3" @submit.prevent="assignUser">
            <strong class="block text-sm font-bold text-text">{{ t("admin.assignUserTitle") }}</strong>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <InputText
                v-model="assignEmail"
                type="email"
                placeholder="user@store.co.nz"
                required
                fluid
              />
              <Select
                v-model="assignRole"
                :options="roleOptions"
                optionLabel="label"
                optionValue="value"
                fluid
              />
            </div>
            <Button type="submit" severity="secondary" variant="outlined" size="small" :disabled="busy">
              {{ t("admin.assignUserButton") }}
            </Button>
          </form>
        </template>
      </Card>

      <!-- 4. Per-Store Warning Banner + Email Notice -->
      <Card class="card-inner">
        <template #content>
          <div class="space-y-3">
            <strong class="block text-sm font-bold text-text">{{ t("admin.storeAlertsTitle") }}</strong>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Select
                v-model="bannerSeverity"
                :options="bannerSeverityOptions"
                optionLabel="label"
                optionValue="value"
                fluid
              />
              <InputText
                v-model="bannerMessage"
                class="sm:col-span-2"
                :placeholder="t('admin.bannerPlaceholder')"
                fluid
              />
            </div>
            <div class="flex flex-wrap gap-2">
              <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy" @click="saveBanner">
                {{ t("admin.setBanner") }}
              </Button>
              <Button type="button" severity="secondary" variant="text" size="small" :disabled="busy" @click="clearBanner">
                {{ t("admin.clearBanner") }}
              </Button>
            </div>

            <div class="pt-3 border-t border-white/8 space-y-2">
              <InputText v-model="emailSubject" :placeholder="t('support.subjectLabel')" fluid />
              <Textarea v-model="emailBody" rows="3" :placeholder="t('admin.emailBodyPlaceholder')" fluid />
              <div class="flex flex-wrap gap-2">
                <Button type="button" severity="warn" size="small" :disabled="busy || !emailSubject.trim()" @click="sendEmail('overdue_warning')">
                  {{ t("admin.sendOverdueWarning") }}
                </Button>
                <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy || !emailSubject.trim()" @click="sendEmail('store_alert')">
                  {{ t("admin.sendStoreAlert") }}
                </Button>
              </div>
            </div>
          </div>
        </template>
      </Card>
    </div>
  </Drawer>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { Sparkles } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Drawer from "primevue/drawer";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { useWorkspace } from "@/stores/workspace";
import { friendlyError } from "@/stores/expenses";
import { parseOptionalMoney, today } from "@/lib/finance";
import type {
  StoreRole,
  WorkspaceDocument,
  WorkspaceLifecycleStatus,
} from "@/lib/saas-types";
import { useI18n } from "@/lib/i18n";

const props = defineProps<{
  target: WorkspaceDocument | null;
}>();

const emit = defineEmits<{
  (e: "close"): void;
}>();

const workspace = useWorkspace();
const { t } = useI18n();

const lifecycleStatus = shallowRef<WorkspaceLifecycleStatus>("active");
const monthlyFeeText = shallowRef("29.00");
const overdueDaysText = shallowRef("0");
const graceDaysText = shallowRef("7");

const aiEnabled = shallowRef(false);
const aiProvider = shallowRef<"gemini" | "openai" | "claude">("gemini");
const aiModel = shallowRef("gemini-2.5-flash");
const aiExtraFeeText = shallowRef("19.00");
const aiRequestLimitText = shallowRef("500");

const assignEmail = shallowRef("");
const assignRole = shallowRef<StoreRole>("store_admin");

const bannerSeverity = shallowRef<"info" | "warn" | "error">("warn");
const bannerMessage = shallowRef("");

const emailSubject = shallowRef("");
const emailBody = shallowRef("");

const busy = shallowRef(false);
const errorMsg = shallowRef("");
const successMsg = shallowRef("");

const lifecycleOptions = computed(() => [
  { value: "trial" as const, label: t("billing.status.trial") },
  { value: "active" as const, label: t("billing.status.active") },
  { value: "past_due" as const, label: t("billing.status.past_due") },
  { value: "read_only" as const, label: t("billing.status.read_only") },
  { value: "suspended" as const, label: t("billing.status.suspended") },
  { value: "archived" as const, label: t("billing.status.archived") },
]);

const aiProviderOptions = [
  { value: "gemini" as const, label: "Google Gemini" },
  { value: "openai" as const, label: "OpenAI" },
  { value: "claude" as const, label: "Anthropic Claude" },
];

const roleOptions = computed(() => [
  { value: "store_owner" as const, label: t("team.roles.store_owner") },
  { value: "store_admin" as const, label: t("team.roles.store_admin") },
  { value: "manager" as const, label: t("team.roles.manager") },
  { value: "staff" as const, label: t("team.roles.staff") },
  { value: "viewer" as const, label: t("team.roles.viewer") },
]);

const bannerSeverityOptions = [
  { value: "info" as const, label: "Info" },
  { value: "warn" as const, label: "Warning" },
  { value: "error" as const, label: "Critical" },
];

watch(
  () => props.target,
  (ws) => {
    if (!ws) return;
    errorMsg.value = "";
    successMsg.value = "";
    lifecycleStatus.value = ws.lifecycleStatus;
    monthlyFeeText.value = (ws.billing.monthlyBaseCents / 100).toFixed(2);
    overdueDaysText.value = String(ws.billing.overdueDays ?? 0);
    graceDaysText.value = String(ws.billing.graceDays ?? 7);
    aiEnabled.value = Boolean(ws.managedAi?.enabled);
    aiProvider.value = ws.managedAi?.provider ?? "gemini";
    aiModel.value = ws.managedAi?.model ?? "gemini-2.5-flash";
    aiExtraFeeText.value = ((ws.managedAi?.extraMonthlyFeeCents ?? 1900) / 100).toFixed(2);
    aiRequestLimitText.value = String(ws.managedAi?.monthlyRequestLimit ?? 500);
    bannerSeverity.value = ws.supportBanner?.severity ?? "warn";
    bannerMessage.value = ws.supportBanner?.message ?? "";
  },
  { immediate: true },
);

async function saveControls() {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  successMsg.value = "";
  try {
    await workspace.adminUpdateWorkspace(props.target.id, {
      lifecycleStatus: lifecycleStatus.value,
      billing: {
        monthlyBaseCents: parseOptionalMoney(monthlyFeeText.value),
        overdueDays: Math.max(0, Number.parseInt(overdueDaysText.value, 10) || 0),
        graceDays: Math.max(0, Number.parseInt(graceDaysText.value, 10) || 7),
      },
    });
    successMsg.value = t("admin.storeUpdatedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function saveManagedAi() {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  successMsg.value = "";
  try {
    const extraFeeCents = parseOptionalMoney(aiExtraFeeText.value);
    const reqLimit = Math.max(50, Number.parseInt(aiRequestLimitText.value, 10) || 500);
    await workspace.adminUpdateWorkspace(props.target.id, {
      managedAi: {
        enabled: aiEnabled.value,
        provider: aiProvider.value,
        model: aiModel.value.trim() || "gemini-2.5-flash",
        extraMonthlyFeeCents: extraFeeCents,
        monthlyRequestLimit: reqLimit,
        monthlyTokenLimit: reqLimit * 2000,
        updatedAt: Date.now(),
      },
      billing: {
        aiAddonCents: aiEnabled.value ? extraFeeCents : 0,
      },
    });
    successMsg.value = t("admin.managedAiSavedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function generateInvoice() {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    const due = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const inv = await workspace.adminCreateAndSendInvoice({
      workspace: props.target,
      period: today().slice(0, 7),
      dueDate: due,
      sendEmail: true,
    });
    successMsg.value = `Invoice ${inv.invoiceNumber} created & queued for email.`;
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function assignUser() {
  if (!props.target || !assignEmail.value.trim()) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    await workspace.adminAssignUser({
      workspaceId: props.target.id,
      email: assignEmail.value.trim().toLowerCase(),
      role: assignRole.value,
    });
    assignEmail.value = "";
    successMsg.value = t("admin.userAssignedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function saveBanner() {
  if (!props.target || !bannerMessage.value.trim()) return;
  busy.value = true;
  try {
    await workspace.adminUpdateWorkspace(props.target.id, {
      supportBanner: {
        severity: bannerSeverity.value,
        message: bannerMessage.value.trim(),
      },
    });
    successMsg.value = t("admin.bannerSavedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function clearBanner() {
  if (!props.target) return;
  busy.value = true;
  try {
    await workspace.adminUpdateWorkspace(props.target.id, {
      supportBanner: null,
    });
    bannerMessage.value = "";
    successMsg.value = t("admin.bannerClearedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function sendEmail(template: "store_alert" | "overdue_warning") {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    const recipients = [
      props.target.billing.billingEmail,
      props.target.ownerEmail,
      ...(props.target.notificationPrefs?.alertEmails ?? []),
    ].filter(Boolean);
    await workspace.adminSendStoreAlert({
      workspaceId: props.target.id,
      to: [...new Set(recipients)],
      subject: emailSubject.value.trim(),
      message: emailBody.value.trim(),
      template,
    });
    emailSubject.value = "";
    emailBody.value = "";
    successMsg.value = t("admin.emailSentToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function exportJson() {
  if (!props.target) return;
  busy.value = true;
  try {
    const json = await workspace.adminExportWorkspaceJson(props.target.id);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${props.target.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-snapshot.json`;
    a.click();
    URL.revokeObjectURL(url);
    successMsg.value = "Snapshot downloaded.";
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}
</script>
