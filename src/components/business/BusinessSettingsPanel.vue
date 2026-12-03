<template>
  <div class="space-y-5">
    <!-- Business Profile & NZ GST Card -->
    <Card>
      <template #content>
        <div class="space-y-4">
          <div class="flex items-start gap-3">
            <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
              <Building2 :size="18" />
            </div>
            <div class="min-w-0">
              <h2 class="text-lg font-bold text-text m-0">
                {{ t("business.setup.profileTitle") }}
              </h2>
              <p class="text-xs text-muted m-0">
                {{ t("business.setup.profileSubtitle") }}
              </p>
            </div>
          </div>

          <form class="space-y-4" @submit.prevent="saveProfile">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="flex flex-col gap-1.5">
                <label for="set-biz-name" class="text-xs font-semibold uppercase tracking-wider text-muted">
                  {{ t("business.setup.businessName") }}
                </label>
                <InputText id="set-biz-name" v-model="bizName" maxlength="100" fluid />
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="set-biz-region" class="text-xs font-semibold uppercase tracking-wider text-muted">
                  {{ t("region.label") }}
                </label>
                <Select
                  id="set-biz-region"
                  v-model="regionCode"
                  :options="regionOptions"
                  optionLabel="label"
                  optionValue="value"
                  optionDisabled="disabled"
                  fluid
                />
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="flex flex-col gap-1.5">
                <label for="set-biz-type" class="text-xs font-semibold uppercase tracking-wider text-muted">
                  {{ t("business.setup.businessType") }}
                </label>
                <Select
                  id="set-biz-type"
                  v-model="businessType"
                  :options="businessTypeOptions"
                  optionLabel="label"
                  optionValue="value"
                  fluid
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="set-gst-cycle" class="text-xs font-semibold uppercase tracking-wider text-muted">
                  {{ t("business.setup.gstFilingCycle") }}
                </label>
                <Select
                  id="set-gst-cycle"
                  v-model="gstFilingMonths"
                  :options="gstCycleOptions"
                  optionLabel="label"
                  optionValue="value"
                  :disabled="!gstRegistered"
                  fluid
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]">
                <div>
                  <span class="block text-xs font-semibold text-text">
                    {{ t("business.setup.gstRegistered") }}
                  </span>
                  <span class="block text-[11px] text-muted">15% NZ GST</span>
                </div>
                <ToggleSwitch v-model="gstRegistered" />
              </div>

              <div class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]">
                <div>
                  <span class="block text-xs font-semibold text-text">
                    {{ t("business.setup.gstInclusive") }}
                  </span>
                  <span class="block text-[11px] text-muted">
                    {{ t("business.setup.gstInclusiveHint") }}
                  </span>
                </div>
                <ToggleSwitch v-model="gstInclusive" :disabled="!gstRegistered" />
              </div>
            </div>

            <div class="flex justify-end">
              <Button type="submit" severity="primary" class="min-h-11" :disabled="savingProfile">
                {{ t("common.save") }}
              </Button>
            </div>
          </form>
        </div>
      </template>
    </Card>

    <!-- Business Cash & Bank Accounts -->
    <Card>
      <template #content>
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <Landmark :size="18" class="text-accent" />
              <div>
                <h2 class="text-lg font-bold text-text m-0">
                  {{ t("business.accounts.sectionTitle") }}
                </h2>
                <p class="text-xs text-muted m-0">
                  {{ t("business.accounts.sectionSubtitle") }}
                </p>
              </div>
            </div>

            <Button
              type="button"
              severity="secondary"
              variant="outlined"
              size="small"
              class="inline-flex items-center gap-1.5 min-h-11"
              @click="openAddAccount"
            >
              <Plus :size="15" />
              <span>{{ t("business.accounts.addAccount") }}</span>
            </Button>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <article
              v-for="row in store.businessAccountBalances"
              :key="row.account.id"
              class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 space-y-2.5"
            >
              <div class="flex items-center justify-between gap-2">
                <strong class="text-sm font-bold text-text truncate">{{ row.account.name }}</strong>
                <Tag :value="row.account.kind" severity="secondary" class="text-[10px]! uppercase" />
              </div>
              <strong class="block text-xl font-bold font-heading tabular-nums text-accent">
                {{ money(row.currentBalanceCents, "NZD") }}
              </strong>
              <p class="text-xs text-muted m-0 tabular-nums">
                {{ t("business.accounts.openingBalance") }}: {{ money(row.account.initialBalance, "NZD") }}
              </p>
              <div class="flex items-center justify-end gap-1 pt-2 border-t border-white/8">
                <Button
                  type="button"
                  variant="text"
                  severity="secondary"
                  size="small"
                  rounded
                  :aria-label="t('common.edit')"
                  :title="t('common.edit')"
                  @click="openEditAccount(row.account)"
                >
                  <Pencil :size="14" />
                </Button>
                <Button
                  v-if="store.activeAccountsList.length > 1 && canDeleteAccounts"
                  type="button"
                  variant="text"
                  severity="danger"
                  size="small"
                  rounded
                  :aria-label="t('common.delete')"
                  :title="t('common.delete')"
                  @click="confirmRemoveAccount(row.account)"
                >
                  <Trash2 :size="14" />
                </Button>
              </div>
            </article>
          </div>
        </div>
      </template>
    </Card>

    <!-- Add / Edit Account Drawer -->
    <Drawer
      v-model:visible="accountDrawerOpen"
      position="right"
      class="w-full! sm:w-[420px]! max-w-full!"
    >
      <template #header>
        <h3 class="text-base font-bold text-text m-0">
          {{ editingAccount ? t("common.edit") : t("business.accounts.addAccount") }}
        </h3>
      </template>

      <form class="space-y-4 pt-2 pb-6" @submit.prevent="submitAccount">
        <Message v-if="accountError" severity="error" :closable="false">
          {{ accountError }}
        </Message>

        <div v-if="!editingAccount" class="space-y-1.5">
          <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.accounts.quickPresets") }}
          </span>
          <div class="flex flex-wrap gap-1.5">
            <Button
              v-for="preset in BUSINESS_ACCOUNT_PRESETS"
              :key="preset.id"
              type="button"
              severity="secondary"
              variant="outlined"
              size="small"
              class="text-xs! py-1! px-2.5!"
              @click="applyAccountPreset(preset)"
            >
              + {{ t(preset.nameKey) }}
            </Button>
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="acc-name" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.accounts.accountName") }}
          </label>
          <InputText id="acc-name" v-model="accName" required fluid />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="acc-kind" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.accounts.accountKind") }}
          </label>
          <Select
            id="acc-kind"
            v-model="accKind"
            :options="accountKindOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="acc-initial" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.accounts.openingBalance") }} (NZD)
          </label>
          <InputText id="acc-initial" v-model="accInitialText" inputmode="decimal" placeholder="0.00" fluid />
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            class="min-h-11"
            :disabled="savingAccount"
            @click="accountDrawerOpen = false"
          >
            {{ t("common.cancel") }}
          </Button>
          <Button type="submit" severity="primary" class="min-h-11" :disabled="savingAccount">
            {{ t("common.save") }}
          </Button>
        </div>
      </form>
    </Drawer>
  </div>
</template>

<script setup lang="ts">
/**
 * Business profile settings (name, NZ region, business type, 15% GST filing
 * options) and cash/bank/digital account CRUD drawer.
 *
 * Connected to:
 * - Rendered inside `AccountsSettings.vue` and `Settings.vue` in Business mode.
 * - Updates profile and workspace accounts via `useExpenses` (`src/stores/expenses.ts`).
 * - Reads presets from `src/lib/business-presets.ts`, `src/lib/modes.ts`, and `src/lib/regions.ts`.
 */
import { computed, ref, shallowRef, watch } from "vue";
import { Building2, Landmark, Pencil, Plus, Trash2 } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Drawer from "primevue/drawer";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import { useConfirm } from "primevue/useconfirm";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import { BUSINESS_TYPE_PRESETS } from "@/lib/modes";
import {
  BUSINESS_ACCOUNT_PRESETS,
  type BusinessAccountPreset,
} from "@/lib/business-presets";
import { getAllRegionTemplates, type RegionCode } from "@/lib/regions";
import { money, parseOptionalMoney } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import type { AccountKind, BusinessType, WorkspaceAccount } from "@/lib/types";

const store = useExpenses();
const workspace = useWorkspace();
const confirm = useConfirm();
const { t } = useI18n();

const canDeleteAccounts = computed(
  () =>
    !workspace.isWriteBlocked &&
    (!workspace.activeWorkspace || workspace.can("delete_records")),
);

// --- Business Profile & NZ GST Form ---
const bizName = shallowRef(store.profile.name);
const regionCode = shallowRef<RegionCode>(store.profile.regionCode ?? "NZ");
const businessType = shallowRef<BusinessType>(store.profile.businessType ?? "cafe");
const gstRegistered = shallowRef<boolean>(Boolean(store.profile.gstRegistered));
const gstInclusive = shallowRef<boolean>(store.profile.gstInclusive ?? true);
const gstFilingMonths = shallowRef<2 | 6>(store.profile.gstFilingMonths ?? 2);
const savingProfile = shallowRef(false);
const savingAccount = shallowRef(false);

// Keep form fields synchronized when cloud hydration or workspace switching replaces `store.profile`.
watch(
  () => store.profile,
  (profile) => {
    bizName.value = profile.name;
    regionCode.value = profile.regionCode ?? "NZ";
    businessType.value = profile.businessType ?? "cafe";
    gstRegistered.value = Boolean(profile.gstRegistered);
    gstInclusive.value = profile.gstInclusive ?? true;
    gstFilingMonths.value = profile.gstFilingMonths ?? 2;
  },
  { deep: true },
);

const regionOptions = computed(() =>
  getAllRegionTemplates().map((preset) => ({
    value: preset.code,
    label: preset.enabled
      ? `${preset.name} (${preset.currency})`
      : `${preset.name} (${preset.currency}) · ${t("region.comingSoon")}`,
    disabled: !preset.enabled,
  })),
);

const businessTypeOptions = computed(() =>
  BUSINESS_TYPE_PRESETS.map((p) => ({ value: p.id, label: t(p.labelKey) })),
);

const gstCycleOptions = computed(() => [
  { value: 2 as const, label: t("business.setup.gstTwoMonthly") },
  { value: 6 as const, label: t("business.setup.gstSixMonthly") },
]);

async function saveProfile() {
  if (savingProfile.value) return;
  savingProfile.value = true;
  try {
    await store.updateProfile({
      name: bizName.value.trim() || "My NZ Business",
      regionCode: regionCode.value,
      businessType: businessType.value,
      gstRegistered: gstRegistered.value,
      gstRatePercent: gstRegistered.value ? 15 : 0,
      gstInclusive: gstInclusive.value,
      gstFilingMonths: gstFilingMonths.value,
    });
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    savingProfile.value = false;
  }
}

function confirmRemoveAccount(account: WorkspaceAccount) {
  if (!canDeleteAccounts.value) return;
  confirm.require({
    header: t("common.delete"),
    message: `${t("common.delete")} ${account.name}?`,
    acceptLabel: t("common.delete"),
    rejectLabel: t("common.cancel"),
    acceptProps: { severity: "danger" },
    rejectProps: { severity: "secondary", variant: "outlined" },
    accept: async () => {
      try {
        await store.removeWorkspaceAccount(account.id);
      } catch (reason) {
        store.error = friendlyError(reason);
      }
    },
  });
}

// Account Drawer
const accountDrawerOpen = shallowRef(false);
const editingAccount = ref<WorkspaceAccount | null>(null);
const accName = shallowRef("");
const accKind = shallowRef<AccountKind>("bank");
const accInitialText = shallowRef("0.00");
const accountError = shallowRef("");

const accountKindOptions = computed(() => [
  { value: "cash" as const, label: t("business.accounts.cashTill") },
  { value: "bank" as const, label: t("business.accounts.businessBank") },
  { value: "digital" as const, label: t("business.accounts.eftposOnline") },
]);

function openAddAccount() {
  editingAccount.value = null;
  accName.value = "";
  accKind.value = "bank";
  accInitialText.value = "0.00";
  accountError.value = "";
  accountDrawerOpen.value = true;
}

function applyAccountPreset(preset: BusinessAccountPreset) {
  accName.value = t(preset.nameKey);
  accKind.value = preset.kind;
}

function openEditAccount(account: WorkspaceAccount) {
  editingAccount.value = account;
  accName.value = account.name;
  accKind.value = account.kind;
  accInitialText.value = (account.initialBalance / 100).toFixed(2);
  accountError.value = "";
  accountDrawerOpen.value = true;
}

async function submitAccount() {
  if (savingAccount.value) return;
  savingAccount.value = true;
  accountError.value = "";
  try {
    const initialBalance = parseOptionalMoney(accInitialText.value);
    const now = Date.now();
    await store.saveWorkspaceAccount({
      id: editingAccount.value?.id ?? crypto.randomUUID(),
      name: accName.value.trim(),
      kind: accKind.value,
      currency: "NZD",
      initialBalance,
      createdAt: editingAccount.value?.createdAt ?? now,
      updatedAt: now,
    });
    accountDrawerOpen.value = false;
  } catch (reason) {
    accountError.value = friendlyError(reason);
  } finally {
    savingAccount.value = false;
  }
}
</script>
