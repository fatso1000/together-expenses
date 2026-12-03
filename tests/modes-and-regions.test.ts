/**
 * Unit and parity tests for `src/lib/regions.ts`, `src/lib/modes.ts`, `src/lib/dashboard-layout.ts`,
 * `src/lib/auth/index.ts`, and `src/locales/{en,es}.json`.
 * Guards NZ-only active region defaults (NZD, 15% GST, April FY), personal vs. business mode isolation,
 * zero-login guest auth defaults, and 100% EN/ES locale key parity.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_REGION_CODE,
  getActiveRegions,
  getAllRegionTemplates,
  getRegionPreset,
} from "../src/lib/regions.ts";
import {
  MODE_CONFIG,
  isRouteAllowedInMode,
  getModeConfig,
} from "../src/lib/modes.ts";
import {
  getDashboardWidgetsForMode,
  normalizeDashboardOrder,
} from "../src/lib/dashboard-layout.ts";
import {
  LocalGuestAuthProvider,
  createAuthProvider,
  isAuthFeatureEnabled,
} from "../src/lib/auth/index.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, nextKey));
    } else {
      keys.push(nextKey);
    }
  }
  return keys.sort();
}

test("regions registry enables only New Zealand (NZD, 15% GST) while keeping future templates", () => {
  const active = getActiveRegions();
  assert.equal(active.length, 1);
  assert.equal(active[0].code, "NZ");
  assert.equal(active[0].currency, "NZD");
  assert.equal(active[0].tax.label, "GST");
  assert.equal(active[0].tax.defaultRatePercent, 15);
  assert.equal(active[0].financialYearStartMonth, 4);

  const allTemplates = getAllRegionTemplates();
  assert.ok(allTemplates.length >= 3, "Future region templates should be registered");
  assert.equal(getRegionPreset("AU").code, DEFAULT_REGION_CODE);
});

test("mode isolation separates personal and business routes, widgets, and toggles", () => {
  assert.equal(isRouteAllowedInMode("/plan", "personal"), true);
  assert.equal(isRouteAllowedInMode("/sales", "personal"), false);

  assert.equal(isRouteAllowedInMode("/sales", "business"), true);
  assert.equal(isRouteAllowedInMode("/plan", "business"), false);

  assert.equal(getModeConfig("business").showWeeklyLimit, false);
  assert.equal(getModeConfig("business").showUsdDisplayToggle, false);
  assert.equal(getModeConfig("business").showShelfPriceCamera, false);

  assert.equal(MODE_CONFIG.personal.showWeeklyLimit, true);
  assert.equal(MODE_CONFIG.personal.showUsdDisplayToggle, true);

  const bizWidgets = getDashboardWidgetsForMode("business");
  assert.ok(bizWidgets.some((w) => w.id === "biz_today_sales"));
  assert.ok(bizWidgets.some((w) => w.id === "biz_gst_reserve"));
  assert.ok(!bizWidgets.some((w) => w.id === "weekly_limit"));

  const normalizedBiz = normalizeDashboardOrder(["weekly_limit", "biz_gst_reserve"], "business");
  assert.equal(normalizedBiz[0], "biz_gst_reserve");
  assert.ok(!normalizedBiz.includes("weekly_limit"));
});

test("auth layer runs in zero-login local guest mode by default", async () => {
  assert.equal(isAuthFeatureEnabled(), false);
  const provider = createAuthProvider();
  assert.ok(provider instanceof LocalGuestAuthProvider);
  assert.equal(provider.isEnabled, false);
  const user = await provider.init();
  assert.equal(user.isAnonymous, true);
  assert.equal(user.provider, "guest");
});

test("en.json and es.json have complete key parity across the entire locale tree", () => {
  const en = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../src/locales/en.json"), "utf-8"),
  );
  const es = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../src/locales/es.json"), "utf-8"),
  );

  const enKeys = new Set(flattenKeys(en));
  const esKeys = new Set(flattenKeys(es));

  const missingInEs = [...enKeys].filter((k) => !esKeys.has(k));
  const missingInEn = [...esKeys].filter((k) => !enKeys.has(k));

  assert.deepEqual(missingInEs, [], `Missing in es.json: ${missingInEs.join(", ")}`);
  assert.deepEqual(missingInEn, [], `Missing in en.json: ${missingInEn.join(", ")}`);
});
