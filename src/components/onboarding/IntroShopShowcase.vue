<template>
  <section
    id="shops"
    v-animateonscroll.once="{ enterClass: 'intro-reveal', threshold: [0.08] }"
    class="space-y-8 scroll-mt-24"
  >
    <div class="max-w-2xl space-y-2.5">
      <h2 class="text-2xl sm:text-4xl font-bold tracking-tight text-text m-0 leading-tight">
        {{ t("intro.showcaseTitle") }}
      </h2>
      <p class="text-sm sm:text-base text-muted m-0 leading-relaxed">
        {{ t("intro.showcaseSubtitle") }}
      </p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
      <!-- Interactive Visual Product Screen -->
      <div
        class="lg:col-span-7 rounded-2xl border border-white/12 bg-[var(--surface)] shadow-xl overflow-hidden"
        @mouseenter="isPaused = true"
        @mouseleave="isPaused = false"
      >
        <!-- Window Chrome + Interactive Mode Switcher -->
        <div
          class="px-4 sm:px-5 py-3.5 border-b border-white/8 bg-black/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full bg-white/15 shrink-0" aria-hidden="true" />
            <span class="w-2.5 h-2.5 rounded-full bg-white/15 shrink-0" aria-hidden="true" />
            <span class="w-2.5 h-2.5 rounded-full bg-accent/80 shrink-0" aria-hidden="true" />
            <span class="text-xs font-medium text-muted truncate ml-1">
              {{ activeHeaderLabel }}
            </span>
          </div>

          <SelectButton
            v-model="activeTab"
            :options="tabOptions"
            optionLabel="label"
            optionValue="value"
            :allowEmpty="false"
            size="small"
            class="self-start sm:self-auto"
          />
        </div>

        <!-- Animated Interactive Screen Body -->
        <div class="p-4 sm:p-6 min-h-[340px] sm:min-h-[360px] flex flex-col justify-between">
          <Transition name="showcase-fade" mode="out-in">
            <!-- View 1: Counter POS & Cash-Up Till -->
            <div v-if="activeTab === 'pos'" key="pos" class="space-y-5">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="rounded-xl border border-white/8 bg-[var(--surface-card)] p-3.5 space-y-1">
                  <span class="block text-[11px] text-muted">
                    {{ t("intro.showcasePosGross") }}
                  </span>
                  <strong class="block text-2xl sm:text-3xl font-bold font-heading tabular-nums text-text">
                    $1,482.50
                  </strong>
                  <span class="block text-[11px] text-muted">
                    {{ t("intro.showcasePosOrders") }}
                  </span>
                </div>

                <div class="rounded-xl border border-[var(--success-border)] bg-[var(--success-bg)]/35 p-3.5 space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] text-muted">
                      {{ t("intro.showcasePosNet") }}
                    </span>
                    <Tag :value="t('intro.showcasePosStatus')" severity="success" rounded />
                  </div>
                  <strong class="block text-2xl sm:text-3xl font-bold font-heading tabular-nums text-accent">
                    $618.40
                  </strong>
                  <span class="block text-[11px] text-muted">
                    NZ 15% GST reserved · $193.37
                  </span>
                </div>
              </div>

              <!-- Live Counter Orders Feed -->
              <div class="rounded-xl border border-white/8 bg-[var(--surface-card)] divide-y divide-white/8">
                <div
                  v-for="order in posOrders"
                  :key="order.id"
                  class="px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div class="min-w-0">
                    <strong class="block text-xs sm:text-sm font-semibold text-text truncate">
                      {{ order.items }}
                    </strong>
                    <span class="block text-[11px] text-muted">
                      {{ order.method }} · {{ order.time }}
                    </span>
                  </div>
                  <strong class="text-xs sm:text-sm font-bold font-heading tabular-nums text-text shrink-0">
                    {{ order.total }}
                  </strong>
                </div>
              </div>
            </div>

            <!-- View 2: Live Stock Ledger & Margin Guard -->
            <div v-else-if="activeTab === 'stock'" key="stock" class="space-y-4">
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2 text-text">
                  <Package :size="16" class="text-accent" />
                  <strong class="text-sm font-semibold">
                    {{ t("intro.showcaseStockHeader") }}
                  </strong>
                </div>
                <Tag :value="t('intro.showcaseStockAlert')" severity="warn" rounded />
              </div>

              <div class="space-y-3">
                <div
                  v-for="sku in stockItems"
                  :key="sku.name"
                  class="rounded-xl border border-white/8 bg-[var(--surface-card)] p-3.5 space-y-2.5"
                >
                  <div class="flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <strong class="block text-xs sm:text-sm font-semibold text-text truncate">
                        {{ sku.name }}
                      </strong>
                      <span class="block text-[11px] text-muted tabular-nums">
                        {{ sku.margin }} · {{ sku.qtyLabel }}
                      </span>
                    </div>
                    <Tag
                      :value="sku.low ? t('intro.showcaseStockLow') : t('intro.showcaseStockOk')"
                      :severity="sku.low ? 'warn' : 'success'"
                      rounded
                    />
                  </div>
                  <ProgressBar
                    :value="sku.level"
                    :showValue="false"
                    class="h-1.5!"
                    :class="sku.low ? 'pb-warn' : 'pb-success'"
                  />
                </div>
              </div>
            </div>

            <!-- View 3: NZ 15% GST & Profit Clarity -->
            <div v-else key="gst" class="space-y-5">
              <div class="flex items-center justify-between gap-3">
                <strong class="text-sm font-semibold text-text">
                  {{ t("intro.showcaseGstPeriod") }}
                </strong>
                <Tag value="IRD 15% GST" severity="info" rounded />
              </div>

              <div class="grid grid-cols-3 gap-2.5 sm:gap-3">
                <div class="rounded-xl border border-white/8 bg-[var(--surface-card)] p-3 space-y-1">
                  <span class="block text-[11px] text-muted truncate">
                    {{ t("intro.showcaseGstReserve") }}
                  </span>
                  <strong class="block text-base sm:text-xl font-bold font-heading tabular-nums text-text">
                    $3,842
                  </strong>
                </div>
                <div class="rounded-xl border border-white/8 bg-[var(--surface-card)] p-3 space-y-1">
                  <span class="block text-[11px] text-muted truncate">
                    {{ t("intro.showcaseGstExpenses") }}
                  </span>
                  <strong class="block text-base sm:text-xl font-bold font-heading tabular-nums text-text">
                    $11,290
                  </strong>
                </div>
                <div class="rounded-xl border border-[var(--success-border)] bg-[var(--success-bg)]/35 p-3 space-y-1">
                  <span class="block text-[11px] text-muted truncate">
                    {{ t("intro.showcaseGstTakeHome") }}
                  </span>
                  <strong class="block text-base sm:text-xl font-bold font-heading tabular-nums text-accent">
                    $14,328
                  </strong>
                </div>
              </div>

              <!-- Crisp Visual Weekly Sales & Profit Bar Chart (SVG) -->
              <div class="rounded-xl border border-white/8 bg-[var(--surface-card)] p-4 space-y-3">
                <div class="flex items-center justify-between text-[11px] text-muted">
                  <span>Mon – Sun · Gross vs Net</span>
                  <span class="text-accent font-semibold">+14.2% vs last week</span>
                </div>
                <svg
                  viewBox="0 0 360 96"
                  class="w-full h-24 overflow-visible"
                  role="img"
                  aria-label="Weekly sales and profit chart"
                >
                  <g v-for="(bar, idx) in weeklyBars" :key="bar.day">
                    <rect
                      :x="idx * 52 + 8"
                      :y="80 - bar.gross"
                      width="16"
                      :height="bar.gross"
                      rx="4"
                      fill="rgba(255, 255, 255, 0.14)"
                    />
                    <rect
                      :x="idx * 52 + 26"
                      :y="80 - bar.net"
                      width="16"
                      :height="bar.net"
                      rx="4"
                      fill="var(--accent)"
                    />
                    <text
                      :x="idx * 52 + 25"
                      y="94"
                      text-anchor="middle"
                      fill="var(--muted)"
                      font-size="9"
                    >
                      {{ bar.day }}
                    </text>
                  </g>
                </svg>
              </div>
            </div>
          </Transition>
        </div>
      </div>

      <!-- Right Column: Persuasive Explanations + Direct Live Demo Action -->
      <div class="lg:col-span-5 space-y-5">
        <div
          v-for="point in showcasePoints"
          :key="point.tab"
          class="rounded-2xl border p-4 sm:p-5 transition-colors duration-200 cursor-pointer"
          :class="
            activeTab === point.tab
              ? 'border-accent/60 bg-[var(--surface)]'
              : 'border-[var(--border)] bg-[var(--surface)]/55 hover:border-white/15'
          "
          @click="selectTab(point.tab)"
        >
          <div class="flex items-start gap-3.5">
            <div
              class="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5"
              :class="
                activeTab === point.tab
                  ? 'bg-[var(--success-bg)] border-[var(--success-border)] text-accent'
                  : 'bg-white/5 border-white/10 text-muted'
              "
            >
              <component :is="point.icon" :size="18" />
            </div>
            <div class="space-y-1 min-w-0">
              <h3 class="text-sm sm:text-base font-bold text-text m-0 leading-snug">
                {{ t(point.titleKey) }}
              </h3>
              <p class="text-xs sm:text-sm text-muted m-0 leading-relaxed">
                {{ t(point.bodyKey) }}
              </p>
            </div>
          </div>
        </div>

        <div class="pt-1 space-y-2">
          <Button
            type="button"
            severity="primary"
            variant="outlined"
            class="w-full sm:w-auto min-h-11 px-5 inline-flex items-center justify-center gap-2 font-semibold"
            @click="$emit('try-demo')"
          >
            <Store :size="16" />
            <span>{{ t("intro.tryLiveShopDemo") }}</span>
            <ArrowRight :size="15" />
          </Button>
          <p class="text-xs text-muted m-0">
            {{ t("intro.showcaseDemoNote") }}
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * Interactive 3-tab product showcase (Counter POS, Stock Ledger, NZ 15% GST) inside `ProductIntroLanding.vue`.
 * Auto-rotates tabs until the visitor interacts, and emits `try-demo` to launch the local NZ café sandbox.
 * Connects to `useI18n` (`src/lib/i18n.ts`) and PrimeVue `SelectButton`/`ProgressBar`/`Tag`.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import {
  ArrowRight,
  Calculator,
  Package,
  ReceiptText,
  Store,
} from "lucide-vue-next";
import Button from "primevue/button";
import ProgressBar from "primevue/progressbar";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import vAnimateonscroll from "primevue/animateonscroll";
import { useI18n } from "@/lib/i18n";

type ShowcaseTab = "pos" | "stock" | "gst";

defineEmits<{
  "try-demo": [];
}>();

const { t } = useI18n();

const activeTab = ref<ShowcaseTab>("pos");
const isPaused = ref(false);
let cycleTimer: number | null = null;

const tabOrder: readonly ShowcaseTab[] = ["pos", "stock", "gst"];

const tabOptions = computed(() => [
  { value: "pos" as const, label: t("intro.showcaseTabPos") },
  { value: "stock" as const, label: t("intro.showcaseTabStock") },
  { value: "gst" as const, label: t("intro.showcaseTabGst") },
]);

const activeHeaderLabel = computed(() => {
  if (activeTab.value === "pos") return t("intro.showcasePosHeader");
  if (activeTab.value === "stock") return t("intro.showcaseStockHeader");
  return t("intro.showcaseGstHeader");
});

const showcasePoints = [
  {
    tab: "pos" as const,
    icon: ReceiptText,
    titleKey: "intro.showcasePoint1Title",
    bodyKey: "intro.showcasePoint1Body",
  },
  {
    tab: "stock" as const,
    icon: Package,
    titleKey: "intro.showcasePoint2Title",
    bodyKey: "intro.showcasePoint2Body",
  },
  {
    tab: "gst" as const,
    icon: Calculator,
    titleKey: "intro.showcasePoint3Title",
    bodyKey: "intro.showcasePoint3Body",
  },
] as const;

const posOrders = [
  { id: "1", items: "2× Flat White · 1× Cheese Scone", method: "EFTPOS", time: "09:14", total: "$18.50" },
  { id: "2", items: "1× Almond Croissant · 1× Oat Latte", method: "Cash", time: "09:11", total: "$13.20" },
  { id: "3", items: "1× Allpress 250g Retail Bag", method: "EFTPOS", time: "09:06", total: "$19.00" },
] as const;

const stockItems = [
  { name: "Allpress Espresso Beans (1kg)", margin: "68% margin", qtyLabel: "14 bags left", level: 74, low: false },
  { name: "Otis Oat Milk (1L)", margin: "61% margin", qtyLabel: "4 cartons left", level: 22, low: true },
  { name: "Sourdough Country Loaf", margin: "54% margin", qtyLabel: "11 loaves left", level: 62, low: false },
] as const;

const weeklyBars = [
  { day: "Mon", gross: 46, net: 26 },
  { day: "Tue", gross: 52, net: 31 },
  { day: "Wed", gross: 58, net: 34 },
  { day: "Thu", gross: 62, net: 38 },
  { day: "Fri", gross: 74, net: 46 },
  { day: "Sat", gross: 78, net: 50 },
  { day: "Sun", gross: 66, net: 41 },
] as const;

function selectTab(tab: ShowcaseTab) {
  activeTab.value = tab;
  isPaused.value = true;
}

onMounted(() => {
  if (typeof window === "undefined") return;
  cycleTimer = window.setInterval(() => {
    if (isPaused.value) return;
    const nextIndex = (tabOrder.indexOf(activeTab.value) + 1) % tabOrder.length;
    activeTab.value = tabOrder[nextIndex];
  }, 5500);
});

onBeforeUnmount(() => {
  if (cycleTimer !== null) {
    window.clearInterval(cycleTimer);
    cycleTimer = null;
  }
});
</script>

<style scoped>
.showcase-fade-enter-active,
.showcase-fade-leave-active {
  transition:
    opacity 220ms ease,
    transform 220ms ease;
}

.showcase-fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.showcase-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.intro-reveal {
  animation: intro-fade-up 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes intro-fade-up {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  [data-pd-animateonscroll] {
    opacity: 1 !important;
  }
}
</style>
