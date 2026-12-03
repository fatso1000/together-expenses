/**
 * Visual UI preferences store: manages per-mode (`personal` vs `business`) dashboard
 * widget order/visibility, background preset/custom gradient theme, and customizer drawer state.
 *
 * Persistence: `localStorage` only (`expenses-ui-preferences-v1`); visual layout stays per-device.
 * Connected to:
 * - `Dashboard.vue`, `BusinessDashboardWidgets.vue`, `DashboardCustomizer.vue`, `Settings.vue`, and `App.vue`.
 * - `src/stores/expenses.ts` syncs `activeMode` via `setMode()`, and `src/lib/dashboard-layout.ts` normalizes IDs.
 */
import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";
import type { AppMode } from "@/lib/types";
import {
  BACKGROUND_PRESETS,
  DEFAULT_CUSTOM_GRADIENT,
  DEFAULT_DASHBOARD_ORDER,
  DEFAULT_BUSINESS_DASHBOARD_ORDER,
  getDashboardWidgetsForMode,
  getDefaultOrderForMode,
  moveWidgetByStep,
  normalizeDashboardOrder,
  normalizeHexColor,
  normalizeHiddenWidgets,
  reorderWidgetList,
  type BackgroundPresetId,
  type CustomGradientConfig,
  type DashboardWidgetId,
  type GradientDirection,
} from "@/lib/dashboard-layout";

export const UI_PREFERENCES_STORAGE_KEY = "expenses-ui-preferences-v1";

interface ModeLayoutPreferences {
  widgetOrder: DashboardWidgetId[];
  hiddenWidgets: DashboardWidgetId[];
}

interface PersistedUiPreferences {
  widgetOrder: DashboardWidgetId[];
  hiddenWidgets: DashboardWidgetId[];
  businessWidgetOrder?: DashboardWidgetId[];
  businessHiddenWidgets?: DashboardWidgetId[];
  backgroundPreset: BackgroundPresetId;
  customGradient: CustomGradientConfig;
}

const VALID_PRESETS = new Set<string>([
  ...BACKGROUND_PRESETS.map((p) => p.id),
  "custom",
]);
const VALID_DIRECTIONS = new Set<string>(["135deg", "180deg", "45deg", "radial"]);

// --- LocalStorage Hydration ---
function readPersistedPreferences(): {
  personal: ModeLayoutPreferences;
  business: ModeLayoutPreferences;
  backgroundPreset: BackgroundPresetId;
  customGradient: CustomGradientConfig;
} {
  const defaults = {
    personal: {
      widgetOrder: [...DEFAULT_DASHBOARD_ORDER],
      hiddenWidgets: [] as DashboardWidgetId[],
    },
    business: {
      widgetOrder: [...DEFAULT_BUSINESS_DASHBOARD_ORDER],
      hiddenWidgets: [] as DashboardWidgetId[],
    },
    backgroundPreset: "emerald-forest" as BackgroundPresetId,
    customGradient: { ...DEFAULT_CUSTOM_GRADIENT },
  };

  try {
    if (typeof localStorage === "undefined") return defaults;
    const raw = localStorage.getItem(UI_PREFERENCES_STORAGE_KEY);
    if (!raw) return defaults;

    const parsed = JSON.parse(raw) as Partial<PersistedUiPreferences>;
    const custom = parsed.customGradient;
    const resolvedPreset =
      typeof parsed.backgroundPreset === "string" &&
      VALID_PRESETS.has(parsed.backgroundPreset)
        ? (parsed.backgroundPreset as BackgroundPresetId)
        : defaults.backgroundPreset;
    const resolvedDirection =
      typeof custom?.direction === "string" &&
      VALID_DIRECTIONS.has(custom.direction)
        ? (custom.direction as GradientDirection)
        : DEFAULT_CUSTOM_GRADIENT.direction;
    const resolvedGrain =
      typeof custom?.grain === "boolean"
        ? custom.grain
        : DEFAULT_CUSTOM_GRADIENT.grain;

    return {
      personal: {
        widgetOrder: normalizeDashboardOrder(parsed.widgetOrder, "personal"),
        hiddenWidgets: normalizeHiddenWidgets(parsed.hiddenWidgets, "personal"),
      },
      business: {
        widgetOrder: normalizeDashboardOrder(
          parsed.businessWidgetOrder,
          "business",
        ),
        hiddenWidgets: normalizeHiddenWidgets(
          parsed.businessHiddenWidgets,
          "business",
        ),
      },
      backgroundPreset: resolvedPreset,
      customGradient: {
        startColor: normalizeHexColor(
          custom?.startColor ?? "",
          DEFAULT_CUSTOM_GRADIENT.startColor,
        ),
        endColor: normalizeHexColor(
          custom?.endColor ?? "",
          DEFAULT_CUSTOM_GRADIENT.endColor,
        ),
        glowColor: normalizeHexColor(
          custom?.glowColor ?? "",
          DEFAULT_CUSTOM_GRADIENT.glowColor,
        ),
        direction: resolvedDirection,
        grain: resolvedGrain,
      },
    };
  } catch {
    return defaults;
  }
}

export const useUiPreferences = defineStore("ui-preferences", () => {
  const initial = readPersistedPreferences();

  // --- Reactive Layout & Theme State ---
  const activeMode = shallowRef<AppMode>("personal");
  const personalOrder = ref<DashboardWidgetId[]>(initial.personal.widgetOrder);
  const personalHidden = ref<DashboardWidgetId[]>(initial.personal.hiddenWidgets);
  const businessOrder = ref<DashboardWidgetId[]>(initial.business.widgetOrder);
  const businessHidden = ref<DashboardWidgetId[]>(initial.business.hiddenWidgets);

  const backgroundPreset = shallowRef<BackgroundPresetId>(initial.backgroundPreset);
  const customGradient = ref<CustomGradientConfig>(initial.customGradient);

  const customizerOpen = shallowRef(false);
  const customizerTab = shallowRef<"layout" | "background">("layout");

  // --- Mode-Scoped Layout Computed Proxies ---
  const widgetOrder = computed<DashboardWidgetId[]>({
    get: () =>
      activeMode.value === "business" ? businessOrder.value : personalOrder.value,
    set: (next) => {
      if (activeMode.value === "business") {
        businessOrder.value = next;
      } else {
        personalOrder.value = next;
      }
    },
  });

  const hiddenWidgets = computed<DashboardWidgetId[]>({
    get: () =>
      activeMode.value === "business"
        ? businessHidden.value
        : personalHidden.value,
    set: (next) => {
      if (activeMode.value === "business") {
        businessHidden.value = next;
      } else {
        personalHidden.value = next;
      }
    },
  });

  const activeWidgetsMeta = computed(() =>
    getDashboardWidgetsForMode(activeMode.value),
  );

  const visibleWidgets = computed<DashboardWidgetId[]>(() =>
    widgetOrder.value.filter((id) => !hiddenWidgets.value.includes(id)),
  );

  const removedWidgets = computed<DashboardWidgetId[]>(() =>
    widgetOrder.value.filter((id) => hiddenWidgets.value.includes(id)),
  );

  const activePresetMeta = computed(() =>
    BACKGROUND_PRESETS.find((p) => p.id === backgroundPreset.value) ?? null,
  );

  // --- Persistence & Customizer Drawer Actions ---
  function setMode(mode: AppMode) {
    activeMode.value = mode;
  }

  function persist() {
    try {
      if (typeof localStorage === "undefined") return;
      const payload: PersistedUiPreferences = {
        widgetOrder: personalOrder.value,
        hiddenWidgets: personalHidden.value,
        businessWidgetOrder: businessOrder.value,
        businessHiddenWidgets: businessHidden.value,
        backgroundPreset: backgroundPreset.value,
        customGradient: customGradient.value,
      };
      localStorage.setItem(UI_PREFERENCES_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }

  function openCustomizer(tab: "layout" | "background" = "layout") {
    customizerTab.value = tab;
    customizerOpen.value = true;
  }

  function closeCustomizer() {
    customizerOpen.value = false;
  }

  // --- Dashboard Layout & Background Actions ---
  function reorderWidgets(fromId: DashboardWidgetId, toId: DashboardWidgetId) {
    widgetOrder.value = reorderWidgetList(widgetOrder.value, fromId, toId);
    persist();
  }

  function moveVisibleWidget(widgetId: DashboardWidgetId, direction: -1 | 1) {
    const visible = visibleWidgets.value;
    const idx = visible.indexOf(widgetId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= visible.length) return;
    const targetId = visible[targetIdx];
    widgetOrder.value = reorderWidgetList(widgetOrder.value, widgetId, targetId);
    persist();
  }

  function hideWidget(widgetId: DashboardWidgetId) {
    // Keep at least one widget visible so the dashboard can never become an empty canvas.
    if (visibleWidgets.value.length <= 1) return;
    if (!hiddenWidgets.value.includes(widgetId)) {
      hiddenWidgets.value = [...hiddenWidgets.value, widgetId];
      persist();
    }
  }

  function restoreWidget(widgetId: DashboardWidgetId) {
    hiddenWidgets.value = hiddenWidgets.value.filter((id) => id !== widgetId);
    persist();
  }

  function resetLayout() {
    widgetOrder.value = [...getDefaultOrderForMode(activeMode.value)];
    hiddenWidgets.value = [];
    persist();
  }

  function setBackgroundPreset(preset: BackgroundPresetId) {
    backgroundPreset.value = preset;
    persist();
  }

  function updateCustomGradient(patch: Partial<CustomGradientConfig>) {
    const nextDirection =
      typeof patch.direction === "string" && VALID_DIRECTIONS.has(patch.direction)
        ? (patch.direction as GradientDirection)
        : customGradient.value.direction;
    const nextGrain =
      typeof patch.grain === "boolean" ? patch.grain : customGradient.value.grain;

    customGradient.value = {
      ...customGradient.value,
      ...patch,
      direction: nextDirection,
      grain: nextGrain,
      startColor: normalizeHexColor(
        patch.startColor ?? customGradient.value.startColor,
        DEFAULT_CUSTOM_GRADIENT.startColor,
      ),
      endColor: normalizeHexColor(
        patch.endColor ?? customGradient.value.endColor,
        DEFAULT_CUSTOM_GRADIENT.endColor,
      ),
      glowColor: normalizeHexColor(
        patch.glowColor ?? customGradient.value.glowColor,
        DEFAULT_CUSTOM_GRADIENT.glowColor,
      ),
    };
    backgroundPreset.value = "custom";
    persist();
  }

  function resetBackground() {
    backgroundPreset.value = "emerald-forest";
    customGradient.value = { ...DEFAULT_CUSTOM_GRADIENT };
    persist();
  }

  function moveWidget(widgetId: DashboardWidgetId, direction: -1 | 1) {
    widgetOrder.value = moveWidgetByStep(widgetOrder.value, widgetId, direction);
    persist();
  }

  return {
    activeMode,
    setMode,
    activeWidgetsMeta,
    widgetOrder,
    hiddenWidgets,
    visibleWidgets,
    removedWidgets,
    backgroundPreset,
    customGradient,
    activePresetMeta,
    customizerOpen,
    customizerTab,
    openCustomizer,
    closeCustomizer,
    reorderWidgets,
    moveVisibleWidget,
    moveWidget,
    hideWidget,
    restoreWidget,
    resetLayout,
    setBackgroundPreset,
    updateCustomGradient,
    resetBackground,
  };
});
