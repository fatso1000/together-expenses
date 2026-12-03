<template>
  <Drawer
    v-model:visible="visible"
    position="right"
    class="w-full! sm:w-[480px]! max-w-full!"
    :dismissable="!busy"
    :closeOnEscape="!busy"
  >
    <template #header>
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
          <Store :size="18" />
        </div>
        <div class="min-w-0">
          <h3 class="text-base font-bold text-text m-0 truncate">
            {{ t("admin.createClientTitle") }}
          </h3>
          <p class="text-xs text-muted m-0 truncate">
            {{ t("admin.createClientSubtitle") }}
          </p>
        </div>
      </div>
    </template>

    <form class="space-y-4 pt-2 pb-6" @submit.prevent="submit">
      <Message v-if="errorMsg" severity="error" :closable="false">
        {{ errorMsg }}
      </Message>

      <div class="flex flex-col gap-1.5">
        <label for="new-cli-name" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("business.setup.businessName") }}
        </label>
        <InputText
          id="new-cli-name"
          v-model="name"
          placeholder="e.g. Harbour Coffee Co."
          required
          fluid
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="new-cli-email" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("admin.ownerEmailLabel") }}
        </label>
        <InputText
          id="new-cli-email"
          v-model="ownerEmail"
          type="email"
          placeholder="owner@shop.co.nz"
          required
          fluid
        />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label for="new-cli-type" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.setup.businessType") }}
          </label>
          <Select
            v-model="businessType"
            inputId="new-cli-type"
            :options="businessTypeOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="new-cli-size" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.sizes.heading") }}
          </label>
          <Select
            v-model="businessSize"
            inputId="new-cli-size"
            :options="businessSizeOptions"
            optionLabel="label"
            optionValue="value"
            fluid
            @change="syncPlanFromSize"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label for="new-cli-plan" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("admin.businessPlanLabel") }}
          </label>
          <Select
            v-model="planId"
            inputId="new-cli-plan"
            :options="planOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="new-cli-status" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("admin.lifecycleStatus") }}
          </label>
          <Select
            v-model="initialStatus"
            inputId="new-cli-status"
            :options="statusOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>
      </div>

      <div v-if="initialStatus === 'trial'" class="flex flex-col gap-1.5">
        <label for="new-cli-trial" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("admin.planTrialDays") }}
        </label>
        <InputText id="new-cli-trial" v-model="trialDaysText" inputmode="numeric" fluid />
      </div>

      <div class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]">
        <span class="text-xs font-medium text-text">{{ t("admin.sendWelcomeInviteToggle") }}</span>
        <ToggleSwitch v-model="sendInviteEmail" />
      </div>

      <div class="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
        <Button type="button" severity="secondary" variant="outlined" @click="visible = false">
          {{ t("common.cancel") }}
        </Button>
        <Button type="submit" severity="primary" class="min-h-11" :disabled="busy">
          {{ t("admin.createClientButton") }}
        </Button>
      </div>
    </form>
  </Drawer>
</template>

<script setup lang="ts">
/**
 * Platform Owner slide-over drawer to provision a new client business store
 * with plan, trial duration, and optional welcome invite email.
 *
 * Connected to:
 * - Rendered inside `AdminBackofficeView.vue` (`/admin` route).
 * - Calls `useWorkspace().adminCreateClientWorkspace` (`src/stores/workspace.ts`)
 *   and reads pricing presets from `src/lib/saas-types.ts`.
 */
import { computed, shallowRef } from "vue";
import { Store } from "lucide-vue-next";
import Button from "primevue/button";
import Drawer from "primevue/drawer";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import ToggleSwitch from "primevue/toggleswitch";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { BUSINESS_TYPE_PRESETS } from "@/lib/modes";
import {
  BUSINESS_SIZE_OPTIONS,
  getPlanForBusinessSize,
} from "@/lib/saas-types";
import { money } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import type { BusinessSize, BusinessType } from "@/lib/types";

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "created"): void;
}>();

const workspace = useWorkspace();
const store = useExpenses();
const { t } = useI18n();

const visible = computed<boolean>({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

const name = shallowRef("");
const ownerEmail = shallowRef("");
const businessType = shallowRef<BusinessType>("cafe");
const businessSize = shallowRef<BusinessSize>("small");
const planId = shallowRef("small-shop");
const initialStatus = shallowRef<"trial" | "active" | "pending_payment" | "complimentary">("trial");
const trialDaysText = shallowRef(String(workspace.platformConfig.defaultTrialDays || 30));
const sendInviteEmail = shallowRef(true);
const busy = shallowRef(false);
const errorMsg = shallowRef("");

const businessTypeOptions = computed(() =>
  BUSINESS_TYPE_PRESETS.map((p) => ({ value: p.id, label: t(p.labelKey) })),
);

const businessSizeOptions = computed(() =>
  BUSINESS_SIZE_OPTIONS.map((opt) => ({
    value: opt.id,
    label: `${t(opt.labelKey)} (${t(opt.teamRangeKey)})`,
  })),
);

const planOptions = computed(() =>
  workspace.platformConfig.pricingPlans.map((p) => ({
    value: p.id,
    label: `${p.name} — ${money(p.monthlyPriceCents, "NZD")}/mo`,
  })),
);

const statusOptions = computed(() => [
  { value: "trial" as const, label: t("billing.status.trial") },
  { value: "active" as const, label: t("billing.status.active") },
  { value: "pending_payment" as const, label: t("billing.status.pending_payment") },
  { value: "complimentary" as const, label: t("billing.status.complimentary") },
]);

function syncPlanFromSize() {
  const matched = getPlanForBusinessSize(
    businessSize.value,
    workspace.platformConfig.pricingPlans,
  );
  if (matched) {
    planId.value = matched.id;
  }
}

async function submit() {
  if (busy.value || !name.value.trim() || !ownerEmail.value.trim()) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    const parsedTrialDays = Number.parseInt(trialDaysText.value, 10);
    const resolvedTrialDays = Number.isFinite(parsedTrialDays)
      ? Math.max(0, parsedTrialDays)
      : 30;
    await workspace.adminCreateClientWorkspace({
      name: name.value.trim(),
      ownerEmail: ownerEmail.value.trim().toLowerCase(),
      businessType: businessType.value,
      businessSize: businessSize.value,
      planId: planId.value,
      initialStatus: initialStatus.value,
      trialDays: resolvedTrialDays,
      sendInviteEmail: sendInviteEmail.value,
    });
    store.message = t("admin.clientCreatedToast");
    name.value = "";
    ownerEmail.value = "";
    emit("created");
    visible.value = false;
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}
</script>
