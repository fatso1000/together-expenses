<template>
  <div class="flex items-center justify-between gap-2 mb-3">
    <Button
      type="button"
      severity="secondary"
      size="small"
      rounded
      class="inline-flex items-center gap-1.5"
      @click="bulk = true"
    >
      <ClipboardList :size="16" />
      <span>{{ t("expenses.addSeveral") }}</span>
    </Button>
    <Button
      type="button"
      severity="secondary"
      variant="outlined"
      size="small"
      rounded
      class="inline-flex items-center gap-1.5"
      @click="exportCsv"
    >
      <Download :size="15" />
      <span>{{ t("expenses.export") }}</span>
    </Button>
  </div>
  <BulkEntry v-if="bulk" @close="bulk = false" />

  <Card>
    <template #content>
      <div class="grid gap-3.5">
        <!-- Segmented Period Selector -->
        <SelectButton
          v-model="period"
          :options="periodOptions"
          optionLabel="label"
          optionValue="value"
          :allowEmpty="false"
          aria-label="Filter spending period"
          fluid
        >
          <template #option="slotProps">
            <span class="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm truncate">
              <Calendar v-if="slotProps.option.value === 'week'" :size="14" class="hidden sm:inline shrink-0" />
              <span class="truncate">{{ slotProps.option.label }}</span>
            </span>
          </template>
        </SelectButton>

        <!-- Active Period Information Banner -->
        <Message v-if="period === 'week'" severity="success" :closable="false">
          <div class="flex flex-wrap items-center justify-between gap-2 w-full text-xs text-text">
            <span>
              <strong>{{ t("expenses.thisWeek") }}:</strong> {{ store.weekStart }} to {{ store.weekEnd }} ({{ store.weekWeekdayRange }})
            </span>
            <span class="font-bold">
              {{ filtered.length }} {{ t("nav.expenses").toLowerCase() }} · {{ store.displayMoney(total(filtered)) }}
            </span>
          </div>
        </Message>

        <!-- Compact Mobile-First Filter Bar -->
        <div class="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <IconField class="col-span-2 sm:flex-[2] min-w-[200px]">
            <InputIcon>
              <Search :size="16" />
            </InputIcon>
            <InputText
              v-model="search"
              type="search"
              :placeholder="t('expenses.searchPlaceholder')"
              :aria-label="t('common.search')"
              fluid
            />
          </IconField>

          <div class="min-w-0 sm:flex-1 sm:min-w-[140px]">
            <Select
              v-model="category"
              :options="categoryOptions"
              optionLabel="label"
              optionValue="value"
              :aria-label="t('expenses.category')"
              fluid
            />
          </div>

          <div class="min-w-0 sm:flex-1 sm:min-w-[140px]">
            <Select
              v-model="account"
              :options="accountOptions"
              optionLabel="label"
              optionValue="value"
              aria-label="Filter by account"
              fluid
            />
          </div>

          <div class="col-span-2 sm:flex-1 sm:min-w-[150px]">
            <Select
              v-model="sortBy"
              :options="sortOptions"
              optionLabel="label"
              optionValue="value"
              :aria-label="t('expenses.sortBy')"
              fluid
            >
              <template #value="slotProps">
                <div class="flex items-center gap-1.5">
                  <ArrowUpDown :size="14" class="text-muted shrink-0" />
                  <span class="truncate">{{ sortOptions.find((o) => o.value === slotProps.value)?.label }}</span>
                </div>
              </template>
            </Select>
          </div>

          <Button
            v-if="hasActiveFilters"
            type="button"
            variant="text"
            severity="secondary"
            size="small"
            class="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5"
            @click="resetFilters"
          >
            <RotateCcw :size="14" />
            <span>{{ t("expenses.resetFilters") }}</span>
          </Button>
        </div>

        <!-- Summary Bar -->
        <div class="flex items-center justify-between text-sm pt-2 pb-3 border-b border-[var(--border)] text-muted">
          <span>{{ filtered.length }} {{ t("nav.expenses").toLowerCase() }}</span>
          <strong class="text-text">{{ store.displayMoney(total(filtered)) }}</strong>
        </div>

        <ExpenseList :expenses="filtered" />
      </div>
    </template>
  </Card>
</template>

<script setup lang="ts">
/**
 * Expenses ledger view: filters, sorts, and exports expenses by period, category,
 * account, and text query, and launches bulk entry.
 *
 * Connected to:
 * - Reads filtered ledgers and active mode/accounts from `src/stores/expenses.ts`.
 * - Renders `src/components/ExpenseList.vue` and `src/components/BulkEntry.vue`.
 */
import { shallowRef, computed, watch } from "vue";
import {
  Search,
  Download,
  ClipboardList,
  Calendar,
  ArrowUpDown,
  RotateCcw,
} from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import InputText from "primevue/inputtext";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import BulkEntry from "@/components/BulkEntry.vue";
import ExpenseList from "@/components/ExpenseList.vue";
import { useExpenses } from "@/stores/expenses";
import { csv, downloadFile, total } from "@/lib/finance";
import { t } from "@/lib/i18n";

// --- Filter & Sort State ---
const store = useExpenses();
const bulk = shallowRef(false);
const search = shallowRef("");
const category = shallowRef("");
const account = shallowRef<string>("");
const period = shallowRef<"week" | "month" | "all">("month");
const sortBy = shallowRef<"date-desc" | "date-asc" | "amount-desc" | "amount-asc">(
  "date-desc",
);

// Reset account & category filters when switching between Personal and Business workspaces
// so stale account IDs (e.g. `"global"`) never hide every transaction.
watch(
  () => store.mode,
  () => {
    account.value = "";
    category.value = "";
  },
);

// --- Derived Options & Filtered Ledger ---
const periodOptions = computed(() => [
  { value: "week" as const, label: t("expenses.thisWeek") },
  { value: "month" as const, label: t("expenses.thisMonth") },
  { value: "all" as const, label: t("expenses.allExpenses") },
]);

const categoryOptions = computed(() => [
  { value: "", label: t("expenses.allCategories") },
  ...store.allCategories.map((item) => ({ value: item, label: item })),
]);

const accountOptions = computed(() => {
  if (store.isBusinessMode) {
    return [
      { value: "", label: t("expenses.allAccounts") },
      ...store.activeAccountsList.map((acc) => ({
        value: acc.id,
        label: acc.name,
      })),
    ];
  }
  return [
    { value: "" as const, label: t("expenses.allAccounts") },
    { value: "global" as const, label: "💳 Global Account" },
    { value: "nz" as const, label: "🏦 NZ Account (Savings)" },
  ];
});

const sortOptions = computed(() => [
  { value: "date-desc" as const, label: t("expenses.sortNewest") },
  { value: "date-asc" as const, label: t("expenses.sortOldest") },
  { value: "amount-desc" as const, label: t("expenses.sortHighest") },
  { value: "amount-asc" as const, label: t("expenses.sortLowest") },
]);

const periodExpenses = computed(() => {
  if (period.value === "week") {
    return store.weekExpenses;
  }
  if (period.value === "all") {
    return store.currencyExpenses;
  }
  return store.monthExpenses;
});

function matchesSelectedAccount(
  itemAccountId: string | undefined,
  selectedAccount: string,
): boolean {
  if (!selectedAccount) return true;
  // In Business mode, match the exact business account ID (`cash-till`, `biz-bank`, `eftpos`, etc.).
  if (store.isBusinessMode) {
    return itemAccountId === selectedAccount;
  }
  // In Personal mode, legacy expenses without an accountId belong to `"global"`.
  if (selectedAccount === "nz") {
    return itemAccountId === "nz";
  }
  return itemAccountId !== "nz";
}

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase();
  const selectedCat = category.value;
  const selectedAccount = account.value;

  const result = periodExpenses.value.filter((item) => {
    const matchesCategory = !selectedCat || item.category === selectedCat;
    if (!matchesCategory) return false;

    if (!matchesSelectedAccount(item.accountId, selectedAccount)) {
      return false;
    }

    if (!query) return true;
    const itemTitles = (item.items ?? []).map((line) => line.title).join(" ");
    const searchable = `${item.merchant} ${item.note} ${itemTitles}`.toLowerCase();
    return searchable.includes(query);
  });

  return [...result].sort((a, b) => {
    if (sortBy.value === "date-asc") {
      return a.date.localeCompare(b.date) || a.createdAt - b.createdAt;
    }
    if (sortBy.value === "amount-desc") {
      return b.amount - a.amount;
    }
    if (sortBy.value === "amount-asc") {
      return a.amount - b.amount;
    }
    return b.date.localeCompare(a.date) || b.createdAt - a.createdAt;
  });
});

const hasActiveFilters = computed(
  () =>
    search.value ||
    category.value ||
    account.value ||
    period.value !== "month" ||
    sortBy.value !== "date-desc",
);

// --- Actions & CSV Export ---
function resetFilters() {
  search.value = "";
  category.value = "";
  account.value = "";
  period.value = "month";
  sortBy.value = "date-desc";
}

function exportFilename(): string {
  if (period.value === "week") {
    return `expenses-week-${store.weekStart}.csv`;
  }
  if (period.value === "all") {
    return "expenses-all.csv";
  }
  return `expenses-${store.month}.csv`;
}

function exportCsv() {
  downloadFile(
    exportFilename(),
    csv(filtered.value),
    "text/csv;charset=utf-8",
  );
}
</script>
