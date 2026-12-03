<template>
  <div class="grid gap-4 sm:gap-5 min-w-0">
    <!-- Today & Month Sales KPI Strip -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
      <Card class="highlighted col-span-2 lg:col-span-1">
        <template #subtitle>{{ t("business.sales.todaySales") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-2xl sm:text-3xl font-bold font-heading tabular-nums">
              {{ money(store.todaySalesTotal, "NZD") }}
            </strong>
            <small class="text-xs opacity-80 tabular-nums">
              {{ store.todaySales.length }} {{ t("business.sales.countLabel") }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("business.sales.monthRevenue") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-accent">
              {{ money(store.monthBusinessPnL.grossRevenueCents, "NZD") }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ store.monthSales.length }} {{ t("business.sales.countLabel") }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("business.sales.eftposAndTransfer") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-text">
              {{
                money(
                  store.monthBusinessPnL.revenueByMethod.eftpos +
                    store.monthBusinessPnL.revenueByMethod.transfer +
                    store.monthBusinessPnL.revenueByMethod.online,
                  "NZD",
                )
              }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ t("business.sales.methods.cash") }}: {{ money(store.monthBusinessPnL.revenueByMethod.cash, "NZD") }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("business.sales.unpaidReceivables") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong
              class="text-xl sm:text-2xl font-bold font-heading tabular-nums"
              :class="store.unpaidSales.length ? 'text-amber-400' : 'text-text'"
            >
              {{ money(totalUnpaidCents, "NZD") }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ store.unpaidSales.length }} {{ t("business.sales.statusPending") }}
            </small>
          </div>
        </template>
      </Card>
    </div>

    <!-- Action Bar + Filters -->
    <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3.5 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div
          class="flex gap-1 p-1 rounded-xl bg-[var(--input-bg)] border border-[var(--border)] overflow-x-auto"
          role="group"
          :aria-label="t('common.filter')"
        >
          <Button
            v-for="tab in filterTabs"
            :key="tab.value"
            type="button"
            size="small"
            class="shrink-0 whitespace-nowrap"
            :severity="statusFilter === tab.value ? 'primary' : 'secondary'"
            :variant="statusFilter === tab.value ? undefined : 'text'"
            @click="statusFilter = tab.value"
          >
            {{ tab.label }}
          </Button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            size="small"
            class="inline-flex items-center gap-1.5 min-h-11"
            @click="store.openDailyClose()"
          >
            <Calculator :size="15" />
            <span>{{ t("business.till.closeTill") }}</span>
          </Button>
          <Button
            type="button"
            severity="primary"
            size="small"
            class="inline-flex items-center gap-1.5 min-h-11"
            @click="store.openSale()"
          >
            <Plus :size="16" />
            <span>{{ t("business.recordSale") }}</span>
          </Button>
        </div>
      </div>

      <IconField>
        <InputIcon>
          <Search :size="15" />
        </InputIcon>
        <InputText
          v-model="searchQuery"
          type="search"
          :placeholder="t('business.sales.searchPlaceholder')"
          fluid
        />
      </IconField>

      <!-- Sales List -->
      <div
        v-if="!filteredSales.length"
        class="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/50 p-6 text-center flex flex-col items-center gap-2"
      >
        <BadgeDollarSign :size="26" class="text-muted" />
        <p class="text-xs text-muted m-0">{{ t("business.sales.emptyList") }}</p>
      </div>

      <div
        v-else
        class="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden"
      >
        <div
          v-for="sale in filteredSales"
          :key="sale.id"
          class="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <strong class="text-sm font-bold text-text truncate">
                {{ sale.customerName || sale.category }}
              </strong>
              <Tag
                :value="t(`business.sales.methods.${sale.paymentMethod}`)"
                severity="secondary"
                class="text-[10px]!"
              />
              <Tag
                :value="
                  sale.status === 'pending'
                    ? t('business.sales.statusPending')
                    : t('business.sales.statusPaid')
                "
                :severity="sale.status === 'pending' ? 'warn' : 'success'"
                class="text-[10px]!"
              />
            </div>

            <div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted tabular-nums">
              <span>{{ sale.date }}</span>
              <span>· {{ sale.category }}</span>
              <span v-if="sale.items?.length">· {{ sale.items.length }} {{ t("business.sales.itemsShort") }}</span>
              <span v-if="sale.dueDate && sale.status === 'pending'" class="text-amber-400">
                · {{ t("business.sales.dueLabel") }}: {{ sale.dueDate }}
              </span>
              <span v-if="sale.note" class="truncate max-w-xs">· {{ sale.note }}</span>
            </div>
          </div>

          <div class="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <div class="text-right">
              <strong class="block text-base sm:text-lg font-bold font-heading tabular-nums text-accent">
                +{{ money(sale.amount, "NZD") }}
              </strong>
              <small v-if="sale.gstAmount" class="text-[11px] text-muted tabular-nums">
                GST {{ money(sale.gstAmount, "NZD") }}
              </small>
            </div>

            <div class="flex items-center gap-1">
              <Button
                v-if="sale.status === 'pending' && canWriteSales"
                type="button"
                severity="success"
                variant="outlined"
                size="small"
                class="text-xs!"
                :disabled="busySaleId === sale.id"
                @click="handleMarkSalePaid(sale.id)"
              >
                <CheckCircle2 :size="14" />
                <span>{{ t("business.sales.markPaid") }}</span>
              </Button>
              <Button
                as="a"
                :href="whatsappReceiptUrl(sale)"
                target="_blank"
                rel="noopener noreferrer"
                variant="text"
                severity="secondary"
                size="small"
                rounded
                class="no-underline"
                :aria-label="t('business.sales.shareReceipt')"
                :title="t('business.sales.shareReceipt')"
              >
                <Share2 :size="15" />
              </Button>
              <Button
                v-if="canWriteSales"
                type="button"
                variant="text"
                severity="secondary"
                size="small"
                rounded
                :aria-label="t('common.edit')"
                :title="t('common.edit')"
                @click="store.openSale(sale)"
              >
                <Pencil :size="15" />
              </Button>
              <Button
                v-if="canDeleteSales"
                type="button"
                variant="text"
                severity="danger"
                size="small"
                rounded
                :disabled="busySaleId === sale.id"
                :aria-label="t('common.delete')"
                :title="t('common.delete')"
                @click="confirmRemoveSale(sale)"
              >
                <Trash2 :size="15" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Daily Till Close History -->
    <section
      v-if="store.dailyCloses.length"
      class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3 min-w-0"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Calculator :size="18" class="text-accent" />
          <h2 class="text-base font-bold text-text m-0">
            {{ t("business.till.historyTitle") }}
          </h2>
        </div>
      </div>

      <div class="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden">
        <div
          v-for="close in store.dailyCloses.slice(0, 7)"
          :key="close.id"
          class="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div class="space-y-0.5">
            <strong class="text-sm text-text tabular-nums">{{ close.date }}</strong>
            <p class="text-muted m-0 tabular-nums">
              {{ t("business.till.expectedCash") }}: {{ money(close.expectedCash, "NZD") }} ·
              {{ t("business.till.countedCash") }}: {{ money(close.countedCash, "NZD") }}
            </p>
            <p v-if="close.note" class="text-muted m-0">{{ close.note }}</p>
          </div>
          <Tag
            :value="
              close.variance === 0
                ? t('business.till.balanced')
                : `${close.variance > 0 ? '+' : '−'}${money(Math.abs(close.variance), 'NZD')}`
            "
            :severity="
              close.variance === 0 ? 'success' : close.variance > 0 ? 'info' : 'danger'
            "
            class="tabular-nums"
          />
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * Business Sales & Cash-Up view (`/sales`): tracks daily/monthly sales, unpaid receivables,
 * WhatsApp NZ GST tax receipts, and daily till-close history.
 *
 * Connected to:
 * - Reads/mutates `sales`, `unpaidSales`, `dailyCloses`, and opens `SaleForm` / `DailyCloseDrawer` via `src/stores/expenses.ts`.
 */
import { computed, shallowRef } from "vue";
import {
  BadgeDollarSign,
  Calculator,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
} from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Tag from "primevue/tag";
import { useConfirm } from "primevue/useconfirm";
import { friendlyError, useExpenses } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import { money } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import type { SaleEntry } from "@/lib/types";

const store = useExpenses();
const workspace = useWorkspace();
const confirm = useConfirm();
const { t } = useI18n();
const busySaleId = shallowRef<string | null>(null);

const canWriteSales = computed(
  () =>
    !workspace.isWriteBlocked &&
    (!workspace.activeWorkspace || workspace.can("write_sales")),
);
const canDeleteSales = computed(
  () =>
    !workspace.isWriteBlocked &&
    (!workspace.activeWorkspace || workspace.can("delete_records")),
);

async function handleMarkSalePaid(saleId: string) {
  if (busySaleId.value) return;
  busySaleId.value = saleId;
  try {
    await store.markSalePaid(saleId);
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    busySaleId.value = null;
  }
}

function confirmRemoveSale(sale: SaleEntry) {
  if (busySaleId.value || !canDeleteSales.value) return;
  confirm.require({
    header: t("common.delete"),
    message: `${t("common.delete")} ${sale.customerName || sale.category} (${money(sale.amount, store.profile.baseCurrency || "NZD")})?`,
    acceptLabel: t("common.delete"),
    rejectLabel: t("common.cancel"),
    acceptProps: { severity: "danger" },
    rejectProps: { severity: "secondary", variant: "outlined" },
    accept: async () => {
      busySaleId.value = sale.id;
      try {
        await store.removeSale(sale.id);
      } catch (reason) {
        store.error = friendlyError(reason);
      } finally {
        busySaleId.value = null;
      }
    },
  });
}

// --- Filters & Unpaid Totals ---
const statusFilter = shallowRef<"month" | "all" | "pending" | "paid">("month");
const searchQuery = shallowRef("");

const filterTabs = computed(() => [
  { value: "month" as const, label: t("business.sales.filterMonth") },
  { value: "pending" as const, label: `${t("business.sales.statusPending")} (${store.unpaidSales.length})` },
  { value: "paid" as const, label: t("business.sales.statusPaid") },
  { value: "all" as const, label: t("common.all") },
]);

const totalUnpaidCents = computed(() =>
  store.unpaidSales.reduce((sum, s) => sum + s.amount, 0),
);

function salesForSelectedStatus(): SaleEntry[] {
  if (statusFilter.value === "month") {
    return store.monthSales;
  }
  if (statusFilter.value === "pending") {
    return store.unpaidSales;
  }
  if (statusFilter.value === "paid") {
    return store.sales.filter((s) => s.status === "paid");
  }
  return store.sales;
}

const filteredSales = computed(() => {
  let list = salesForSelectedStatus();

  const q = searchQuery.value.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (s) =>
        s.category.toLowerCase().includes(q) ||
        (s.customerName ?? "").toLowerCase().includes(q) ||
        s.note.toLowerCase().includes(q) ||
        s.paymentMethod.toLowerCase().includes(q),
    );
  }
  return list;
});

// --- WhatsApp Tax Receipt Builder ---
function whatsappReceiptUrl(sale: SaleEntry): string {
  const shopName = store.profile.name || "Shop Receipt";
  const lines = [
    `${shopName} — Tax Receipt`,
    `Date: ${sale.date}`,
    sale.customerName ? `Customer: ${sale.customerName}` : "",
    ...(sale.items?.length
      ? sale.items.map(
          (item) => `• ${item.title} x${item.quantity} — ${money(Math.round(item.unitPrice * item.quantity), "NZD")}`,
        )
      : [`• ${sale.category}`]),
    `Total: ${money(sale.amount, "NZD")} (${sale.status === "paid" ? "PAID" : "DUE"})`,
    sale.gstAmount
      ? `Includes ${store.profile.gstRatePercent ?? 15}% NZ GST: ${money(sale.gstAmount, "NZD")}`
      : "",
    "Thank you for supporting local!",
  ].filter(Boolean);
  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}
</script>
