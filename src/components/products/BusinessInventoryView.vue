<template>
  <div class="grid gap-4 sm:gap-5 min-w-0">
    <!-- Stock Valuation KPI Strip -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
      <Card class="highlighted col-span-2 lg:col-span-1">
        <template #subtitle>{{ t("business.inventory.stockCostValue") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-2xl sm:text-3xl font-bold font-heading tabular-nums">
              {{ money(store.stockValuation.totalCostValueCents, "NZD") }}
            </strong>
            <small class="text-xs opacity-80 tabular-nums">
              {{ store.stockValuation.trackedCount }} {{ t("business.inventory.trackedItems") }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("business.inventory.retailValue") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-accent">
              {{ money(store.stockValuation.totalRetailValueCents, "NZD") }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ store.stockValuation.totalUnits }} {{ t("business.inventory.unitsOnHand") }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("business.inventory.lowStockTitle") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong
              class="text-xl sm:text-2xl font-bold font-heading tabular-nums"
              :class="store.stockValuation.lowStockCount ? 'text-amber-400' : 'text-text'"
            >
              {{ store.stockValuation.lowStockCount }}
            </strong>
            <small class="text-xs text-muted tabular-nums">
              {{ store.stockValuation.outOfStockCount }} {{ t("business.inventory.outOfStock") }}
            </small>
          </div>
        </template>
      </Card>

      <Card>
        <template #subtitle>{{ t("business.inventory.catalogTotal") }}</template>
        <template #content>
          <div class="grid gap-1">
            <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-text">
              {{ store.products.length }}
            </strong>
            <small class="text-xs text-muted">
              {{ t("business.inventory.productsAndServices") }}
            </small>
          </div>
        </template>
      </Card>
    </div>

    <!-- Toolbar: Filter, Search, Reorder List & Add Product -->
    <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3.5 min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div
          class="flex gap-1 p-1 rounded-xl bg-[var(--input-bg)] border border-[var(--border)] overflow-x-auto"
          role="group"
        >
          <Button
            v-for="tab in filterTabs"
            :key="tab.value"
            type="button"
            size="small"
            class="shrink-0 whitespace-nowrap"
            :severity="filter === tab.value ? 'primary' : 'secondary'"
            :variant="filter === tab.value ? undefined : 'text'"
            @click="filter = tab.value"
          >
            {{ tab.label }}
          </Button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-if="store.lowStockProducts.length"
            type="button"
            severity="secondary"
            variant="outlined"
            size="small"
            class="inline-flex items-center gap-1.5 min-h-11"
            @click="reorderDialogOpen = true"
          >
            <ClipboardList :size="15" />
            <span>{{ t("business.inventory.reorderList") }}</span>
          </Button>

          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            size="small"
            class="inline-flex items-center gap-1.5 min-h-11"
            @click="csvDialogOpen = true"
          >
            <Upload :size="15" />
            <span>{{ t("business.inventory.importCsv") }}</span>
          </Button>

          <Button
            type="button"
            severity="primary"
            size="small"
            class="inline-flex items-center gap-1.5 min-h-11"
            @click="openProductDrawer()"
          >
            <Plus :size="16" />
            <span>{{ t("business.inventory.addItem") }}</span>
          </Button>
        </div>
      </div>

      <IconField>
        <InputIcon>
          <Search :size="15" />
        </InputIcon>
        <InputText
          v-model="query"
          type="search"
          :placeholder="t('business.inventory.searchPlaceholder')"
          fluid
        />
      </IconField>

      <div
        v-if="!filteredProducts.length"
        class="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/50 p-6 text-center flex flex-col items-center gap-2"
      >
        <Package :size="26" class="text-muted" />
        <p class="text-xs text-muted m-0">{{ t("business.inventory.emptyList") }}</p>
      </div>

      <div
        v-else
        class="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden"
      >
        <div
          v-for="product in filteredProducts"
          :key="product.id"
          class="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <strong class="text-sm font-bold text-text truncate">{{ product.title }}</strong>
              <Tag
                v-if="product.sku"
                :value="product.sku"
                severity="secondary"
                class="text-[10px]! font-mono"
              />
              <Tag
                v-if="product.trackStock && isLowStock(product)"
                :value="t('business.inventory.lowStockBadge')"
                severity="warn"
                class="text-[10px]!"
              />
              <Tag
                v-else-if="!product.trackStock"
                :value="t('business.inventory.serviceItem')"
                severity="info"
                class="text-[10px]!"
              />
            </div>

            <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted tabular-nums">
              <span>{{ t("business.inventory.cost") }}: {{ money(product.defaultCost ?? 0, "NZD") }}</span>
              <span>{{ t("business.inventory.sell") }}: {{ money(product.sellingPrice ?? 0, "NZD") }}</span>
              <span
                v-if="marginFor(product).marginPercent !== null"
                class="font-semibold"
                :class="(marginFor(product).marginPercent ?? 0) >= 35 ? 'text-accent' : 'text-amber-400'"
              >
                {{ t("business.reports.margin") }}: {{ marginFor(product).marginPercent }}%
              </span>
              <span v-if="supplierName(product.preferredSupplierId)">
                · {{ supplierName(product.preferredSupplierId) }}
              </span>
            </div>
          </div>

          <div class="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <div v-if="product.trackStock" class="text-right">
              <strong
                class="block text-base font-bold font-heading tabular-nums"
                :class="isLowStock(product) ? 'text-amber-400' : 'text-text'"
              >
                {{ product.stockQuantity ?? 0 }} {{ product.unit }}
              </strong>
              <small class="text-[11px] text-muted tabular-nums">
                {{ t("business.inventory.reorderAt") }} {{ product.reorderLevel ?? 0 }}
              </small>
            </div>

            <div class="flex items-center gap-1">
              <Button
                v-if="product.trackStock"
                type="button"
                severity="secondary"
                variant="outlined"
                size="small"
                class="text-xs!"
                @click="openAdjustDrawer(product)"
              >
                <ArrowUpDown :size="14" />
                <span>{{ t("business.inventory.adjust") }}</span>
              </Button>
              <Button
                type="button"
                variant="text"
                severity="secondary"
                size="small"
                rounded
                :aria-label="t('common.edit')"
                :title="t('common.edit')"
                @click="openProductDrawer(product)"
              >
                <Pencil :size="15" />
              </Button>
              <Button
                v-if="canDeleteProducts"
                type="button"
                variant="text"
                severity="danger"
                size="small"
                rounded
                :aria-label="t('common.delete')"
                :title="t('common.delete')"
                @click="confirmRemoveProduct(product)"
              >
                <Trash2 :size="15" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Recent Stock Movements Ledger -->
    <section
      v-if="store.stockMovements.length"
      class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-sm space-y-3 min-w-0"
    >
      <h2 class="text-base font-bold text-text m-0">
        {{ t("business.inventory.movementsTitle") }}
      </h2>

      <div class="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden">
        <div
          v-for="mv in store.stockMovements.slice(0, 10)"
          :key="mv.id"
          class="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
        >
          <div class="min-w-0">
            <strong class="text-text truncate block">{{ productTitle(mv.productId) }}</strong>
            <span class="text-muted tabular-nums">
              {{ mv.date }} · {{ mv.reason }} <template v-if="mv.note">· {{ mv.note }}</template>
            </span>
          </div>
          <strong
            class="font-mono tabular-nums font-bold shrink-0"
            :class="mv.delta >= 0 ? 'text-accent' : 'text-red-400'"
          >
            {{ mv.delta >= 0 ? "+" : "" }}{{ mv.delta }}
          </strong>
        </div>
      </div>
    </section>

    <!-- Add / Edit Product Drawer -->
    <Drawer
      v-model:visible="productDrawerOpen"
      position="right"
      class="w-full! sm:w-[480px]! max-w-full!"
    >
      <template #header>
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center">
            <Package :size="18" />
          </div>
          <h3 class="text-base sm:text-lg font-bold text-text m-0">
            {{ editingProduct ? t("business.inventory.editItem") : t("business.inventory.addItem") }}
          </h3>
        </div>
      </template>

      <form class="space-y-4 pt-2 pb-6" @submit.prevent="submitProduct">
        <Message v-if="formError" severity="error" :closable="false">
          {{ formError }}
        </Message>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="sm:col-span-2 flex flex-col gap-1.5">
            <label for="inv-title" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.inventory.itemName") }}
            </label>
            <InputText id="inv-title" v-model="form.title" required fluid />
          </div>

          <div class="flex flex-col gap-1.5">
            <label for="inv-sku" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              SKU
            </label>
            <InputText id="inv-sku" v-model="form.sku" placeholder="COF-01" fluid />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="flex flex-col gap-1.5">
            <label for="inv-unit" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.inventory.unit") }}
            </label>
            <Select
              id="inv-unit"
              v-model="form.unit"
              :options="units"
              optionLabel="label"
              optionValue="value"
              fluid
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label for="inv-supplier" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.supplier") }}
            </label>
            <Select
              id="inv-supplier"
              v-model="form.preferredSupplierId"
              :options="supplierOptions"
              optionLabel="label"
              optionValue="value"
              showClear
              fluid
            />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="flex flex-col gap-1.5">
            <label for="inv-cost" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.inventory.costPrice") }} (NZD)
            </label>
            <InputText id="inv-cost" v-model="form.costText" inputmode="decimal" placeholder="0.00" fluid />
          </div>

          <div class="flex flex-col gap-1.5">
            <label for="inv-sell" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {{ t("business.inventory.sellingPrice") }} (NZD)
            </label>
            <InputText id="inv-sell" v-model="form.sellText" inputmode="decimal" placeholder="0.00" fluid />
          </div>
        </div>

        <!-- Live Margin Preview -->
        <div
          v-if="liveMargin.marginPercent !== null"
          class="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)] text-xs"
        >
          <span class="text-muted">{{ t("business.inventory.profitPerUnit") }}</span>
          <strong class="tabular-nums text-accent">
            {{ money(liveMargin.marginCents, "NZD") }} ({{ liveMargin.marginPercent }}%)
          </strong>
        </div>

        <!-- Stock Tracking Toggle -->
        <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 space-y-3">
          <div class="flex items-center justify-between gap-3">
            <div>
              <span class="block text-sm font-semibold text-text">
                {{ t("business.inventory.trackStock") }}
              </span>
              <span class="block text-xs text-muted">
                {{ t("business.inventory.trackStockHint") }}
              </span>
            </div>
            <ToggleSwitch v-model="form.trackStock" />
          </div>

          <div v-if="form.trackStock" class="grid grid-cols-2 gap-3 pt-2 border-t border-white/8">
            <div class="flex flex-col gap-1">
              <label for="inv-qty" class="text-[11px] font-semibold text-muted">
                {{ t("business.inventory.stock") }}
              </label>
              <InputText id="inv-qty" v-model="form.qtyText" inputmode="decimal" placeholder="0" fluid />
            </div>
            <div class="flex flex-col gap-1">
              <label for="inv-reorder" class="text-[11px] font-semibold text-muted">
                {{ t("business.inventory.reorderLevel") }}
              </label>
              <InputText id="inv-reorder" v-model="form.reorderText" inputmode="decimal" placeholder="5" fluid />
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            class="min-h-11"
            @click="productDrawerOpen = false"
          >
            {{ t("common.cancel") }}
          </Button>
          <Button type="submit" severity="primary" class="min-h-11">
            {{ t("common.save") }}
          </Button>
        </div>
      </form>
    </Drawer>

    <!-- Stock Adjustment / Waste / Stocktake Drawer -->
    <Drawer
      v-model:visible="adjustDrawerOpen"
      position="right"
      class="w-full! sm:w-[440px]! max-w-full!"
    >
      <template #header>
        <h3 class="text-base sm:text-lg font-bold text-text m-0">
          {{ t("business.inventory.adjustTitle") }} · {{ adjustingProduct?.title }}
        </h3>
      </template>

      <form class="space-y-4 pt-2 pb-6" @submit.prevent="submitAdjustment">
        <Message v-if="adjustError" severity="error" :closable="false">
          {{ adjustError }}
        </Message>

        <div class="flex flex-col gap-1.5">
          <label for="adj-reason" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.inventory.reason") }}
          </label>
          <Select
            id="adj-reason"
            v-model="adjustReason"
            :options="adjustReasonOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="adj-qty" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{
              adjustReason === "stocktake"
                ? t("business.inventory.newExactCount")
                : t("business.inventory.quantity")
            }}
          </label>
          <InputText id="adj-qty" v-model="adjustQtyText" inputmode="decimal" required fluid />
          <small class="text-xs text-muted tabular-nums">
            {{ t("business.inventory.currentOnHand") }}: {{ adjustingProduct?.stockQuantity ?? 0 }}
            {{ adjustingProduct?.unit }}
          </small>
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="adj-note" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("expenses.note") }}
          </label>
          <Textarea id="adj-note" v-model="adjustNote" rows="2" fluid />
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            class="min-h-11"
            @click="adjustDrawerOpen = false"
          >
            {{ t("common.cancel") }}
          </Button>
          <Button type="submit" severity="primary" class="min-h-11">
            {{ t("common.save") }}
          </Button>
        </div>
      </form>
    </Drawer>

    <!-- Bulk CSV Catalog Import Dialog -->
    <Dialog
      v-model:visible="csvDialogOpen"
      modal
      :draggable="false"
      class="w-full! max-w-lg!"
      :header="t('business.inventory.importCsvTitle')"
    >
      <div class="space-y-4 text-xs">
        <p class="text-muted m-0 leading-relaxed">
          {{ t("business.inventory.importCsvHint") }}
        </p>

        <Message v-if="csvError" severity="error" :closable="false">{{ csvError }}</Message>

        <div class="flex items-center gap-2">
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            size="small"
            class="inline-flex items-center gap-1.5"
            @click="csvFileInput?.click()"
          >
            <Upload :size="14" />
            <span>{{ t("business.inventory.chooseCsvFile") }}</span>
          </Button>
          <input
            ref="csvFileInput"
            type="file"
            accept=".csv,text/csv"
            class="sr-only"
            @change="handleCsvFile"
          />
        </div>

        <Textarea
          v-model="csvText"
          rows="7"
          placeholder="Flat White, COF-01, 1.45, 5.80, 0, 0&#10;Oat Milk 1L, MLK-02, 3.90, 6.50, 24, 8"
          class="font-mono text-xs"
          fluid
        />

        <div class="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
          <Button type="button" severity="secondary" variant="outlined" @click="csvDialogOpen = false">
            {{ t("common.cancel") }}
          </Button>
          <Button
            type="button"
            severity="primary"
            :disabled="csvImporting || !csvText.trim()"
            @click="runCsvImport"
          >
            {{ t("business.inventory.importCsvAction") }}
          </Button>
        </div>
      </div>
    </Dialog>

    <!-- Supplier Reorder List Dialog -->
    <Dialog
      v-model:visible="reorderDialogOpen"
      modal
      :draggable="false"
      class="w-full! max-w-lg!"
      :header="t('business.inventory.reorderList')"
    >
      <div class="space-y-4">
        <div
          v-for="group in reorderGroups"
          :key="group.supplierId"
          class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 space-y-2"
        >
          <div class="flex items-center justify-between gap-2">
            <strong class="text-sm font-bold text-text">{{ group.supplierName }}</strong>
            <span v-if="group.supplierPhone" class="text-xs font-mono text-muted">
              {{ group.supplierPhone }}
            </span>
          </div>
          <div
            v-for="item in group.items"
            :key="item.product.id"
            class="flex items-center justify-between text-xs pt-1.5 border-t border-white/8"
          >
            <span class="text-text">{{ item.product.title }}</span>
            <strong class="tabular-nums text-accent">
              +{{ item.suggestedOrderQty }} {{ item.product.unit }}
              <span class="text-muted font-normal">({{ item.currentQty }} on hand)</span>
            </strong>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            @click="reorderDialogOpen = false"
          >
            {{ t("common.close") }}
          </Button>
          <Button
            type="button"
            severity="primary"
            class="inline-flex items-center gap-1.5"
            @click="copyReorderText"
          >
            <Copy :size="15" />
            <span>{{ copiedReorder ? t("sync.copied") : t("business.inventory.copyReorder") }}</span>
          </Button>
        </div>
      </div>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * Business Inventory & Catalog workspace: stock valuation KPIs, item CRUD, stock adjustments (`StockMovement`), CSV bulk import, and supplier reorder lists.
 * Rendered by `Products.vue` when in Business mode.
 * Connects to `useExpenses` (`saveProduct`, `adjustProductStock`, `bulkImportProducts`), `src/lib/finance-business.ts`, and `src/lib/products.ts`.
 */
import { computed, reactive, ref, shallowRef, useTemplateRef } from "vue";
import {
  ArrowUpDown,
  ClipboardList,
  Copy,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Dialog from "primevue/dialog";
import Drawer from "primevue/drawer";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { useConfirm } from "primevue/useconfirm";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { useWorkspace } from "@/stores/workspace";
import { money, parseOptionalMoney } from "@/lib/finance";
import {
  buildSupplierReorderList,
  calculateProductMargin,
  formatReorderListText,
} from "@/lib/finance-business";
import { units, productId } from "@/lib/products";
import { useI18n } from "@/lib/i18n";
import type { Product, Unit } from "@/lib/types";

// --- Store, Filter & Catalog List State ---
const store = useExpenses();
const workspace = useWorkspace();
const confirm = useConfirm();
const { t } = useI18n();
const savingProduct = shallowRef(false);
const savingAdjustment = shallowRef(false);

const canDeleteProducts = computed(
  () =>
    !workspace.isWriteBlocked &&
    (!workspace.activeWorkspace || workspace.can("delete_records")),
);

function confirmRemoveProduct(product: Product) {
  if (!canDeleteProducts.value) return;
  confirm.require({
    header: t("common.delete"),
    message: `${t("common.delete")} ${product.title}?`,
    acceptLabel: t("common.delete"),
    rejectLabel: t("common.cancel"),
    acceptProps: { severity: "danger" },
    rejectProps: { severity: "secondary", variant: "outlined" },
    accept: async () => {
      try {
        await store.removeProduct(product.id);
      } catch (reason) {
        store.error = friendlyError(reason);
      }
    },
  });
}

const filter = shallowRef<"all" | "low" | "tracked" | "services">("all");
const query = shallowRef("");

const filterTabs = computed(() => [
  { value: "all" as const, label: t("common.all") },
  {
    value: "low" as const,
    label: `${t("business.inventory.lowStockBadge")} (${store.lowStockProducts.length})`,
  },
  { value: "tracked" as const, label: t("business.inventory.stock") },
  { value: "services" as const, label: t("business.inventory.serviceItem") },
]);

function isLowStock(product: Product): boolean {
  return Boolean(
    product.trackStock &&
      (product.stockQuantity ?? 0) <= (product.reorderLevel ?? 0),
  );
}

const filteredProducts = computed(() => {
  let list = store.products;
  if (filter.value === "low") list = list.filter(isLowStock);
  else if (filter.value === "tracked") list = list.filter((p) => p.trackStock);
  else if (filter.value === "services") list = list.filter((p) => !p.trackStock);

  const q = query.value.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.sku ?? "").toLowerCase().includes(q),
    );
  }
  return list;
});

function marginFor(product: Product) {
  return calculateProductMargin(product.sellingPrice ?? 0, product.defaultCost ?? 0);
}

function supplierName(supplierId?: string): string {
  if (!supplierId) return "";
  return store.shops.find((s) => s.id === supplierId)?.name ?? "";
}

function productTitle(id: string): string {
  return store.products.find((p) => p.id === id)?.title ?? id;
}

const supplierOptions = computed(() =>
  store.shops.map((s) => ({ value: s.id, label: s.name })),
);

// --- Add / Edit Product Drawer ---
const productDrawerOpen = shallowRef(false);
const editingProduct = ref<Product | null>(null);
const formError = shallowRef("");
const form = reactive({
  title: "",
  sku: "",
  unit: "each" as Unit,
  costText: "",
  sellText: "",
  trackStock: true,
  qtyText: "0",
  reorderText: "5",
  preferredSupplierId: "" as string | null,
});

// Preview margin while typing cost/selling prices; invalid partial text defaults safely to 0.
const liveMargin = computed(() => {
  let cost = 0;
  let sell = 0;
  try {
    cost = parseOptionalMoney(form.costText);
  } catch {
    cost = 0;
  }
  try {
    sell = parseOptionalMoney(form.sellText);
  } catch {
    sell = 0;
  }
  return calculateProductMargin(sell, cost);
});

function openProductDrawer(existing?: Product) {
  editingProduct.value = existing ?? null;
  form.title = existing?.title ?? "";
  form.sku = existing?.sku ?? "";
  form.unit = existing?.unit ?? "each";
  form.costText = existing?.defaultCost ? (existing.defaultCost / 100).toFixed(2) : "";
  form.sellText = existing?.sellingPrice ? (existing.sellingPrice / 100).toFixed(2) : "";
  form.trackStock = existing?.trackStock ?? true;
  form.qtyText = String(existing?.stockQuantity ?? 0);
  form.reorderText = String(existing?.reorderLevel ?? 5);
  form.preferredSupplierId = existing?.preferredSupplierId ?? null;
  formError.value = "";
  productDrawerOpen.value = true;
}

async function submitProduct() {
  if (savingProduct.value) return;
  savingProduct.value = true;
  formError.value = "";
  try {
    const title = form.title.trim();
    if (!title) throw new Error("Enter a product or service name.");

    const defaultCost = parseOptionalMoney(form.costText);
    const sellingPrice = parseOptionalMoney(form.sellText);
    let stockQuantity = 0;
    let reorderLevel = 0;
    if (form.trackStock) {
      const qtyRaw = form.qtyText.trim();
      stockQuantity = qtyRaw === "" ? 0 : Number(qtyRaw);
      if (!Number.isFinite(stockQuantity) || stockQuantity < 0) {
        throw new Error("Enter a valid non-negative stock quantity.");
      }
      const reorderRaw = form.reorderText.trim();
      reorderLevel = reorderRaw === "" ? 0 : Number(reorderRaw);
      if (!Number.isFinite(reorderLevel) || reorderLevel < 0) {
        throw new Error("Enter a valid non-negative reorder level.");
      }
    }
    const trimmedSku = form.sku.trim();

    await store.saveProduct({
      id: editingProduct.value?.id ?? productId(title),
      title,
      aliases: editingProduct.value?.aliases ?? [],
      unit: form.unit,
      ...(trimmedSku ? { sku: trimmedSku } : {}),
      defaultCost,
      sellingPrice,
      trackStock: form.trackStock,
      ...(form.trackStock ? { stockQuantity, reorderLevel } : {}),
      ...(form.preferredSupplierId
        ? { preferredSupplierId: form.preferredSupplierId }
        : {}),
    });
    productDrawerOpen.value = false;
  } catch (reason) {
    formError.value = friendlyError(reason);
  } finally {
    savingProduct.value = false;
  }
}

// --- Stock Adjustment Drawer (emits StockMovement via useExpenses.adjustProductStock) ---
const adjustDrawerOpen = shallowRef(false);
const adjustingProduct = ref<Product | null>(null);
const adjustReason = shallowRef<"restock" | "waste" | "stocktake" | "adjustment">("restock");
const adjustQtyText = shallowRef("");
const adjustNote = shallowRef("");
const adjustError = shallowRef("");

const adjustReasonOptions = computed(() => [
  { value: "restock" as const, label: t("business.inventory.reasons.restock") },
  { value: "waste" as const, label: t("business.inventory.reasons.waste") },
  { value: "stocktake" as const, label: t("business.inventory.reasons.stocktake") },
  { value: "adjustment" as const, label: t("business.inventory.reasons.adjustment") },
]);

function openAdjustDrawer(product: Product) {
  adjustingProduct.value = product;
  adjustReason.value = "restock";
  adjustQtyText.value = "";
  adjustNote.value = "";
  adjustError.value = "";
  adjustDrawerOpen.value = true;
}

async function submitAdjustment() {
  if (savingAdjustment.value || !adjustingProduct.value) return;
  savingAdjustment.value = true;
  adjustError.value = "";

  try {
    const rawQty = adjustQtyText.value.trim();
    if (!rawQty) throw new Error("Enter a valid quantity.");
    const num = Number(rawQty);
    if (!Number.isFinite(num)) throw new Error("Enter a valid quantity.");
    if (adjustReason.value === "stocktake" && num < 0) {
      throw new Error("Stocktake count cannot be negative.");
    }
    if ((adjustReason.value === "restock" || adjustReason.value === "waste") && num <= 0) {
      throw new Error("Enter a quantity greater than zero.");
    }

    // Convert user input into a signed stock delta: stocktake accepts the new exact count on hand.
    let delta = num;
    if (adjustReason.value === "waste") {
      delta = -Math.abs(num);
    } else if (adjustReason.value === "restock") {
      delta = Math.abs(num);
    } else if (adjustReason.value === "stocktake") {
      delta = num - (adjustingProduct.value.stockQuantity ?? 0);
    }

    // Persists a `StockMovement` record and updates the product's `stockQuantity` in `useExpenses`.
    await store.adjustProductStock({
      productId: adjustingProduct.value.id,
      delta,
      reason: adjustReason.value,
      note: adjustNote.value,
    });
    adjustDrawerOpen.value = false;
  } catch (reason) {
    adjustError.value = friendlyError(reason);
  } finally {
    savingAdjustment.value = false;
  }
}

// --- Bulk CSV Catalog Import Dialog ---
const csvDialogOpen = shallowRef(false);
const csvText = shallowRef("");
const csvError = shallowRef("");
const csvImporting = shallowRef(false);
const csvFileInput = useTemplateRef<HTMLInputElement>("csvFileInput");

async function handleCsvFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  try {
    csvText.value = await file.text();
    csvError.value = "";
  } catch (reason) {
    csvError.value = friendlyError(reason);
  } finally {
    input.value = "";
  }
}

async function runCsvImport() {
  csvError.value = "";
  csvImporting.value = true;
  try {
    const lines = csvText.value
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: Array<Omit<Product, "id" | "aliases">> = [];

    for (const line of lines) {
      // Expected CSV columns: Name, SKU, Cost, Price, Stock, Reorder.
      const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      const title = cols[0];
      if (!title || title.toLowerCase() === "name" || title.toLowerCase() === "title") {
        continue;
      }

      const sku = cols[1] || undefined;
      const defaultCost = cols[2] ? parseOptionalMoney(cols[2]) : 0;
      const sellingPrice = cols[3] ? parseOptionalMoney(cols[3]) : 0;
      const stockQuantity = cols[4] ? Number(cols[4]) || 0 : 0;
      const reorderLevel = cols[5] ? Math.max(0, Number(cols[5]) || 0) : 0;
      const trackStock = stockQuantity > 0 || reorderLevel > 0;

      parsed.push({
        title,
        unit: "each",
        ...(sku ? { sku } : {}),
        defaultCost,
        sellingPrice,
        trackStock,
        ...(trackStock ? { stockQuantity, reorderLevel } : {}),
      });
    }

    if (!parsed.length) {
      throw new Error("No valid product rows found. Use format: Name, SKU, Cost, Price, Stock, Reorder");
    }

    const added = await store.bulkImportProducts(parsed);
    if (added === 0) {
      csvError.value = "All listed products already exist or catalog limit was reached.";
      return;
    }

    csvText.value = "";
    csvDialogOpen.value = false;
  } catch (reason) {
    csvError.value = friendlyError(reason);
  } finally {
    csvImporting.value = false;
  }
}

// --- Supplier Reorder List Dialog ---
const reorderDialogOpen = shallowRef(false);
const copiedReorder = shallowRef(false);
const reorderGroups = computed(() =>
  buildSupplierReorderList(store.products, store.shops),
);

async function copyReorderText() {
  const text = formatReorderListText(reorderGroups.value);
  if (!text) return;

  try {
    await navigator.clipboard.writeText(text);
    copiedReorder.value = true;
    setTimeout(() => {
      copiedReorder.value = false;
    }, 2200);
  } catch {
    // Clipboard access may be blocked in non-HTTPS or restricted contexts; dialog remains readable.
  }
}
</script>
