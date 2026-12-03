<template>
  <BusinessInventoryView v-if="store.isBusinessMode" />
  <ProductCatalog v-else />
</template>

<script setup lang="ts">
/**
 * Products / Inventory route view: dispatches between Business stock management
 * and the Personal product catalog based on active workspace mode.
 *
 * Connected to:
 * - Reads `isBusinessMode` from `src/stores/expenses.ts`.
 * - Renders `BusinessInventoryView.vue` (Business) or `ProductCatalog.vue` (Personal).
 */
import ProductCatalog from "@/components/products/ProductCatalog.vue";
import BusinessInventoryView from "@/components/products/BusinessInventoryView.vue";
import { useExpenses } from "@/stores/expenses";

const store = useExpenses();
</script>
