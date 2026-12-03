<template>
  <Drawer
    v-model:visible="visible"
    position="right"
    class="w-full! sm:w-[460px]! max-w-full!"
    :dismissable="!busy"
    :closeOnEscape="!busy"
  >
    <template #header>
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
          <BadgeDollarSign :size="18" />
        </div>
        <div class="min-w-0">
          <h3 class="text-base font-bold text-text m-0 truncate">
            {{ t("admin.quickPaymentTitle") }}
          </h3>
          <p class="text-xs text-muted m-0 truncate">
            {{ t("admin.quickPaymentSubtitle") }}
          </p>
        </div>
      </div>
    </template>

    <form class="space-y-4 pt-2 pb-6" @submit.prevent="submit">
      <Message v-if="errorMsg" severity="error" :closable="false">
        {{ errorMsg }}
      </Message>

      <div class="flex flex-col gap-1.5">
        <label for="adm-pay-store" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("admin.selectStore") }}
        </label>
        <Select
          v-model="selectedWorkspaceId"
          inputId="adm-pay-store"
          :options="storeOptions"
          optionLabel="label"
          optionValue="value"
          fluid
          @change="loadStoreInvoices"
        />
      </div>

      <div v-if="openInvoices.length" class="flex flex-col gap-1.5">
        <label for="adm-pay-inv" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("admin.selectInvoice") }}
        </label>
        <Select
          v-model="selectedInvoiceId"
          inputId="adm-pay-inv"
          :options="invoiceOptions"
          optionLabel="label"
          optionValue="value"
          fluid
          @change="syncInvoiceAmount"
        />
      </div>

      <Message v-else-if="selectedWorkspaceId && !loadingInvoices" severity="info" :closable="false">
        {{ t("admin.noOpenInvoicesNotice") }}
      </Message>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label for="adm-pay-amt" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("expenses.amount") }} (NZD)
          </label>
          <InputText
            id="adm-pay-amt"
            v-model="amountText"
            inputmode="decimal"
            required
            class="font-bold! font-heading! tabular-nums!"
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="adm-pay-method" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("admin.paymentMethod") }}
          </label>
          <Select
            v-model="paymentMethod"
            inputId="adm-pay-method"
            :options="methodOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="adm-pay-ref" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("admin.paymentRef") }}
        </label>
        <InputText
          id="adm-pay-ref"
          v-model="paymentReference"
          placeholder="e.g. ANZ-202611-8421"
          fluid
        />
      </div>

      <div class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]">
        <span class="text-xs font-medium text-text">{{ t("admin.emailReceiptToggle") }}</span>
        <ToggleSwitch v-model="sendReceipt" />
      </div>

      <div class="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
        <Button type="button" severity="secondary" variant="outlined" @click="visible = false">
          {{ t("common.cancel") }}
        </Button>
        <Button type="submit" severity="primary" class="min-h-11" :disabled="busy || !selectedWorkspaceId">
          {{ t("admin.confirmClientPayment") }}
        </Button>
      </div>
    </form>
  </Drawer>
</template>

<script setup lang="ts">
/**
 * Platform Owner drawer for recording manual client payments (bank transfer,
 * cash, card, or waived) against open invoices or generating a fresh invoice.
 *
 * Connected to:
 * - Rendered inside `AdminBackofficeView.vue` (`/admin` route).
 * - Fetches invoices via `fetchWorkspaceInvoices` (`src/lib/workspace-cloud.ts`)
 *   and commits via `useWorkspace().adminRecordClientPayment` (`src/stores/workspace.ts`).
 */
import { computed, ref, shallowRef, watch } from "vue";
import { BadgeDollarSign } from "lucide-vue-next";
import Button from "primevue/button";
import Drawer from "primevue/drawer";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import ToggleSwitch from "primevue/toggleswitch";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { fetchWorkspaceInvoices } from "@/lib/workspace-cloud";
import { money, parseMoney, today } from "@/lib/finance";
import type { StoreInvoice, WorkspaceDocument } from "@/lib/saas-types";
import { useI18n } from "@/lib/i18n";

const props = defineProps<{
  modelValue: boolean;
  preselectedWorkspace?: WorkspaceDocument | null;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "recorded"): void;
}>();

const workspace = useWorkspace();
const store = useExpenses();
const { t } = useI18n();

const visible = computed<boolean>({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

const selectedWorkspaceId = shallowRef("");
const openInvoices = ref<StoreInvoice[]>([]);
const selectedInvoiceId = shallowRef("");
const amountText = shallowRef("33.00");
const paymentMethod = shallowRef<NonNullable<StoreInvoice["paymentMethod"]>>("bank_transfer");
const paymentReference = shallowRef("");
const sendReceipt = shallowRef(true);
const loadingInvoices = shallowRef(false);
const busy = shallowRef(false);
const errorMsg = shallowRef("");

const storeOptions = computed(() =>
  workspace.allWorkspaces.map((ws) => ({
    value: ws.id,
    label: `${ws.name} (${ws.lifecycleStatus})`,
  })),
);

const invoiceOptions = computed(() =>
  openInvoices.value.map((inv) => ({
    value: inv.id,
    label: `${inv.invoiceNumber} · ${inv.period} · ${money(inv.totalCents, "NZD")} (${inv.status})`,
  })),
);

const methodOptions = computed(() => [
  { value: "bank_transfer" as const, label: t("admin.methods.bank_transfer") },
  { value: "cash" as const, label: t("admin.methods.cash") },
  { value: "card" as const, label: t("admin.methods.card") },
  { value: "waived" as const, label: t("admin.methods.waived") },
]);

const selectedWs = computed(() =>
  workspace.allWorkspaces.find((w) => w.id === selectedWorkspaceId.value),
);

function syncInvoiceAmount() {
  const match = openInvoices.value.find((i) => i.id === selectedInvoiceId.value);
  if (match) {
    amountText.value = (match.totalCents / 100).toFixed(2);
  }
}

let invoiceLoadSeq = 0;

async function loadStoreInvoices() {
  const wsId = selectedWorkspaceId.value;
  if (!wsId) return;
  const seq = ++invoiceLoadSeq;
  loadingInvoices.value = true;
  errorMsg.value = "";
  openInvoices.value = [];
  selectedInvoiceId.value = "";
  try {
    const all = await fetchWorkspaceInvoices(wsId);
    if (seq !== invoiceLoadSeq || selectedWorkspaceId.value !== wsId) return;
    openInvoices.value = all.filter((i) => i.status === "open" || i.status === "overdue");
    if (openInvoices.value.length > 0) {
      selectedInvoiceId.value = openInvoices.value[0].id;
      syncInvoiceAmount();
    } else if (selectedWs.value) {
      const total =
        selectedWs.value.billing.monthlyBaseCents +
        (selectedWs.value.managedAi.enabled
          ? selectedWs.value.managedAi.extraMonthlyFeeCents
          : 0);
      amountText.value = (Math.max(0, total) / 100).toFixed(2);
    }
  } catch (reason) {
    if (seq === invoiceLoadSeq) {
      errorMsg.value = friendlyError(reason);
    }
  } finally {
    if (seq === invoiceLoadSeq) {
      loadingInvoices.value = false;
    }
  }
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      errorMsg.value = "";
      paymentReference.value = "";
      selectedWorkspaceId.value =
        props.preselectedWorkspace?.id ?? workspace.allWorkspaces[0]?.id ?? "";
      if (selectedWorkspaceId.value) {
        void loadStoreInvoices();
      }
    }
  },
);

async function submit() {
  if (!selectedWs.value) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    const cents = parseMoney(amountText.value);
    let targetInvoice = openInvoices.value.find((i) => i.id === selectedInvoiceId.value);

    // If no open invoice exists yet, generate one for the current period and immediately settle it
    if (!targetInvoice) {
      targetInvoice = await workspace.adminCreateAndSendInvoice({
        workspace: selectedWs.value,
        period: today().slice(0, 7),
        dueDate: today(),
        sendEmail: false,
      });
    }

    await workspace.adminRecordClientPayment({
      workspaceId: selectedWs.value.id,
      workspaceName: selectedWs.value.name,
      billingEmail: selectedWs.value.billing.billingEmail || selectedWs.value.ownerEmail,
      invoiceId: targetInvoice.id,
      invoiceNumber: targetInvoice.invoiceNumber,
      amountCents: cents,
      paymentMethod: paymentMethod.value,
      paymentReference: paymentReference.value.trim() || undefined,
      sendReceipt: sendReceipt.value,
    });

    store.message = t("admin.paymentRecordedToast");
    emit("recorded");
    visible.value = false;
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}
</script>
