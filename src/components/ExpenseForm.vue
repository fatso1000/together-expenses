<template>
  <Drawer
    v-model:visible="drawerIsOpen"
    position="bottom"
    class="expense-drawer-dialog w-full! max-w-full!"
    style="height: auto; max-height: 94dvh"
    :dismissable="!busy"
    :closeOnEscape="!busy"
    @after-hide="emit('close')"
  >
    <!-- Sticky Drawer Header -->
    <template #header>
      <div class="flex flex-wrap items-center gap-3">
        <h2 class="text-xl font-bold m-0">
          {{ expense ? t("expenses.editExpense") : t("expenses.newExpense") }}
        </h2>
        <Button
          v-if="receipt || receiptImage"
          type="button"
          size="small"
          :severity="dockOpen ? 'primary' : 'secondary'"
          :variant="dockOpen ? undefined : 'outlined'"
          rounded
          class="inline-flex items-center gap-1.5 text-xs"
          @click="toggleDock"
        >
          <FileText :size="14" />
          <span>{{ t("expenses.receiptPreview") }}</span>
          <component :is="dockOpen ? ChevronUp : ChevronDown" :size="14" />
        </Button>
      </div>
    </template>

    <template #closebutton="{ closeCallback }">
      <Button
        class="close-btn"
        variant="text"
        severity="secondary"
        rounded
        :disabled="busy"
        aria-label="Close expense drawer"
        type="button"
        @click="closeCallback"
      >
        <X :size="18" />
      </Button>
    </template>

    <!-- Scrollable Drawer Content (Drawer content has no top padding by default) -->
    <div class="pt-4">
      <div class="flex flex-col lg:grid lg:grid-cols-[minmax(460px,1.15fr)_minmax(380px,0.85fr)] gap-6 lg:gap-8 items-start">
        <!-- LEFT COLUMN: Form controls -->
        <div class="flex flex-col gap-4 min-w-0 w-full">
          <!-- Mode Tabs -->
          <SelectButton
            v-model="mode"
            :options="entryModeOptions"
            optionLabel="label"
            optionValue="value"
            :allowEmpty="false"
            aria-label="Entry method"
            fluid
          >
            <template #option="slotProps">
              <span class="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm">
                <component :is="slotProps.option.icon" :size="16" class="shrink-0" />
                <span class="truncate">{{ slotProps.option.label }}</span>
              </span>
            </template>
          </SelectButton>

          <!-- Mobile Quick Receipt Preview Dock -->
          <section
            v-if="receipt || receiptImage"
            ref="dockRef"
            class="lg:hidden rounded-xl bg-[var(--surface-card)] border border-[var(--border)] overflow-hidden"
          >
            <div class="flex items-center justify-between px-3 py-2 bg-[var(--surface-card-hover)] border-b border-[var(--border)]">
              <div class="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="small"
                  :severity="previewTab === 'transcript' ? 'primary' : 'secondary'"
                  :variant="previewTab === 'transcript' ? undefined : 'text'"
                  class="inline-flex items-center gap-1.5 text-xs"
                  @click="
                    previewTab = 'transcript';
                    dockOpen = true;
                  "
                >
                  <FileText :size="14" />
                  <span>{{ t("expenses.transcriptTab") }}</span>
                </Button>
                <Button
                  v-if="receiptImage"
                  type="button"
                  size="small"
                  :severity="previewTab === 'image' ? 'primary' : 'secondary'"
                  :variant="previewTab === 'image' ? undefined : 'text'"
                  class="inline-flex items-center gap-1.5 text-xs"
                  @click="
                    previewTab = 'image';
                    dockOpen = true;
                  "
                >
                  <ImageIcon :size="14" />
                  <span>{{ t("expenses.photoTab") }}</span>
                </Button>
              </div>
              <div class="flex items-center gap-1.5">
                <Button
                  v-if="previewTab === 'image'"
                  type="button"
                  size="small"
                  severity="secondary"
                  variant="outlined"
                  class="inline-flex items-center gap-1 text-xs"
                  @click="isZoomed = !isZoomed"
                >
                  <component :is="isZoomed ? ZoomOut : ZoomIn" :size="14" />
                  <span>{{ isZoomed ? t("expenses.zoomOut") : t("expenses.zoomIn") }}</span>
                </Button>
                <Button
                  v-if="previewTab === 'transcript'"
                  type="button"
                  size="small"
                  severity="secondary"
                  variant="outlined"
                  class="inline-flex items-center gap-1 text-xs"
                  @click="copyTranscript"
                >
                  <component :is="copySuccess ? Check : Copy" :size="14" />
                  <span>{{ copySuccess ? t("expenses.copied") : t("expenses.copy") }}</span>
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant="text"
                  class="text-xs"
                  @click="dockOpen = !dockOpen"
                >
                  {{ dockOpen ? t("common.close") : t("common.view") }}
                </Button>
              </div>
            </div>

            <div v-if="dockOpen" class="p-3 max-h-60 overflow-y-auto">
              <div
                v-if="previewTab === 'transcript'"
                class="cursor-copy"
                title="Click to copy transcript"
                @click="copyTranscript"
              >
                <pre class="m-0 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">{{
                  receipt?.text || "No transcript available."
                }}</pre>
              </div>
              <div
                v-else-if="previewTab === 'image' && receiptImage"
                class="flex justify-center"
                :class="isZoomed ? 'cursor-zoom-out overflow-auto' : 'cursor-zoom-in overflow-hidden'"
                title="Click image to zoom in/out"
                @click="isZoomed = !isZoomed"
              >
                <img
                  :src="receiptImage"
                  alt="Scanned receipt preview"
                  class="block mx-auto rounded-lg object-contain transition-transform"
                  :class="isZoomed ? 'w-[220%] max-w-none max-h-none cursor-zoom-out' : 'max-w-full max-h-52'"
                />
              </div>
            </div>
          </section>

          <!-- Receipt Reader (Scanner) on small screen when in receipt mode -->
          <div v-if="mode === 'receipt'" class="lg:hidden">
            <ReceiptReader @result="applyReceipt" />
          </div>

          <!-- Form Inputs -->
          <form id="expense-form" class="grid gap-4" @submit.prevent="submit">
            <!-- Quick Amount right at top in quick mode so Merchant + Total are immediately reachable -->
            <label
              v-if="!itemized && mode !== 'items'"
              class="flex flex-col gap-1.5 text-xs font-medium text-muted"
            >
              <span>Total · {{ form.currency }}</span>
              <InputText
                v-model="form.amount"
                class="text-3xl! font-bold! h-16! font-heading!"
                inputmode="decimal"
                placeholder="0.00"
                required
                fluid
              />
            </label>

            <div class="flex flex-col gap-1.5 text-xs font-medium text-muted">
              <label for="expense-merchant">{{ t("expenses.merchant") }}</label>
              <AutoComplete
                v-model="form.merchant"
                inputId="expense-merchant"
                :suggestions="shopSuggestions"
                :placeholder="t('shops.placeholder')"
                :inputProps="{ maxlength: 100, required: true }"
                fluid
                @complete="searchShops"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="flex flex-col gap-1.5 text-xs font-medium text-muted">
                <label for="expense-date">{{ t("expenses.date") }}</label>
                <DatePicker
                  id="expense-date"
                  inputId="expense-date"
                  v-model="selectedDate"
                  dateFormat="yy-mm-dd"
                  :maxDate="maxDate"
                  :minDate="minDate"
                  showIcon
                  iconDisplay="input"
                  fluid
                  required
                />
              </div>

              <!-- Account Selector (Global vs NZ Savings) -->
              <div class="flex flex-col gap-1.5 text-xs font-medium text-muted">
                <label for="account-select">{{ t("bulk.paidFrom") }}</label>
                <Select
                  id="account-select"
                  inputId="account-select"
                  v-model="form.accountId"
                  :options="accountOptions"
                  optionLabel="label"
                  optionValue="value"
                  :placeholder="t('bulk.paidFrom')"
                  fluid
                >
                  <template #value="slotProps">
                    <div v-if="slotProps.value" class="flex items-center gap-2">
                      <component
                        :is="slotProps.value === 'nz' ? PiggyBank : Wallet"
                        :size="16"
                        class="text-accent"
                      />
                      <span class="truncate">{{ accountLabelFor(slotProps.value) }}</span>
                    </div>
                  </template>
                  <template #option="slotProps">
                    <div class="flex items-center gap-2.5">
                      <component
                        :is="slotProps.option.value === 'nz' ? PiggyBank : Wallet"
                        :size="16"
                        class="text-accent"
                      />
                      <div class="flex flex-col">
                        <span class="font-medium">{{ slotProps.option.label }}</span>
                        <small class="text-[11px] text-muted">{{ slotProps.option.hint }}</small>
                      </div>
                    </div>
                  </template>
                </Select>
              </div>

              <!-- Business Mode Expense Classification (COGS vs Overhead & Stock Restock) -->
              <div
                v-if="store.isBusinessMode"
                class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 space-y-3"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-text">
                    {{ t("business.expenses.classification") }}
                  </span>
                  <SelectButton
                    v-model="expenseType"
                    :options="expenseTypeOptions"
                    optionLabel="label"
                    optionValue="value"
                    :allowEmpty="false"
                    size="small"
                  />
                </div>

                <div
                  v-if="mode !== 'quick'"
                  class="flex items-center gap-2.5 pt-2 border-t border-white/8"
                >
                  <Checkbox
                    v-model="affectsStock"
                    inputId="expense-restock-checkbox"
                    binary
                  />
                  <label
                    for="expense-restock-checkbox"
                    class="text-xs text-text cursor-pointer"
                  >
                    {{ t("business.expenses.restockInventory") }}
                  </label>
                </div>
              </div>
            </div>

            <!-- Category Picker with Custom Categories -->
            <fieldset class="border-0 p-0 m-0 grid gap-2.5">
              <div class="flex items-center justify-between gap-2">
                <legend class="text-xs font-semibold text-text m-0">
                  {{ t("expenses.category") }}
                </legend>
                <Button
                  type="button"
                  size="small"
                  severity="secondary"
                  variant="outlined"
                  class="inline-flex items-center gap-1"
                  @click="openCategoryManager(true)"
                >
                  <Plus :size="14" />
                  <span>{{ t("categories.newCategory") }}</span>
                </Button>
              </div>

              <Select
                id="category-select"
                inputId="category-select"
                v-model="form.category"
                :options="categoryOptions"
                optionLabel="label"
                optionValue="value"
                :placeholder="t('expenses.category')"
                fluid
              >
                <template #value="slotProps">
                  <div v-if="slotProps.value" class="flex items-center gap-2">
                    <CategoryIcon :category="slotProps.value" :size="18" />
                    <span>{{ categoryLabel(slotProps.value) }}</span>
                  </div>
                  <span v-else>{{ slotProps.placeholder }}</span>
                </template>
                <template #option="slotProps">
                  <div class="flex items-center gap-2">
                    <CategoryIcon :category="slotProps.option.value" :size="18" />
                    <span>{{ slotProps.option.label }}</span>
                  </div>
                </template>
              </Select>

              <!-- Horizontal scroll strip on mobile so category tiles don't push items/save offscreen -->
              <div class="category-options flex flex-nowrap overflow-x-auto pb-1.5 gap-2 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0">
                <Button
                  v-for="catDef in store.categoryDefinitions"
                  :key="catDef.id"
                  type="button"
                  severity="secondary"
                  variant="outlined"
                  :aria-pressed="form.category === catDef.name"
                  :style="categorySurfaceStyle(catDef.color, { selected: form.category === catDef.name })"
                  class="shrink-0! w-[78px]! sm:w-auto! flex-col! gap-1.5! py-2! px-1! min-h-[68px]! text-[11px]! text-text! transition-all!"
                  :class="form.category === catDef.name ? 'font-semibold!' : 'font-medium!'"
                  @click="form.category = catDef.name"
                >
                  <CategoryIcon :category="catDef.name" :size="20" bare />
                  <span class="truncate max-w-full">{{ categoryLabel(catDef.name) }}</span>
                </Button>
                <Button
                  type="button"
                  severity="secondary"
                  variant="outlined"
                  class="shrink-0! w-[78px]! sm:w-auto! flex-col! gap-1! py-2! px-1! min-h-[68px]! text-[11px]! border-dashed!"
                  :title="t('categories.newCategory')"
                  @click="openCategoryManager(true)"
                >
                  <Plus :size="20" />
                  <span class="truncate max-w-full">{{ t("categories.newCategory") }}</span>
                </Button>
              </div>
            </fieldset>

            <!-- Itemized Items Editor -->
            <template v-if="mode !== 'quick'">
              <ItemEditor
                v-model:items="lines"
                :products="store.products"
                :expenses="store.expenses"
                :exclude-expense-id="expense?.id"
              />

              <!-- Streamlined Receipt Discount Input -->
              <div v-if="lines.length" class="my-1">
                <label class="flex flex-col gap-1 text-xs font-medium text-muted">
                  <span>{{ t("expenses.discountFieldLabel") }}</span>
                  <InputText
                    v-model="discount"
                    inputmode="decimal"
                    placeholder="0.00"
                    fluid
                  />
                  <small class="text-[11px] text-muted">
                    {{ t("expenses.discountHint") }}
                  </small>
                </label>
              </div>
            </template>

            <!-- Itemized Total Breakdown -->
            <div
              v-if="itemized"
              class="grid gap-1.5 p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
            >
              <div v-if="discountCents() > 0" class="flex justify-between text-xs text-muted">
                <span>{{ t("expenses.itemsSubtotal") }}</span>
                <span>{{ money(linesSubtotal, form.currency) }}</span>
              </div>
              <div
                v-if="discountCents() > 0"
                class="flex justify-between text-xs font-medium text-[var(--danger-colour)]"
              >
                <span>{{ t("expenses.receiptDiscount") }}</span>
                <span>-{{ money(discountCents(), form.currency) }}</span>
              </div>
              <div class="flex items-center justify-between pt-1">
                <span class="text-sm text-text">Total</span>
                <strong class="text-xl font-bold tabular-nums font-heading">
                  {{ calculated === null ? "Check items" : money(calculated, form.currency) }}
                </strong>
              </div>
            </div>

            <!-- Receipt Review Section -->
            <div
              v-if="receipt"
              class="p-3 rounded-xl bg-[var(--pill-bg)] border border-[var(--border)] grid gap-2"
            >
              <p v-if="receiptNote" class="text-xs m-0">{{ receiptNote }}</p>
              <p v-if="receipt.amount !== null" class="text-sm m-0">
                {{ t("expenses.receiptTotal") }}
                <strong>{{ money(receipt.amount, form.currency) }}</strong>
              </p>
              <Message v-if="totalMismatch" severity="error" :closable="false">
                {{ t("expenses.itemsMismatch") }}
              </Message>
              <p v-if="!receipt.date" class="text-xs text-muted m-0">
                Date not detected — check the date above.
              </p>
              <div class="flex items-center gap-2">
                <Checkbox v-model="reviewed" binary inputId="reviewed-check" />
                <label for="reviewed-check" class="text-xs text-muted cursor-pointer">
                  {{ t("expenses.checkItemsPrompt") }}
                </label>
              </div>
            </div>

            <Accordion>
              <AccordionPanel value="notes">
                <AccordionHeader>{{ t("expenses.notes") }}</AccordionHeader>
                <AccordionContent>
                  <Textarea
                    v-model="form.note"
                    maxlength="500"
                    rows="2"
                    :aria-label="t('expenses.notes')"
                    fluid
                    class="mt-1"
                  />
                </AccordionContent>
              </AccordionPanel>
            </Accordion>

            <Message v-if="error" severity="error" :closable="false">
              {{ error }}
            </Message>
          </form>
        </div>

        <!-- RIGHT COLUMN: Receipt Photo & Transcript Stage (Desktop / Wide Screen) -->
        <Card class="card-flush hidden lg:flex flex-col sticky top-0 max-h-[calc(94dvh-120px)] w-full overflow-hidden">
          <template #content>
            <!-- When Receipt or Photo Exists -->
            <div v-if="receipt || receiptImage" class="flex flex-col h-full min-h-[500px]">
              <div class="flex items-center justify-between px-3.5 py-2.5 bg-[var(--surface-card-hover)] border-b border-[var(--border)]">
                <div class="flex items-center gap-2">
                  <Button
                    v-if="receiptImage"
                    type="button"
                    size="small"
                    :severity="previewTab === 'image' ? 'primary' : 'secondary'"
                    :variant="previewTab === 'image' ? undefined : 'text'"
                    class="inline-flex items-center gap-1.5"
                    @click="previewTab = 'image'"
                  >
                    <ImageIcon :size="15" />
                    <span>{{ t("expenses.photoTab") }}</span>
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    :severity="previewTab === 'transcript' ? 'primary' : 'secondary'"
                    :variant="previewTab === 'transcript' ? undefined : 'text'"
                    class="inline-flex items-center gap-1.5"
                    @click="previewTab = 'transcript'"
                  >
                    <FileText :size="15" />
                    <span>{{ t("expenses.transcriptTab") }}</span>
                  </Button>
                </div>

                <div class="flex items-center gap-1.5">
                  <Button
                    v-if="previewTab === 'image'"
                    type="button"
                    size="small"
                    severity="secondary"
                    variant="outlined"
                    :title="isZoomed ? t('expenses.zoomOut') : t('expenses.zoomIn')"
                    class="inline-flex items-center gap-1"
                    @click="isZoomed = !isZoomed"
                  >
                    <component :is="isZoomed ? ZoomOut : ZoomIn" :size="14" />
                    <span>{{ isZoomed ? t("expenses.zoomOut") : t("expenses.zoomIn") }}</span>
                  </Button>
                  <Button
                    v-if="previewTab === 'transcript'"
                    type="button"
                    size="small"
                    severity="secondary"
                    variant="outlined"
                    title="Copy transcript text to clipboard"
                    class="inline-flex items-center gap-1"
                    @click="copyTranscript"
                  >
                    <component :is="copySuccess ? Check : Copy" :size="14" />
                    <span>{{ copySuccess ? t("expenses.copied") : t("expenses.copy") }}</span>
                  </Button>
                </div>
              </div>

              <!-- Photo Viewer -->
              <div
                v-if="previewTab === 'image' && receiptImage"
                class="flex-1 overflow-auto p-4 flex flex-col relative bg-[var(--surface-card)] min-h-[440px]"
                :class="isZoomed ? 'cursor-zoom-out items-start justify-start' : 'cursor-zoom-in items-center justify-center'"
                title="Click photo to zoom in or out"
                @click="isZoomed = !isZoomed"
              >
                <img
                  :src="receiptImage"
                  alt="Scanned receipt photo preview"
                  class="block rounded-lg shadow-sm transition-transform"
                  :class="
                    isZoomed
                      ? 'w-[220%] max-w-none max-h-none cursor-zoom-out'
                      : 'max-w-full max-h-[calc(94dvh-220px)] object-contain'
                  "
                />
                <span class="absolute bottom-3 right-3 bg-black/70 text-white text-[11px] px-2 py-1 rounded pointer-events-none">
                  {{ isZoomed ? t("expenses.clickZoomOut") : t("expenses.clickZoomIn") }}
                </span>
              </div>

              <!-- Transcript Viewer -->
              <div
                v-else-if="previewTab === 'transcript'"
                class="flex-1 overflow-y-auto p-4 bg-[var(--surface)] cursor-copy"
                title="Click to copy transcript"
                @click="copyTranscript"
              >
                <pre class="m-0 font-mono text-xs leading-relaxed whitespace-pre-wrap">{{
                  receipt?.text || "No transcript available."
                }}</pre>
              </div>
            </div>

            <!-- When in Receipt Scan Mode on Desktop -->
            <div v-else-if="mode === 'receipt'" class="p-5 h-full overflow-y-auto">
              <ReceiptReader @result="applyReceipt" />
            </div>

            <!-- Empty Preview Prompt on Desktop -->
            <div
              v-else
              class="flex flex-col items-center justify-center text-center p-10 gap-3.5 h-full min-h-[440px]"
            >
              <div class="w-18 h-18 rounded-2xl bg-[var(--success-bg)] text-accent flex items-center justify-center">
                <ScanLine :size="38" />
              </div>
              <h3 class="text-lg font-bold m-0 text-text">
                {{ t("expenses.receiptStagePrompt") }}
              </h3>
              <p class="text-xs text-muted m-0 max-w-xs leading-relaxed">
                {{ t("expenses.receiptStageDesc") }}
              </p>
              <Button
                type="button"
                severity="secondary"
                class="inline-flex items-center gap-2 mt-1"
                @click="mode = 'receipt'"
              >
                <ScanLine :size="16" />
                <span>{{ t("expenses.scanReceiptNow") }}</span>
              </Button>
            </div>
          </template>
        </Card>
      </div>
    </div>

    <!-- Sticky Save Footer so submit is always thumb-accessible -->
    <template #footer>
      <Button
        class="primary"
        form="expense-form"
        fluid
        :disabled="busy"
        type="submit"
      >
        {{ busy ? t("common.saving") : t("common.save") }}
      </Button>
    </template>

    <!-- Inline Category Manager Bottom Drawer -->
    <Drawer
      v-model:visible="showCategoryManager"
      position="bottom"
      class="w-full! max-w-full!"
      style="height: auto; max-height: 85dvh"
    >
      <template #header>
        <h3 class="text-lg font-bold m-0">{{ t("categories.title") }}</h3>
      </template>
      <template #closebutton="{ closeCallback }">
        <Button
          type="button"
          variant="text"
          severity="secondary"
          rounded
          aria-label="Close category manager"
          @click="closeCallback"
        >
          <X :size="18" />
        </Button>
      </template>
      <CategoryManager
        :start-in-create-mode="categoryCreateMode"
        @close="showCategoryManager = false"
        @created="onCategoryCreated"
      />
    </Drawer>
  </Drawer>
</template>

<script setup lang="ts">
/**
 * Primary expense entry and edit drawer supporting Quick Amount, Itemized
 * line items, and Receipt OCR scanning with side-by-side photo/transcript preview.
 *
 * Connected to:
 * - Rendered in `App.vue` / `Dashboard.vue` / `Expenses.vue` when `store.editor` is active.
 * - Receives OCR suggestions from `ReceiptReader.vue`, edits lines via `ItemEditor.vue`,
 *   and creates custom categories via `CategoryManager.vue`.
 * - Persists expenses and optional stock restocks via `useExpenses().saveExpense` (`src/stores/expenses.ts`).
 */
import { reactive, ref, shallowRef, computed, useTemplateRef } from "vue";
import {
  X,
  Zap,
  ListPlus,
  ScanLine,
  FileText,
  Image as ImageIcon,
  Plus,
  ChevronDown,
  ChevronUp,
  Wallet,
  PiggyBank,
  ZoomIn,
  ZoomOut,
  Copy,
  Check,
} from "lucide-vue-next";
import {
  type Expense,
  type ItemInput,
  type PurchaseItem,
  type AccountId,
} from "@/lib/types";
import { useExpenses, friendlyError } from "@/stores/expenses";
import {
  parseMoney,
  signedMoney,
  today,
  money,
  parseIsoDate,
  formatIsoDate,
} from "@/lib/finance";
import { itemsTotal, validQuantity } from "@/lib/purchases";
import { findProduct, normalizeUnit } from "@/lib/products";
import { type ReceiptSuggestion } from "@/lib/receipt";
import { t, categoryLabel } from "@/lib/i18n";
import { categorySurfaceStyle } from "@/lib/category-style";
import CategoryIcon from "@/components/CategoryIcon.vue";
import ItemEditor from "@/components/ItemEditor.vue";
import ReceiptReader from "@/components/ReceiptReader.vue";
import CategoryManager from "@/components/CategoryManager.vue";
import Accordion from "primevue/accordion";
import AccordionPanel from "primevue/accordionpanel";
import AccordionHeader from "primevue/accordionheader";
import AccordionContent from "primevue/accordioncontent";
import AutoComplete, { type AutoCompleteCompleteEvent } from "primevue/autocomplete";
import Card from "primevue/card";
import InputText from "primevue/inputtext";
import Textarea from "primevue/textarea";
import Button from "primevue/button";
import Drawer from "primevue/drawer";
import DatePicker from "primevue/datepicker";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Checkbox from "primevue/checkbox";
import Message from "primevue/message";

const props = defineProps<{ expense?: Expense }>();
const emit = defineEmits<{ close: [] }>();
const store = useExpenses();
const source = props.expense ?? store.repeat;
const drawerIsOpen = ref(true);

// --- Entry Mode & Shop Autocomplete ---
function resolveInitialMode(): "quick" | "items" | "receipt" {
  if (source?.items?.length) return "items";
  if (props.expense) return "quick";
  return store.entryMode;
}

const mode = shallowRef<"quick" | "items" | "receipt">(resolveInitialMode());

const entryModeOptions = computed(() => [
  { value: "quick" as const, label: t("dashboard.quickAmount"), icon: Zap },
  { value: "items" as const, label: t("dashboard.addItems"), icon: ListPlus },
  { value: "receipt" as const, label: t("dashboard.scanReceipt"), icon: ScanLine },
]);

const shopSuggestions = ref<string[]>([]);
function searchShops(event: AutoCompleteCompleteEvent) {
  const query = event.query.trim().toLowerCase();
  shopSuggestions.value = store.shops
    .map((shop) => shop.name)
    .filter((name) => !query || name.toLowerCase().includes(query));
}

// --- Form State & Account/Category Options ---
const defaultCategoryForMode = store.isBusinessMode
  ? "Stock & Inventory"
  : "Groceries";

function resolveDefaultAccount(): AccountId {
  if (!store.isBusinessMode) return "global";
  const bankAcc = store.activeAccountsList.find((a) => a.kind === "bank");
  return (bankAcc?.id ?? store.activeAccountsList[0]?.id ?? "biz-bank") as AccountId;
}

const defaultAccountForMode = resolveDefaultAccount();

const form = reactive({
  amount: source ? (source.amount / 100).toFixed(2) : "",
  currency: "NZD" as const,
  merchant: source?.merchant ?? store.prefillShop,
  category: source?.category ?? defaultCategoryForMode,
  date: props.expense?.date ?? today(),
  note: source?.note ?? "",
  accountId: (source?.accountId ?? defaultAccountForMode) as AccountId,
});

const expenseType = shallowRef<"cogs" | "operating">(
  source?.expenseType ??
    (form.category.toLowerCase().includes("stock") ? "cogs" : "operating"),
);
const affectsStock = shallowRef<boolean>(source?.affectsStock ?? false);

const expenseTypeOptions = computed(() => [
  { value: "cogs" as const, label: t("business.expenses.typeCogs") },
  { value: "operating" as const, label: t("business.expenses.typeOperating") },
]);

const maxDate = new Date();
const minDate = new Date(2000, 0, 1);

const selectedDate = computed<Date | null>({
  get() {
    return parseIsoDate(form.date);
  },
  set(val: Date | null) {
    form.date = formatIsoDate(val);
  },
});

const categoryOptions = computed(() =>
  store.categoryDefinitions.map((catDef) => ({
    label: categoryLabel(catDef.name),
    value: catDef.name,
  })),
);

const accountOptions = computed(() => {
  if (store.isBusinessMode) {
    return store.activeAccountsList.map((acc) => ({
      value: acc.id as AccountId,
      label: acc.name,
      hint: acc.kind.toUpperCase(),
    }));
  }
  return [
    {
      value: "global" as AccountId,
      label: t("accounts.globalEveryday"),
      hint: "Everyday capital & weekly limit",
    },
    {
      value: "nz" as AccountId,
      label: t("accounts.nzSavings"),
      hint: t("accounts.salarySavings"),
    },
  ];
});

function accountLabelFor(id: AccountId): string {
  const match = accountOptions.value.find((opt) => opt.value === id);
  if (match) return match.label;
  return id === "nz" ? t("accounts.nzSavings") : t("accounts.globalEveryday");
}

const lines = ref<ItemInput[]>(
  (source?.items ?? []).map((item) => ({
    id: item.id,
    title: item.title,
    price: (item.unitPrice / 100).toFixed(2),
    quantity: String(item.quantity),
    productId: item.productId,
    unit: normalizeUnit(item.unit),
    size: String(item.size ?? 1),
    discount: item.discount ? (item.discount / 100).toFixed(2) : "",
  })),
);

const discount = shallowRef(
  source?.adjustment && source.adjustment < 0
    ? (Math.abs(source.adjustment) / 100).toFixed(2)
    : "",
);

const busy = shallowRef(false);
const error = shallowRef("");
const receipt = shallowRef<ReceiptSuggestion | null>(null);
const receiptImage = shallowRef<string>("");
const reviewed = shallowRef(false);
const receiptNote = shallowRef("");

const previewTab = shallowRef<"transcript" | "image">("image");
const dockOpen = shallowRef(false);
const isZoomed = shallowRef(false);
const copySuccess = shallowRef(false);
const dockRef = useTemplateRef<HTMLElement>("dockRef");

function toggleDock() {
  dockOpen.value = !dockOpen.value;
  if (dockOpen.value) {
    setTimeout(() => {
      dockRef.value?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }
}

const showCategoryManager = shallowRef(false);
const categoryCreateMode = shallowRef(false);

function openCategoryManager(startInCreate = false) {
  categoryCreateMode.value = startInCreate;
  showCategoryManager.value = true;
}

async function copyTranscript() {
  if (!receipt.value?.text) return;
  try {
    await navigator.clipboard.writeText(receipt.value.text);
    copySuccess.value = true;
    setTimeout(() => {
      copySuccess.value = false;
    }, 2000);
  } catch {}
}

// --- Itemized Lines & Discount Calculations ---
// Accepts "0", "0.0", or "0.00" so free/zero-priced receipt lines pass validation.
const ZERO_MONEY_RE = /^0(?:\.0{1,2})?$/;
// Supports fractional weights/quantities up to 3 decimal places (e.g. 1.250 kg).
const THREE_DECIMAL_QTY_RE = /^\d+(?:\.\d{1,3})?$/;

function readLines(): PurchaseItem[] {
  return lines.value.map((item) => {
    if (!item.title.trim()) throw new Error("Give each item a name.");
    const price = item.price.trim();
    const unitPrice = ZERO_MONEY_RE.test(price) ? 0 : parseMoney(price);
    if (!THREE_DECIMAL_QTY_RE.test(item.quantity))
      throw new Error("Quantity needs up to three decimal places.");
    const quantity = Number(item.quantity);
    if (!validQuantity(quantity))
      throw new Error("Quantity must be between 0.001 and 10,000.");
    const size = Number(item.size ?? "1");
    if (!validQuantity(size))
      throw new Error("Size needs a number from 0.001 to 10,000.");
    const itemDiscount = Math.abs(signedMoney(item.discount ?? ""));
    if (itemDiscount > Math.round(unitPrice * quantity))
      throw new Error("An item discount cannot exceed its line price.");
    const product =
      store.products.find((product) => product.id === item.productId) ??
      findProduct(store.products, item.title);
    return {
      id: item.id,
      title: item.title.trim(),
      unitPrice,
      quantity,
      size,
      unit: normalizeUnit(item.unit),
      discount: itemDiscount,
      ...(product ? { productId: product.id } : {}),
    };
  });
}

function discountCents(): number {
  try {
    const trimmed = discount.value.trim();
    if (!trimmed || ZERO_MONEY_RE.test(trimmed)) return 0;
    return Math.abs(signedMoney(trimmed));
  } catch {
    return 0;
  }
}

const linesSubtotal = computed(() => {
  try {
    return itemsTotal(readLines());
  } catch {
    return 0;
  }
});

const calculated = computed(() => {
  try {
    const subtotal = itemsTotal(readLines());
    const deduction = discountCents();
    if (deduction > subtotal) return null;
    return subtotal - deduction;
  } catch {
    return null;
  }
});

const itemized = computed(
  () => mode.value !== "quick" && lines.value.length > 0,
);

const totalMismatch = computed(
  () =>
    receipt.value?.amount != null &&
    itemized.value &&
    calculated.value !== receipt.value.amount,
);

// --- Receipt OCR Preview & Apply Flow ---
// Flow: ReceiptReader.vue (`@result`) -> applyReceipt() -> ExpenseForm draft -> store.saveExpense()
function applyReceipt(value: ReceiptSuggestion, imageUrl?: string) {
  receiptNote.value = "";
  if (value.currency === "USD") {
    if (!store.rates.rate) {
      error.value =
        "USD receipt needs an exchange rate. Reconnect and scan again.";
      return;
    }
    const rate = store.rates.rate;
    value = {
      ...value,
      currency: "NZD",
      amount: value.amount === null ? null : Math.round(value.amount / rate),
      items: value.items.map((item) => ({
        ...item,
        unitPrice: Math.round(item.unitPrice / rate),
        discount: Math.round((item.discount ?? 0) / rate),
      })),
    };
    receiptNote.value = `USD receipt converted to NZD using the ${store.rates.date} rate. Check the actual NZD amount paid.`;
  }

  receipt.value = value;
  if (imageUrl) {
    receiptImage.value = imageUrl;
    previewTab.value = "image";
  } else {
    previewTab.value = "transcript";
  }
  dockOpen.value = true;
  reviewed.value = false;

  if (value.merchant) form.merchant = value.merchant;
  if (value.date) form.date = value.date;
  if (value.category && store.allCategories.includes(value.category)) {
    form.category = value.category;
  }
  form.amount = value.amount === null ? "" : (value.amount / 100).toFixed(2);
  lines.value = value.items.map((item) => ({
    id: crypto.randomUUID(),
    title: item.title,
    price: (item.unitPrice / 100).toFixed(2),
    quantity: String(item.quantity),
    productId: item.productId,
    unit: normalizeUnit(item.unit),
    size: String(item.size ?? 1),
    discount: item.discount ? (item.discount / 100).toFixed(2) : "",
  }));
  discount.value = "";
  mode.value = value.items.length ? "items" : "quick";
}

function onCategoryCreated(categoryName: string) {
  form.category = categoryName;
  showCategoryManager.value = false;
}

// --- Validation & Submit ---
async function submit() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    if (receipt.value && !reviewed.value)
      throw new Error("Review the receipt suggestions before saving.");
    if (form.date > today())
      throw new Error("Choose today or an earlier date.");
    if (mode.value === "items" && !lines.value.length)
      throw new Error("Add an item or choose Quick amount.");

    const items = itemized.value ? readLines() : [];
    let discountAmount = 0;
    if (items.length && discount.value.trim() && !ZERO_MONEY_RE.test(discount.value.trim())) {
      discountAmount = Math.abs(signedMoney(discount.value.trim()));
    }
    const itemsSubtotal = items.length ? itemsTotal(items) : 0;

    if (items.length && discountAmount > itemsSubtotal) {
      throw new Error("Receipt discount cannot exceed the item subtotal.");
    }

    const change = items.length ? -discountAmount : 0;
    const amount = items.length
      ? itemsSubtotal + change
      : parseMoney(form.amount);

    if (amount <= 0 || amount > 999999999)
      throw new Error("Total must be greater than zero and below 10 million.");

    await store.saveExpense(
      {
        ...form,
        merchant: form.merchant.trim(),
        amount,
        items,
        adjustment: change,
        ...(store.isBusinessMode
          ? {
              expenseType: expenseType.value,
              affectsStock: Boolean(items.length && affectsStock.value),
            }
          : {}),
      },
      props.expense,
    );
    store.repeat = null;
    emit("close");
  } catch (reason) {
    error.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}
</script>
