<template>
  <Card>
    <template #content>
      <CategoryManager />
    </template>
  </Card>
</template>

<script setup lang="ts">
import Card from "primevue/card";
import CategoryManager from "@/components/CategoryManager.vue";
</script>
