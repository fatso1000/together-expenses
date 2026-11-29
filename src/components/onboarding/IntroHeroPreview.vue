<template>
  <aside
    class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-lg space-y-5"
    aria-label="Product interface preview"
  >
    <!-- Header row -->
    <div class="flex items-start justify-between gap-3 pb-4 border-b border-white/8">
      <div class="space-y-1">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("intro.previewEyebrow") }}
        </span>
        <strong class="block text-3xl sm:text-4xl font-bold font-heading tabular-nums tracking-tight text-text">
          $418.40
        </strong>
        <span class="block text-xs text-muted tabular-nums">
          {{ t("intro.previewAllowance") }}
        </span>
      </div>

      <div class="text-right space-y-0.5 shrink-0">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
          {{ t("intro.previewCycleLabel") }}
        </span>
        <strong class="block text-sm font-semibold tabular-nums text-accent">
          {{ t("intro.previewCycleValue") }}
        </strong>
      </div>
    </div>

    <!-- Weekly pacing bar -->
    <div class="space-y-2">
      <div class="flex items-center justify-between text-xs tabular-nums">
        <span class="text-muted">{{ t("intro.previewWeeklyBudget") }}</span>
        <strong class="font-semibold text-text">$231.60 / $650.00</strong>
      </div>
      <ProgressBar :value="36" :showValue="false" class="h-2!" />
    </div>

    <!-- Recent entries list -->
    <div class="space-y-2">
      <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
        {{ t("intro.previewRecentLabel") }}
      </span>
      <div class="divide-y divide-white/8 rounded-xl border border-[var(--border)] bg-[var(--surface-card)]">
        <div
          v-for="row in previewEntries"
          :key="row.id"
          class="flex items-center justify-between gap-3 px-3.5 py-2.5"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="w-2 h-2 rounded-full shrink-0"
              :style="{ backgroundColor: row.color }"
              aria-hidden="true"
            />
            <div class="min-w-0">
              <strong class="block text-xs font-semibold text-text truncate">
                {{ row.merchant }}
              </strong>
              <span class="block text-[11px] text-muted truncate">
                {{ t(row.metaKey) }}
              </span>
            </div>
          </div>
          <strong class="text-xs font-semibold font-heading tabular-nums text-text shrink-0">
            {{ row.amount }}
          </strong>
        </div>
      </div>
    </div>

    <!-- AI Advisor note -->
    <div class="rounded-xl border border-[var(--success-border)] bg-[var(--success-bg)]/50 p-3.5 flex items-start gap-3">
      <div class="w-8 h-8 rounded-lg bg-black/25 border border-white/10 text-accent flex items-center justify-center shrink-0">
        <Sparkles :size="15" />
      </div>
      <div class="space-y-0.5 min-w-0">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-accent">
          {{ t("intro.previewAiLabel") }}
        </span>
        <p class="text-xs text-text m-0 leading-relaxed">
          {{ t("intro.previewAiInsight") }}
        </p>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { Sparkles } from "lucide-vue-next";
import ProgressBar from "primevue/progressbar";
import { useI18n } from "@/lib/i18n";

const { t } = useI18n();

const previewEntries = [
  {
    id: "groceries",
    merchant: "PAK'nSAVE",
    metaKey: "intro.previewRow1Meta",
    amount: "$84.20",
    color: "#87ae69",
  },
  {
    id: "fuel",
    merchant: "Z Energy",
    metaKey: "intro.previewRow2Meta",
    amount: "$62.40",
    color: "#6b8caf",
  },
  {
    id: "bills",
    merchant: "Mercury Power",
    metaKey: "intro.previewRow3Meta",
    amount: "$85.00",
    color: "#b49c4c",
  },
] as const;
</script>
