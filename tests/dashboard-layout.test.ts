/**
 * Unit tests for `src/lib/dashboard-layout.ts` widget ordering and background presets.
 * Verifies widget list normalization/reordering, the invariant keeping at least one widget visible,
 * and CSS gradient + optional SVG grain construction via `buildAppBackgroundStyle`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  BACKGROUND_PRESETS,
  DEFAULT_CUSTOM_GRADIENT,
  DEFAULT_DASHBOARD_ORDER,
  buildAppBackgroundStyle,
  moveWidgetByStep,
  normalizeDashboardOrder,
  normalizeHiddenWidgets,
  reorderWidgetList,
} from "../src/lib/dashboard-layout.ts";

test("dashboard layout helpers normalize, reorder, and prevent hiding all widgets", () => {
  const normalized = normalizeDashboardOrder(["accounts_overview", "unknown_widget", "accounts_overview"]);
  assert.equal(normalized[0], "accounts_overview");
  assert.equal(normalized.length, DEFAULT_DASHBOARD_ORDER.length);

  const reordered = reorderWidgetList(DEFAULT_DASHBOARD_ORDER, "weekly_spending", "quick_actions");
  assert.equal(reordered[0], "weekly_spending");
  assert.equal(reordered[1], "quick_actions");

  const movedDown = moveWidgetByStep(DEFAULT_DASHBOARD_ORDER, "quick_actions", 1);
  assert.equal(movedDown[1], "quick_actions");

  const hidden = normalizeHiddenWidgets([...DEFAULT_DASHBOARD_ORDER]);
  assert.equal(hidden.length, DEFAULT_DASHBOARD_ORDER.length - 1);
});

test("background gradient builder supports curated presets and custom gradients", () => {
  assert.ok(BACKGROUND_PRESETS.length >= 6);

  const ocean = buildAppBackgroundStyle(
    "midnight-ocean",
    DEFAULT_CUSTOM_GRADIENT,
    "data:image/svg+xml,grain",
  );
  assert.equal(ocean.backgroundColor, "#0e1722");
  assert.match(ocean.backgroundImage, /linear-gradient/);
  assert.match(ocean.backgroundImage, /data:image\/svg\+xml,grain/);

  const customNoGrain = buildAppBackgroundStyle(
    "custom",
    {
      startColor: "#112233",
      endColor: "#050a10",
      glowColor: "#ff6600",
      direction: "radial",
      grain: false,
    },
    "data:image/svg+xml,grain",
  );
  assert.equal(customNoGrain.backgroundColor, "#050a10");
  assert.match(customNoGrain.backgroundImage, /radial-gradient/);
  assert.doesNotMatch(customNoGrain.backgroundImage, /data:image\/svg\+xml,grain/);
});
