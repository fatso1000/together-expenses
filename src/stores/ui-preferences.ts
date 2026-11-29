import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";
import {
  BACKGROUND_PRESETS,
  DEFAULT_CUSTOM_GRADIENT,
  DEFAULT_DASHBOARD_ORDER,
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

interface PersistedUiPreferences {
  widgetOrder: DashboardWidgetId[];
  hiddenWidgets: DashboardWidgetId[];
  backgroundPreset: BackgroundPresetId;
  customGradient: CustomGradientConfig;
}

const VALID_PRESETS = new Set<string>([
  ...BACKGROUND_PRESETS.map((p) => p.id),
  "custom",
]);
const VALID_DIRECTIONS = new Set<string>(["135deg", "180deg", "45deg", "radial"]);

function readPersistedPreferences(): PersistedUiPreferences {
  const defaults: PersistedUiPreferences = {
    widgetOrder: [...DEFAULT_DASHBOARD_ORDER],
    hiddenWidgets: [],
    backgroundPreset: "emerald-forest",
    customGradient: { ...DEFAULT_CUSTOM_GRADIENT },
  };

  try {
    if (typeof localStorage === "undefined") return defaults;
    const raw = localStorage.getItem(UI_PREFERENCES_STORAGE_KEY);
    if (!raw) return defaults;

    const parsed = JSON.parse(raw) as Partial<PersistedUiPreferences>;
    const custom = parsed.customGradient;
    return {
      widgetOrder: normalizeDashboardOrder(parsed.widgetOrder),
      hiddenWidgets: normalizeHiddenWidgets(parsed.hiddenWidgets),
      backgroundPreset:
        typeof parsed.backgroundPreset === "string" &&
        VALID_PRESETS.has(parsed.backgroundPreset)
          ? (parsed.backgroundPreset as BackgroundPresetId)
          : defaults.backgroundPreset,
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
        direction:
          typeof custom?.direction === "string" &&
          VALID_DIRECTIONS.has(custom.direction)
            ? (custom.direction as GradientDirection)
            : DEFAULT_CUSTOM_GRADIENT.direction,
        grain:
          typeof custom?.grain === "boolean"
            ? custom.grain
            : DEFAULT_CUSTOM_GRADIENT.grain,
      },
    };
  } catch {
    return defaults;
  }
}

export const useUiPreferences = defineStore("ui-preferences", () => {
  const initial = readPersistedPreferences();

  const widgetOrder = ref<DashboardWidgetId[]>(initial.widgetOrder);
  const hiddenWidgets = ref<DashboardWidgetId[]>(initial.hiddenWidgets);
  const backgroundPreset = shallowRef<BackgroundPresetId>(initial.backgroundPreset);
  const customGradient = ref<CustomGradientConfig>(initial.customGradient);

  const customizerOpen = shallowRef(false);
  const customizerTab = shallowRef<"layout" | "background">("layout");

  const visibleWidgets = computed<DashboardWidgetId[]>(() =>
    widgetOrder.value.filter((id) => !hiddenWidgets.value.includes(id)),
  );

  const removedWidgets = computed<DashboardWidgetId[]>(() =>
    widgetOrder.value.filter((id) => hiddenWidgets.value.includes(id)),
  );

  const activePresetMeta = computed(() =>
    BACKGROUND_PRESETS.find((p) => p.id === backgroundPreset.value) ?? null,
  );

  function persist() {
    try {
      if (typeof localStorage === "undefined") return;
      const payload: PersistedUiPreferences = {
        widgetOrder: widgetOrder.value,
        hiddenWidgets: hiddenWidgets.value,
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
    widgetOrder.value = [...DEFAULT_DASHBOARD_ORDER];
    hiddenWidgets.value = [];
    persist();
  }

  function setBackgroundPreset(preset: BackgroundPresetId) {
    backgroundPreset.value = preset;
    persist();
  }

  function updateCustomGradient(patch: Partial<CustomGradientConfig>) {
    customGradient.value = {
      ...customGradient.value,
      ...patch,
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
