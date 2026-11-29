<template>
  <BusinessInventoryView v-if="store.isBusinessMode" />
  <ProductCatalog v-else />
</template>

<script setup lang="ts">
import ProductCatalog from "@/components/products/ProductCatalog.vue";
import BusinessInventoryView from "@/components/products/BusinessInventoryView.vue";
import { useExpenses } from "@/stores/expenses";

const store = useExpenses();
</script>
