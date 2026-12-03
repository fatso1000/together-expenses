<template>
  <Card>
    <template #content>
      <CategoryManager />
    </template>
  </Card>
</template>

<script setup lang="ts">
/**
 * Categories settings route view: hosts category creation, colors, and monthly/weekly limits.
 *
 * Connected to:
 * - Renders `src/components/CategoryManager.vue`, which writes to `src/stores/expenses.ts`.
 */
import Card from "primevue/card";
import CategoryManager from "@/components/CategoryManager.vue";
</script>
