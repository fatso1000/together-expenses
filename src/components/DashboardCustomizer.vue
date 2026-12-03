<template>
  <Drawer
    v-model:visible="ui.customizerOpen"
    position="right"
    class="w-full! sm:w-[500px]! max-w-full!"
    :aria-label="t('customizer.title')"
  >
    <template #header>
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] border border-[var(--success-border)] text-accent flex items-center justify-center shrink-0">
          <SlidersHorizontal :size="18" />
        </div>
        <div class="min-w-0">
          <h3 class="text-base sm:text-lg font-bold text-text m-0 truncate">
            {{ t("customizer.title") }}
          </h3>
          <p class="text-xs text-muted m-0 truncate">
            {{ t("customizer.subtitle") }}
          </p>
        </div>
      </div>
    </template>

    <div class="space-y-5 pt-2 pb-6">
      <!-- Tab Switcher -->
      <SelectButton
        v-model="ui.customizerTab"
        :options="customizerTabOptions"
        optionLabel="label"
        optionValue="value"
        :allowEmpty="false"
        fluid
      >
        <template #option="slotProps">
          <span class="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm">
            <component :is="slotProps.option.icon" :size="15" class="shrink-0" />
            <span>{{ slotProps.option.label }}</span>
          </span>
        </template>
      </SelectButton>

      <!-- TAB 1: Homepage Drag & Drop Simulator -->
      <div v-if="ui.customizerTab === 'layout'" class="space-y-4">
        <p class="text-xs text-muted m-0 leading-relaxed">
          {{ t("customizer.layoutHint") }}
        </p>

        <!-- Simulated Homepage Frame with Live Background Preview -->
        <div
          class="rounded-2xl border border-white/15 p-3 sm:p-3.5 shadow-lg space-y-2.5 overflow-hidden"
          :style="previewBackgroundStyle"
          :aria-label="t('customizer.simulatorLabel')"
        >
          <!-- Mini simulated browser/app top bar -->
          <div class="flex items-center justify-between px-2 py-1.5 rounded-xl bg-black/45 border border-white/10">
            <div class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-white/30" />
              <span class="w-2 h-2 rounded-full bg-white/20" />
              <span class="text-[11px] font-semibold text-text/90 ml-1">{{ t("nav.overview") }}</span>
            </div>
            <Tag
              :value="`${ui.visibleWidgets.length} ${t('customizer.activeCount')}`"
              severity="success"
              class="text-[10px]!"
            />
          </div>

          <!-- Draggable Widget Stack -->
          <div class="space-y-2">
            <div
              v-for="(widgetId, idx) in ui.visibleWidgets"
              :key="widgetId"
              draggable="true"
              class="rounded-xl border p-2.5 transition-all duration-150 select-none cursor-grab active:cursor-grabbing"
              :class="
                dragOverId === widgetId
                  ? 'border-accent bg-[var(--success-bg)]/50 ring-1 ring-accent/50'
                  : draggingId === widgetId
                    ? 'opacity-45 border-white/20 bg-black/50'
                    : 'border-white/12 bg-black/55 hover:border-white/25'
              "
              @dragstart="onDragStart(widgetId, $event)"
              @dragover.prevent="onDragOver(widgetId)"
              @dragleave="onDragLeave(widgetId)"
              @drop.prevent="onDrop(widgetId)"
              @dragend="onDragEnd"
            >
              <div class="flex items-center gap-2">
                <GripVertical :size="16" class="text-muted shrink-0" />
                <div class="flex-1 min-w-0">
                  <span class="block text-xs font-bold text-text truncate">
                    {{ t(metaFor(widgetId).labelKey) }}
                  </span>
                  <span class="block text-[11px] text-muted truncate">
                    {{ t(metaFor(widgetId).descKey) }}
                  </span>
                </div>

                <!-- Keyboard / Touch Accessible Reorder + Remove Controls -->
                <div class="flex items-center gap-0.5 shrink-0">
                  <Button
                    type="button"
                    variant="text"
                    severity="secondary"
                    rounded
                    size="small"
                    :disabled="idx === 0"
                    :aria-label="t('customizer.moveUp')"
                    :title="t('customizer.moveUp')"
                    class="w-7! h-7! p-0!"
                    @click="ui.moveVisibleWidget(widgetId, -1)"
                  >
                    <ArrowUp :size="13" />
                  </Button>
                  <Button
                    type="button"
                    variant="text"
                    severity="secondary"
                    rounded
                    size="small"
                    :disabled="idx === ui.visibleWidgets.length - 1"
                    :aria-label="t('customizer.moveDown')"
                    :title="t('customizer.moveDown')"
                    class="w-7! h-7! p-0!"
                    @click="ui.moveVisibleWidget(widgetId, 1)"
                  >
                    <ArrowDown :size="13" />
                  </Button>
                  <Button
                    type="button"
                    variant="text"
                    severity="danger"
                    rounded
                    size="small"
                    :disabled="ui.visibleWidgets.length <= 1"
                    :aria-label="t('customizer.removeWidget')"
                    :title="t('customizer.removeWidget')"
                    class="w-7! h-7! p-0!"
                    @click="ui.hideWidget(widgetId)"
                  >
                    <X :size="14" />
                  </Button>
                </div>
              </div>

              <!-- Miniature Visual Wireframe simulating the actual homepage block -->
              <div class="mt-2 pt-2 border-t border-white/8 pointer-events-none">
                <div v-if="metaFor(widgetId).previewType === 'actions'" class="grid grid-cols-3 gap-1.5">
                  <div class="h-6 rounded-lg bg-white/8 border border-white/10" />
                  <div class="h-6 rounded-lg bg-white/8 border border-white/10" />
                  <div class="h-6 rounded-lg bg-accent/30 border border-accent/40" />
                </div>
                <div v-else-if="metaFor(widgetId).previewType === 'gauge'" class="space-y-1.5">
                  <div class="flex justify-between">
                    <span class="h-2 w-16 rounded bg-white/15" />
                    <span class="h-2 w-10 rounded bg-accent/40" />
                  </div>
                  <div class="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                    <div class="h-full w-3/5 rounded-full bg-accent/80" />
                  </div>
                </div>
                <div v-else-if="metaFor(widgetId).previewType === 'accounts'" class="grid grid-cols-2 gap-1.5">
                  <div class="h-7 rounded-lg bg-white/6 border border-white/10 p-1.5 flex items-center justify-between">
                    <span class="h-1.5 w-8 rounded bg-white/20" />
                    <span class="h-2 w-10 rounded bg-white/35" />
                  </div>
                  <div class="h-7 rounded-lg bg-[var(--success-bg)]/50 border border-[var(--success-border)] p-1.5 flex items-center justify-between">
                    <span class="h-1.5 w-8 rounded bg-accent/40" />
                    <span class="h-2 w-10 rounded bg-accent/70" />
                  </div>
                </div>
                <div v-else-if="metaFor(widgetId).previewType === 'kpis'" class="grid grid-cols-3 gap-1.5">
                  <div class="h-7 rounded-lg bg-accent/25 border border-accent/35" />
                  <div class="h-7 rounded-lg bg-white/6 border border-white/10" />
                  <div class="h-7 rounded-lg bg-white/6 border border-white/10" />
                </div>
                <div v-else-if="metaFor(widgetId).previewType === 'bars'" class="flex items-end gap-1.5 h-7 px-1">
                  <span class="flex-1 h-3 rounded-t bg-accent/55" />
                  <span class="flex-1 h-5 rounded-t bg-accent/80" />
                  <span class="flex-1 h-4 rounded-t bg-accent/55" />
                  <span class="flex-1 h-6 rounded-t bg-accent/80" />
                </div>
                <div v-else class="space-y-1">
                  <div class="h-2 w-2/3 rounded bg-white/15" />
                  <div class="h-2 w-1/2 rounded bg-white/10" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Removed Widgets Tray -->
        <div
          v-if="ui.removedWidgets.length"
          class="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-card)]/60 p-3.5 space-y-2.5"
        >
          <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("customizer.removedTitle") }} ({{ ui.removedWidgets.length }})
          </span>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="widgetId in ui.removedWidgets"
              :key="widgetId"
              type="button"
              size="small"
              severity="secondary"
              variant="outlined"
              class="inline-flex items-center gap-1.5 text-xs!"
              @click="ui.restoreWidget(widgetId)"
            >
              <Plus :size="14" class="text-accent" />
              <span>{{ t(metaFor(widgetId).labelKey) }}</span>
            </Button>
          </div>
        </div>
      </div>

      <!-- TAB 2: Background Gradient Presets & Custom Studio -->
      <div v-else class="space-y-5">
        <p class="text-xs text-muted m-0 leading-relaxed">
          {{ t("customizer.backgroundHint") }}
        </p>

        <!-- Pre-created Gradient Options -->
        <div class="space-y-2.5">
          <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("customizer.presetGradients") }}
          </span>
          <div class="grid grid-cols-2 gap-2.5">
            <Button
              v-for="preset in BACKGROUND_PRESETS"
              :key="preset.id"
              type="button"
              variant="text"
              severity="secondary"
              :aria-pressed="ui.backgroundPreset === preset.id"
              class="flex! flex-col! items-stretch! gap-2! p-2.5! rounded-2xl! border! text-left! transition-all! duration-150! w-full!"
              :class="
                ui.backgroundPreset === preset.id
                  ? 'border-accent! bg-[var(--success-bg)]/35! ring-1! ring-accent/40!'
                  : 'border-[var(--border)]! bg-[var(--surface-card)]! hover:border-white/25!'
              "
              @click="ui.setBackgroundPreset(preset.id)"
            >
              <div
                class="h-14 w-full rounded-xl border border-white/12 relative overflow-hidden"
                :style="{ background: preset.swatchGradient }"
              >
                <span
                  v-if="ui.backgroundPreset === preset.id"
                  class="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-accent text-[var(--on-accent)] flex items-center justify-center shadow"
                >
                  <Check :size="12" />
                </span>
              </div>
              <div class="space-y-0.5 px-0.5">
                <span class="block text-xs font-bold text-text truncate">{{ preset.name }}</span>
                <span class="block text-[11px] text-muted font-normal leading-tight line-clamp-1">
                  {{ preset.subtitle }}
                </span>
              </div>
            </Button>
          </div>
        </div>

        <!-- Custom Gradient Builder -->
        <Card class="card-inner">
          <template #content>
            <div class="space-y-4">
              <div class="flex items-center justify-between gap-2">
                <div class="space-y-0.5">
                  <h4 class="text-sm font-bold text-text m-0">
                    {{ t("customizer.customGradientTitle") }}
                  </h4>
                  <p class="text-xs text-muted m-0">
                    {{ t("customizer.customGradientDesc") }}
                  </p>
                </div>
                <Tag
                  v-if="ui.backgroundPreset === 'custom'"
                  :value="t('aiSettings.statusActive')"
                  severity="success"
                />
              </div>

              <!-- Live Custom Swatch Preview -->
              <div
                class="h-16 w-full rounded-xl border border-white/15"
                :style="customSwatchStyle"
              />

              <div class="grid grid-cols-3 gap-3">
                <div class="flex flex-col gap-1.5">
                  <span class="text-[11px] font-semibold text-muted">{{ t("customizer.startColor") }}</span>
                  <div class="flex items-center gap-2">
                    <ColorPicker v-model="customStartHex" format="hex" />
                    <span class="text-[11px] font-mono text-text uppercase">{{ ui.customGradient.startColor }}</span>
                  </div>
                </div>

                <div class="flex flex-col gap-1.5">
                  <span class="text-[11px] font-semibold text-muted">{{ t("customizer.endColor") }}</span>
                  <div class="flex items-center gap-2">
                    <ColorPicker v-model="customEndHex" format="hex" />
                    <span class="text-[11px] font-mono text-text uppercase">{{ ui.customGradient.endColor }}</span>
                  </div>
                </div>

                <div class="flex flex-col gap-1.5">
                  <span class="text-[11px] font-semibold text-muted">{{ t("customizer.accentGlow") }}</span>
                  <div class="flex items-center gap-2">
                    <ColorPicker v-model="customGlowHex" format="hex" />
                    <span class="text-[11px] font-mono text-text uppercase">{{ ui.customGradient.glowColor }}</span>
                  </div>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div class="flex flex-col gap-1.5">
                  <label for="custom-grad-direction" class="text-[11px] font-semibold text-muted">
                    {{ t("customizer.gradientDirection") }}
                  </label>
                  <Select
                    v-model="customDirection"
                    inputId="custom-grad-direction"
                    :options="directionOptions"
                    optionLabel="label"
                    optionValue="value"
                    fluid
                  />
                </div>

                <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] self-end min-h-[42px]">
                  <label for="custom-grad-grain" class="text-xs font-medium text-text cursor-pointer">
                    {{ t("customizer.subtleGrain") }}
                  </label>
                  <ToggleSwitch v-model="customGrain" inputId="custom-grad-grain" />
                </div>
              </div>
            </div>
          </template>
        </Card>
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
        <Button
          type="button"
          severity="secondary"
          variant="text"
          size="small"
          class="inline-flex items-center gap-1.5"
          @click="handleReset"
        >
          <RotateCcw :size="14" />
          <span>
            {{
              ui.customizerTab === "layout"
                ? t("customizer.resetLayout")
                : t("customizer.resetBackground")
            }}
          </span>
        </Button>

        <Button
          type="button"
          severity="primary"
          size="small"
          @click="ui.closeCustomizer()"
        >
          {{ t("customizer.done") }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>

<script setup lang="ts">
/**
 * Slide-over studio for reordering/hiding dashboard widgets via drag-and-drop
 * or buttons, and configuring preset or custom background gradients.
 *
 * Connected to:
 * - Rendered globally in `App.vue` and toggled from `Dashboard.vue` / `Sidebar`.
 * - Reads and persists layout + theme state via `useUiPreferences` (`src/stores/ui-preferences.ts`) and `src/lib/dashboard-layout.ts`.
 */
import { computed, shallowRef } from "vue";
import {
  SlidersHorizontal,
  LayoutGrid,
  Palette,
  GripVertical,
  ArrowUp,
  ArrowDown,
  X,
  Plus,
  Check,
  RotateCcw,
} from "lucide-vue-next";
import Drawer from "primevue/drawer";
import Button from "primevue/button";
import Card from "primevue/card";
import Tag from "primevue/tag";
import ColorPicker from "primevue/colorpicker";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import ToggleSwitch from "primevue/toggleswitch";
import { useUiPreferences } from "@/stores/ui-preferences";
import {
  BACKGROUND_PRESETS,
  DASHBOARD_WIDGETS,
  BUSINESS_DASHBOARD_WIDGETS,
  buildAppBackgroundStyle,
  type DashboardWidgetId,
  type DashboardWidgetMeta,
  type GradientDirection,
} from "@/lib/dashboard-layout";
import { t } from "@/lib/i18n";

const ui = useUiPreferences();

// --- Drag & Drop Layout Simulator ---
const customizerTabOptions = computed(() => [
  { value: "layout" as const, label: t("customizer.layoutTab"), icon: LayoutGrid },
  { value: "background" as const, label: t("customizer.backgroundTab"), icon: Palette },
]);

const GRAIN_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23grain)' opacity='0.075'/%3E%3C/svg%3E";

const draggingId = shallowRef<DashboardWidgetId | null>(null);
const dragOverId = shallowRef<DashboardWidgetId | null>(null);

function metaFor(id: DashboardWidgetId): DashboardWidgetMeta {
  return (
    ui.activeWidgetsMeta.find((w) => w.id === id) ??
    DASHBOARD_WIDGETS.find((w) => w.id === id) ??
    BUSINESS_DASHBOARD_WIDGETS.find((w) => w.id === id) ??
    ui.activeWidgetsMeta[0]
  );
}

function onDragStart(widgetId: DashboardWidgetId, event: DragEvent) {
  draggingId.value = widgetId;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", widgetId);
  }
}

function onDragOver(widgetId: DashboardWidgetId) {
  if (draggingId.value && draggingId.value !== widgetId) {
    dragOverId.value = widgetId;
  }
}

function onDragLeave(widgetId: DashboardWidgetId) {
  if (dragOverId.value === widgetId) {
    dragOverId.value = null;
  }
}

function onDrop(targetId: DashboardWidgetId) {
  if (draggingId.value && draggingId.value !== targetId) {
    ui.reorderWidgets(draggingId.value, targetId);
  }
  draggingId.value = null;
  dragOverId.value = null;
}

function onDragEnd() {
  draggingId.value = null;
  dragOverId.value = null;
}

// --- Background Presets & Custom Gradient Studio ---
const previewBackgroundStyle = computed(() =>
  buildAppBackgroundStyle(ui.backgroundPreset, ui.customGradient, GRAIN_URI),
);

const customSwatchStyle = computed(() =>
  buildAppBackgroundStyle("custom", ui.customGradient, GRAIN_URI),
);

function ensureHexPrefix(val: string): string {
  const trimmed = val.trim();
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

const customStartHex = computed<string>({
  get: () => ui.customGradient.startColor.replace(/^#/, ""),
  set: (val) => ui.updateCustomGradient({ startColor: ensureHexPrefix(val) }),
});

const customEndHex = computed<string>({
  get: () => ui.customGradient.endColor.replace(/^#/, ""),
  set: (val) => ui.updateCustomGradient({ endColor: ensureHexPrefix(val) }),
});

const customGlowHex = computed<string>({
  get: () => ui.customGradient.glowColor.replace(/^#/, ""),
  set: (val) => ui.updateCustomGradient({ glowColor: ensureHexPrefix(val) }),
});

const customDirection = computed<GradientDirection>({
  get: () => ui.customGradient.direction,
  set: (val) => ui.updateCustomGradient({ direction: val }),
});

const customGrain = computed<boolean>({
  get: () => ui.customGradient.grain,
  set: (val) => ui.updateCustomGradient({ grain: val }),
});

const directionOptions = computed(() => [
  { label: t("customizer.dirDiagonal"), value: "135deg" },
  { label: t("customizer.dirVertical"), value: "180deg" },
  { label: t("customizer.dirUpward"), value: "45deg" },
  { label: t("customizer.dirRadial"), value: "radial" },
]);

// --- Reset & Actions ---
function handleReset() {
  if (ui.customizerTab === "layout") {
    ui.resetLayout();
  } else {
    ui.resetBackground();
  }
}
</script>
