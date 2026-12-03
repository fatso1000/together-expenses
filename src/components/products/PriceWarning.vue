<template>
  <Message
    v-if="comparison"
    :severity="
      comparison.level === 'high'
        ? 'error'
        : comparison.level === 'low'
          ? 'success'
          : 'secondary'
    "
    :closable="false"
    :data-level="comparison.level"
  >
    <div class="flex items-start gap-2.5 text-xs">
      <TrendingUp v-if="comparison.level === 'high'" :size="18" class="shrink-0" />
      <TrendingDown v-else-if="comparison.level === 'low'" :size="18" class="shrink-0" />
      <Minus v-else :size="18" class="shrink-0" />
      <div>
        <strong class="block">{{ label }}</strong>
        <small class="block mt-1">
          {{ money(Math.round(comparison.amount)) }}/{{ comparison.label }} ·
          average {{ money(Math.round(comparison.average)) }}/{{ comparison.label }}
          · {{ comparison.count }} past purchases
        </small>
      </div>
    </div>
  </Message>
  <p v-else-if="product" class="text-xs text-muted m-0">
    No comparable purchases yet for this measure.
  </p>
</template>

<script setup lang="ts">
/**
 * Inline price-comparison alert showing how an item's unit price compares against historical purchases.
 * Rendered by `PurchaseItemRow.vue`, `QuickCompare.vue`, and `LivePriceCamera.vue`.
 * Connects to `comparePrice` in `src/lib/products.ts` and `money` in `src/lib/finance.ts`.
 */
import { computed } from "vue";
import { TrendingDown, TrendingUp, Minus } from "lucide-vue-next";
import Message from "primevue/message";
import type { PurchaseItem, Product, Expense } from "@/lib/types";
import { comparePrice } from "@/lib/products";
import { money } from "@/lib/finance";

const props = defineProps<{
  item: PurchaseItem | null;
  product?: Product;
  expenses: Expense[];
  excludeExpenseId?: string;
}>();

const comparison = computed(() =>
  props.item
    ? comparePrice(
        props.item,
        props.product,
        props.expenses,
        props.excludeExpenseId,
      )
    : null,
);

const label = computed(() => {
  if (!comparison.value) return "";
  if (comparison.value.level === "high")
    return `Higher price · ${Math.round(comparison.value.percent)}% above your average`;
  if (comparison.value.level === "low")
    return `Cheaper · ${Math.round(Math.abs(comparison.value.percent))}% below your average`;
  return "Typical price · within 5% of your average";
});
</script>
