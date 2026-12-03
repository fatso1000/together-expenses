<template>
  <Drawer
    :visible="true"
    position="right"
    :dismissable="!busy"
    :closeOnEscape="!busy"
    class="w-full! sm:w-[540px]! max-w-full!"
    @update:visible="onVisibleChange"
  >
    <template #header>
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
          <BadgeDollarSign :size="18" />
        </div>
        <div class="min-w-0">
          <h3 class="text-base sm:text-lg font-bold text-text m-0 truncate">
            {{ existing ? t("business.sales.editSale") : t("business.sales.newSale") }}
          </h3>
          <p class="text-xs text-muted m-0 truncate">
            {{ t("business.sales.formSubtitle") }}
          </p>
        </div>
      </div>
    </template>

    <form class="space-y-4 pt-2 pb-6" @submit.prevent="submit">
      <SelectButton
        v-model="entryType"
        :options="entryTypeOptions"
        optionLabel="label"
        optionValue="value"
        :allowEmpty="false"
        fluid
      />

      <Message v-if="failure" severity="error" :closable="false">
        {{ failure }}
      </Message>

      <!-- Quick Sale Amount -->
      <div v-if="entryType === 'quick'" class="flex flex-col gap-1.5">
        <label for="sale-amount" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("expenses.amount") }} (NZD)
        </label>
        <InputText
          id="sale-amount"
          v-model="quickAmountText"
          inputmode="decimal"
          placeholder="0.00"
          required
          fluid
        />
      </div>

      <!-- Itemized Sale Catalog Builder (with Counter Quick-Tap Tiles) -->
      <div v-else class="space-y-3">
        <!-- Quick-Tap Catalog Grid for fast counter POS -->
        <div v-if="store.products.length" class="space-y-1.5">
          <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.sales.quickTapCatalog") }}
          </span>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-0.5">
            <Button
              v-for="prod in store.products.slice(0, 18)"
              :key="prod.id"
              type="button"
              severity="secondary"
              variant="outlined"
              size="small"
              class="flex! flex-col! items-start! justify-between! gap-0.5! p-2.5! rounded-xl! text-left!"
              @click="quickTapProduct(prod)"
            >
              <span class="text-xs font-semibold text-text truncate w-full">{{ prod.title }}</span>
              <span class="text-[11px] font-heading tabular-nums text-accent">
                {{ money(prod.sellingPrice ?? 0, "NZD") }}
              </span>
            </Button>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.sales.itemsSold") }}
          </span>
          <Button
            type="button"
            severity="secondary"
            variant="outlined"
            size="small"
            class="inline-flex items-center gap-1"
            @click="addLineItem"
          >
            <Plus :size="14" />
            <span>{{ t("business.sales.addLine") }}</span>
          </Button>
        </div>

        <div
          v-if="!lineItems.length"
          class="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-muted"
        >
          {{ t("business.sales.noItemsHint") }}
        </div>

        <div
          v-for="row in lineItems"
          :key="row.id"
          class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3 space-y-2.5"
        >
          <div class="flex items-center gap-2">
            <Select
              v-model="row.productId"
              :options="productOptions"
              optionLabel="label"
              optionValue="value"
              :placeholder="t('business.sales.pickProduct')"
              class="flex-1"
              @change="onPickProduct(row)"
            />
            <Button
              type="button"
              variant="text"
              severity="danger"
              size="small"
              rounded
              :aria-label="t('common.delete')"
              :title="t('common.delete')"
              @click="removeLineItem(row.id)"
            >
              <Trash2 :size="15" />
            </Button>
          </div>

          <div class="grid grid-cols-3 gap-2">
            <div class="flex flex-col gap-1">
              <span class="text-[10px] uppercase text-muted">{{ t("business.sales.itemTitle") }}</span>
              <InputText v-model="row.title" placeholder="Item" fluid />
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-[10px] uppercase text-muted">{{ t("business.sales.qty") }}</span>
              <InputText v-model="row.qtyText" inputmode="decimal" placeholder="1" fluid />
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-[10px] uppercase text-muted">{{ t("business.sales.unitPrice") }}</span>
              <InputText v-model="row.priceText" inputmode="decimal" placeholder="0.00" fluid />
            </div>
          </div>
        </div>

        <div class="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)] text-xs">
          <span class="text-muted">{{ t("business.sales.calculatedTotal") }}</span>
          <strong class="text-base font-bold font-heading tabular-nums text-accent">
            {{ money(finalChargedTotalCents, "NZD") }}
          </strong>
        </div>
      </div>

      <!-- Payment Method & Account -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label for="sale-payment-method" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.sales.paymentMethod") }}
          </label>
          <Select
            id="sale-payment-method"
            v-model="paymentMethod"
            :options="paymentMethodOptions"
            optionLabel="label"
            optionValue="value"
            fluid
            @change="syncAccountToPaymentMethod"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="sale-account" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("expenses.account") }}
          </label>
          <Select
            id="sale-account"
            v-model="accountId"
            :options="accountOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>
      </div>

      <!-- Cash Change Calculator (when Cash payment selected) -->
      <div
        v-if="paymentMethod === 'cash' && computedSaleTotalCents > 0"
        class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 items-end"
      >
        <div class="flex flex-col gap-1">
          <label for="sale-cash-tendered" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("business.sales.cashTendered") }} (NZD)
          </label>
          <InputText
            id="sale-cash-tendered"
            v-model="cashTenderedText"
            inputmode="decimal"
            placeholder="0.00"
            fluid
          />
        </div>
        <div class="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs">
          <span class="text-muted">{{ t("business.sales.changeDue") }}</span>
          <strong class="text-base font-bold font-heading tabular-nums text-accent">
            {{ money(cashChangeDueCents, "NZD") }}
          </strong>
        </div>
      </div>

      <!-- Category & Date -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label for="sale-category" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("expenses.category") }}
          </label>
          <Select
            id="sale-category"
            v-model="category"
            :options="saleCategoryOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="sale-date" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("expenses.date") }}
          </label>
          <DatePicker
            v-model="selectedDate"
            inputId="sale-date"
            dateFormat="yy-mm-dd"
            showIcon
            iconDisplay="input"
            fluid
          />
        </div>
      </div>

      <!-- Paid vs Unpaid (Tab / Invoice) -->
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-text">
            {{ t("business.sales.paymentStatus") }}
          </span>
          <SelectButton
            v-model="status"
            :options="statusOptions"
            optionLabel="label"
            optionValue="value"
            :allowEmpty="false"
            size="small"
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div class="flex flex-col gap-1">
            <label for="sale-customer" class="text-[11px] font-semibold text-muted">
              {{ t("business.sales.customerName") }}
            </label>
            <InputText
              id="sale-customer"
              v-model="customerName"
              :placeholder="t('business.sales.customerPlaceholder')"
              fluid
            />
          </div>

          <div v-if="status === 'pending'" class="flex flex-col gap-1">
            <label for="sale-due-date" class="text-[11px] font-semibold text-muted">
              {{ t("business.sales.dueDate") }}
            </label>
            <DatePicker
              v-model="dueDate"
              inputId="sale-due-date"
              dateFormat="yy-mm-dd"
              showIcon
              iconDisplay="input"
              fluid
            />
          </div>
        </div>
      </div>

      <!-- NZ GST Preview Strip -->
      <div
        v-if="store.profile.gstRegistered"
        class="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)] text-xs"
      >
        <div class="flex items-center gap-2">
          <ToggleSwitch v-model="gstIncluded" inputId="sale-gst-toggle" />
          <label for="sale-gst-toggle" class="font-medium text-text cursor-pointer">
            {{ t("business.sales.includesGst") }} ({{ store.profile.gstRatePercent ?? 15 }}%)
          </label>
        </div>
        <strong class="font-mono tabular-nums text-accent">
          GST: {{ money(previewGstCents, "NZD") }}
        </strong>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="sale-note" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("expenses.note") }}
        </label>
        <Textarea
          id="sale-note"
          v-model="note"
          rows="2"
          :placeholder="t('business.sales.notePlaceholder')"
          fluid
        />
      </div>

      <div class="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          class="min-h-11"
          @click="emit('close')"
        >
          {{ t("common.cancel") }}
        </Button>
        <Button
          type="submit"
          severity="primary"
          class="min-h-11"
          :disabled="busy"
        >
          {{ busy ? t("common.saving") : t("common.save") }}
        </Button>
      </div>
    </form>
  </Drawer>
</template>

<script setup lang="ts">
/**
 * Business POS sale and customer-tab drawer supporting quick totals,
 * quick-tap catalog items, cash change calculation, and NZ 15% GST computation.
 *
 * Connected to:
 * - Rendered in `App.vue` / `SalesView.vue` when `store.saleEditor` is active.
 * - Uses `calculateGst`, `saleItemsTotal`, and `saleItemsCostTotal` (`src/lib/finance-business.ts`).
 * - Persists sales and deducts product stock via `useExpenses().saveSale` (`src/stores/expenses.ts`).
 */
import { computed, ref, shallowRef } from "vue";
import { BadgeDollarSign, Plus, Trash2 } from "lucide-vue-next";
import Drawer from "primevue/drawer";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import DatePicker from "primevue/datepicker";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import Message from "primevue/message";
import { useExpenses, friendlyError } from "@/stores/expenses";
import {
  formatIsoDate,
  money,
  parseIsoDate,
  parseMoney,
  parseOptionalMoney,
  today,
} from "@/lib/finance";
import {
  calculateGst,
  saleItemsCostTotal,
  saleItemsTotal,
} from "@/lib/finance-business";
import { businessSaleCategories } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import type {
  PaymentMethod,
  PaymentStatus,
  Product,
  SaleEntry,
  SaleItem,
} from "@/lib/types";

interface LineRow {
  id: string;
  productId?: string;
  title: string;
  qtyText: string;
  priceText: string;
  unitCost: number;
}

const props = defineProps<{
  existing?: SaleEntry;
}>();

const emit = defineEmits<{
  close: [];
}>();

const store = useExpenses();
const { t } = useI18n();

// --- Entry Type & Form State ---
const entryType = shallowRef<"quick" | "items">(
  props.existing?.items?.length ? "items" : "quick",
);
// In GST-exclusive mode, `sale.amount` is stored as the customer-facing gross total
// (`net + gstAmount`) so till cash-up and bank balances match real cash collected.
// When editing an existing quick sale in GST-exclusive mode, show the pre-GST net amount.
const isGstExclusiveEntry = computed(
  () => Boolean(store.profile.gstRegistered) && store.profile.gstInclusive === false,
);

function resolveInitialQuickAmountCents(): number | null {
  if (!props.existing) return null;
  const shouldStripExclusiveGst =
    isGstExclusiveEntry.value && props.existing.gstIncluded && props.existing.gstAmount;
  if (shouldStripExclusiveGst) {
    return Math.max(0, props.existing.amount - (props.existing.gstAmount ?? 0));
  }
  return props.existing.amount;
}

const initialQuickAmountCents = resolveInitialQuickAmountCents();
const quickAmountText = shallowRef(
  initialQuickAmountCents !== null ? (initialQuickAmountCents / 100).toFixed(2) : "",
);
const lineItems = ref<LineRow[]>(
  props.existing?.items?.map((item) => ({
    id: item.id,
    productId: item.productId,
    title: item.title,
    qtyText: String(item.quantity),
    priceText: (item.unitPrice / 100).toFixed(2),
    unitCost: item.unitCost ?? 0,
  })) ?? [],
);

const paymentMethod = shallowRef<PaymentMethod>(
  props.existing?.paymentMethod ?? "eftpos",
);
const accountId = shallowRef<string>(
  props.existing?.accountId ??
    store.activeAccountsList.find((a) => a.kind === "digital")?.id ??
    store.activeAccountsList[0]?.id ??
    "biz-bank",
);
const category = shallowRef<string>(
  props.existing?.category ?? businessSaleCategories[0],
);
const selectedDate = shallowRef<Date | null>(
  parseIsoDate(props.existing?.date ?? today()),
);
const status = shallowRef<PaymentStatus>(props.existing?.status ?? "paid");
const customerName = shallowRef(props.existing?.customerName ?? "");
const dueDate = shallowRef<Date | null>(
  props.existing?.dueDate ? parseIsoDate(props.existing.dueDate) : null,
);
const gstIncluded = shallowRef<boolean>(
  props.existing?.gstIncluded ?? Boolean(store.profile.gstRegistered),
);
const note = shallowRef(props.existing?.note ?? "");
const cashTenderedText = shallowRef("");
const busy = shallowRef(false);
const failure = shallowRef("");

// --- Select Options & Quick-Tap Catalog ---
const entryTypeOptions = computed(() => [
  { value: "quick" as const, label: t("business.sales.quickSale") },
  { value: "items" as const, label: t("business.sales.itemizedSale") },
]);

const paymentMethodOptions = computed(() => [
  { value: "eftpos" as const, label: t("business.sales.methods.eftpos") },
  { value: "cash" as const, label: t("business.sales.methods.cash") },
  { value: "transfer" as const, label: t("business.sales.methods.transfer") },
  { value: "online" as const, label: t("business.sales.methods.online") },
  { value: "other" as const, label: t("business.sales.methods.other") },
]);

const statusOptions = computed(() => [
  { value: "paid" as const, label: t("business.sales.statusPaid") },
  { value: "pending" as const, label: t("business.sales.statusPending") },
]);

const saleCategoryOptions = computed(() =>
  businessSaleCategories.map((cat) => ({ value: cat, label: cat })),
);

const accountOptions = computed(() =>
  store.activeAccountsList.map((acc) => ({ value: acc.id, label: acc.name })),
);

const productOptions = computed(() =>
  store.products.map((p) => ({
    value: p.id,
    label: p.sellingPrice
      ? `${p.title} (${money(p.sellingPrice, "NZD")})`
      : p.title,
  })),
);

function syncAccountToPaymentMethod() {
  if (paymentMethod.value === "cash") {
    const cashAcc = store.activeAccountsList.find((a) => a.kind === "cash");
    if (cashAcc) accountId.value = cashAcc.id;
  } else if (paymentMethod.value === "transfer") {
    const bankAcc = store.activeAccountsList.find((a) => a.kind === "bank");
    if (bankAcc) accountId.value = bankAcc.id;
  } else if (paymentMethod.value === "eftpos" || paymentMethod.value === "online") {
    const digAcc = store.activeAccountsList.find((a) => a.kind === "digital");
    if (digAcc) accountId.value = digAcc.id;
  }
}

function quickTapProduct(product: Product) {
  const existingRow = lineItems.value.find((r) => r.productId === product.id);
  if (existingRow) {
    const nextQty = (Number(existingRow.qtyText) || 0) + 1;
    existingRow.qtyText = String(nextQty);
    return;
  }
  lineItems.value.push({
    id: crypto.randomUUID(),
    productId: product.id,
    title: product.title,
    qtyText: "1",
    priceText: product.sellingPrice ? (product.sellingPrice / 100).toFixed(2) : "0.00",
    unitCost: product.defaultCost ?? 0,
  });
}

function addLineItem() {
  lineItems.value.push({
    id: crypto.randomUUID(),
    title: "",
    qtyText: "1",
    priceText: "",
    unitCost: 0,
  });
}

function removeLineItem(id: string) {
  lineItems.value = lineItems.value.filter((r) => r.id !== id);
}

function onPickProduct(row: LineRow) {
  const product = store.products.find((p) => p.id === row.productId);
  if (!product) return;
  row.title = product.title;
  if (product.sellingPrice) {
    row.priceText = (product.sellingPrice / 100).toFixed(2);
  }
  row.unitCost = product.defaultCost ?? 0;
}

// --- Line Items, Totals & NZ GST Preview ---
const parsedSaleItems = computed<SaleItem[]>(() => {
  if (entryType.value !== "items") return [];
  const list: SaleItem[] = [];
  for (const row of lineItems.value) {
    const title = row.title.trim();
    const qty = Number(row.qtyText);
    if (!title || !Number.isFinite(qty) || qty <= 0) continue;
    let unitPrice = 0;
    try {
      unitPrice = parseOptionalMoney(row.priceText);
    } catch {
      unitPrice = 0;
    }
    list.push({
      id: row.id,
      ...(row.productId ? { productId: row.productId } : {}),
      title,
      unit: "each",
      quantity: qty,
      unitPrice,
      unitCost: row.unitCost,
    });
  }
  return list;
});

const computedSaleTotalCents = computed(() => {
  if (entryType.value === "items") {
    return saleItemsTotal(parsedSaleItems.value);
  }
  try {
    return parseOptionalMoney(quickAmountText.value);
  } catch {
    return 0;
  }
});

const cashChangeDueCents = computed(() => {
  if (!cashTenderedText.value.trim()) return 0;
  try {
    const tendered = parseOptionalMoney(cashTenderedText.value);
    return Math.max(0, tendered - finalChargedTotalCents.value);
  } catch {
    return 0;
  }
});

const previewGstCents = computed(() => {
  if (!store.profile.gstRegistered || !gstIncluded.value) return 0;
  return calculateGst(
    computedSaleTotalCents.value,
    store.profile.gstRatePercent ?? 15,
    store.profile.gstInclusive ?? true,
  );
});

const finalChargedTotalCents = computed(() => {
  // When prices are entered GST-exclusive, add GST on top to get the total charged to the customer.
  if (isGstExclusiveEntry.value && gstIncluded.value) {
    return computedSaleTotalCents.value + previewGstCents.value;
  }
  return computedSaleTotalCents.value;
});

// --- Submit & Stock/Sales Persistence ---
function onVisibleChange(visible: boolean) {
  if (!visible && !busy.value) emit("close");
}

async function submit() {
  if (busy.value) return;
  failure.value = "";
  busy.value = true;
  try {
    let amount = 0;
    let items: SaleItem[] | undefined;
    let costTotal: number | undefined;

    if (entryType.value === "items") {
      const validatedItems: SaleItem[] = [];
      for (let i = 0; i < lineItems.value.length; i += 1) {
        const row = lineItems.value[i];
        const title = row.title.trim();
        const isCompletelyBlank =
          !title && !row.priceText.trim() && (row.qtyText.trim() === "" || row.qtyText.trim() === "1");
        if (isCompletelyBlank) continue;
        if (!title) {
          throw new Error(`Item #${i + 1}: enter a product or item name.`);
        }
        const qty = Number(row.qtyText);
        if (!Number.isFinite(qty) || qty <= 0) {
          throw new Error(`Item #${i + 1}: enter a quantity greater than zero.`);
        }
        const unitPrice = parseOptionalMoney(row.priceText);
        validatedItems.push({
          id: row.id,
          ...(row.productId ? { productId: row.productId } : {}),
          title,
          unit: "each",
          quantity: qty,
          unitPrice,
          unitCost: row.unitCost,
        });
      }
      if (!validatedItems.length) {
        throw new Error(t("business.sales.itemsRequiredError"));
      }
      items = validatedItems;
      amount = saleItemsTotal(items);
      if (amount <= 0) {
        throw new Error(t("business.sales.amountRequiredError"));
      }
      costTotal = saleItemsCostTotal(items);
    } else {
      amount = parseMoney(quickAmountText.value);
    }

    const gstApplies = Boolean(store.profile.gstRegistered && gstIncluded.value);
    const gstAmount = gstApplies
      ? calculateGst(
          amount,
          store.profile.gstRatePercent ?? 15,
          store.profile.gstInclusive ?? true,
        )
      : 0;
    const chargedAmount =
      gstApplies && isGstExclusiveEntry.value ? amount + gstAmount : amount;

    const date = formatIsoDate(selectedDate.value) || today();
    const dueIso =
      status.value === "pending" ? formatIsoDate(dueDate.value) || undefined : undefined;

    await store.saveSale(
      {
        amount: chargedAmount,
        currency: "NZD",
        paymentMethod: paymentMethod.value,
        accountId: accountId.value,
        status: status.value,
        ...(customerName.value.trim()
          ? { customerName: customerName.value.trim() }
          : {}),
        ...(dueIso ? { dueDate: dueIso } : {}),
        ...(items ? { items } : {}),
        ...(costTotal !== undefined ? { costTotal } : {}),
        gstIncluded: gstApplies,
        gstAmount,
        category: category.value,
        date,
        note: note.value.trim(),
      },
      props.existing,
    );
    emit("close");
  } catch (reason) {
    failure.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}
</script>
