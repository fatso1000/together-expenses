<template>
  <div
    v-if="!items.length"
    class="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/50 p-6 text-center flex flex-col items-center gap-2"
  >
    <TrendingUp :size="24" class="text-muted" />
    <p class="text-xs text-muted m-0">{{ t("plan.noIncomeYet") }}</p>
  </div>

  <div
    v-else
    class="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden"
  >
    <div v-for="item in items" :key="`${item.kind}-${item.id}`">
      <div class="flex items-center justify-between gap-3 px-3.5 py-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <strong class="text-sm text-text">{{ labelFor(item) }}</strong>
            <span class="text-xs text-muted tabular-nums">{{ item.date }}</span>
          </div>
          <p v-if="item.note" class="text-xs text-muted m-0 truncate">{{ item.note }}</p>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <strong class="text-sm sm:text-base font-bold font-heading tabular-nums text-accent mr-1">
            +{{ store.displayMoney(item.amount) }}
          </strong>
          <Button
            type="button"
            variant="text"
            severity="secondary"
            size="small"
            rounded
            :aria-label="t('common.edit')"
            :title="t('common.edit')"
            @click="store.openIncomeLogItem(item)"
          >
            <Pencil :size="15" />
          </Button>
          <Button
            type="button"
            variant="text"
            severity="danger"
            size="small"
            rounded
            :aria-label="t('common.delete')"
            :title="t('common.delete')"
            @click="pendingRemovalKey = keyFor(item)"
          >
            <Trash2 :size="15" />
          </Button>
        </div>
      </div>

      <div
        v-if="pendingRemovalKey === keyFor(item)"
        class="mx-3.5 mb-3 p-2.5 rounded-xl bg-[var(--pill-bg)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-2"
      >
        <span class="text-xs text-text">
          {{ t("plan.confirmRemoveIncome", { amount: store.displayMoney(item.amount), date: item.date }) }}
        </span>
        <div class="flex items-center gap-2 ml-auto">
          <Button type="button" severity="secondary" size="small" @click="pendingRemovalKey = ''">
            {{ t("common.cancel") }}
          </Button>
          <Button
            type="button"
            severity="danger"
            size="small"
            :disabled="removing"
            @click="confirmRemoval(item)"
          >
            {{ t("common.delete") }}
          </Button>
        </div>
      </div>
    </div>

    <Message v-if="removeError" severity="error" :closable="false" class="m-3">
      {{ removeError }}
    </Message>
  </div>
</template>

<script setup lang="ts">
/**
 * Renders chronological income entries and legacy savings deposits with inline
 * edit triggers and delete confirmation.
 *
 * Connected to:
 * - Rendered inside `PlanView.vue` and the deposits drawer in `AccountsOverview.vue`.
 * - Delegates edits and deletions to `useExpenses` (`src/stores/expenses.ts`).
 */
import { shallowRef } from "vue";
import { Pencil, Trash2, TrendingUp } from "lucide-vue-next";
import Button from "primevue/button";
import Message from "primevue/message";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { useI18n } from "@/lib/i18n";
import type { IncomeLogItem } from "@/lib/finance-personal";

defineProps<{
  items: IncomeLogItem[];
}>();

const store = useExpenses();
const { t } = useI18n();

const pendingRemovalKey = shallowRef("");
const removing = shallowRef(false);
const removeError = shallowRef("");

function keyFor(item: IncomeLogItem): string {
  return `${item.kind}-${item.id}`;
}

function labelFor(item: IncomeLogItem): string {
  if (item.kind === "deposit") return t("plan.sources.deposit");
  return t(`plan.sources.${item.source ?? "other"}`);
}

async function confirmRemoval(item: IncomeLogItem) {
  removing.value = true;
  removeError.value = "";
  try {
    await store.removeIncomeLogItem(item);
    pendingRemovalKey.value = "";
  } catch (reason) {
    removeError.value = friendlyError(reason);
  } finally {
    removing.value = false;
  }
}
</script>
