/**
 * Unit and source-text security tests for `src/lib/business-presets.ts`, `src/lib/saas-types.ts`,
 * `src/lib/ai-provider.ts`, `src/lib/modes.ts`, `AiSettings.vue`, `AdminBackoffice.vue`, and `QuickPaymentDrawer.vue`.
 * Guards RBAC permissions, workspace lifecycle write/hard blocks, hidden owner-funded Managed AI,
 * and Platform Owner UI visibility gates.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BUSINESS_ACCOUNT_PRESETS,
  BUSINESS_OVERHEAD_TEMPLATES,
  PERSONAL_FREQUENT_TEMPLATES,
  defaultAccountIdForMode,
  resolveAccountLabel,
  resolveAccountOptionsForMode,
} from "../src/lib/business-presets.ts";
import {
  buildWhatsappSupportUrl,
  canAccessRouteForRole,
  hasStorePermission,
  isWorkspaceHardBlocked,
  isWorkspaceWriteBlocked,
  resolveInitialBusinessLifecycle,
} from "../src/lib/saas-types.ts";
import {
  AI_PROVIDERS,
  getActiveProviderDisplay,
  isAiConfigured,
  setManagedAiRuntimeContext,
} from "../src/lib/ai-provider.ts";
import { isRouteAllowedInMode } from "../src/lib/modes.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("business presets provide distinct business overheads and dynamic business paid-from accounts", () => {
  assert.ok(BUSINESS_OVERHEAD_TEMPLATES.length >= 6);
  assert.ok(BUSINESS_ACCOUNT_PRESETS.length >= 4);
  assert.notDeepEqual(
    BUSINESS_OVERHEAD_TEMPLATES.map((t) => t.id),
    PERSONAL_FREQUENT_TEMPLATES.map((t) => t.id),
  );

  const bizAccounts = [
    {
      id: "cash-till",
      name: "Cash Till",
      kind: "cash" as const,
      currency: "NZD",
      initialBalance: 30000,
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: "biz-bank",
      name: "Business Operating Bank",
      kind: "bank" as const,
      currency: "NZD",
      initialBalance: 150000,
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  const translate = (k: string) => k;

  const bizOpts = resolveAccountOptionsForMode(true, bizAccounts, translate);
  assert.deepEqual(
    bizOpts.map((o) => o.label),
    ["Cash Till", "Business Operating Bank"],
  );
  assert.equal(defaultAccountIdForMode(true, bizAccounts), "biz-bank");
  assert.equal(
    resolveAccountLabel("biz-bank", true, bizAccounts, translate),
    "Business Operating Bank",
  );

  const personalOpts = resolveAccountOptionsForMode(false, bizAccounts, translate);
  assert.deepEqual(
    personalOpts.map((o) => o.value),
    ["global", "nz"],
  );
  assert.equal(defaultAccountIdForMode(false, bizAccounts), "global");
});

test("RBAC permissions, route guards, lifecycle write locks, and WhatsApp URL builder enforce SaaS boundaries", () => {
  assert.equal(hasStorePermission("store_owner", "manage_billing"), true);
  assert.equal(hasStorePermission("store_admin", "manage_team"), true);
  assert.equal(hasStorePermission("store_admin", "manage_billing"), false);
  assert.equal(hasStorePermission("staff", "write_sales"), true);
  assert.equal(hasStorePermission("staff", "view_reports"), false);
  assert.equal(hasStorePermission("viewer", "write_sales"), false);
  assert.equal(hasStorePermission("viewer", "view_reports"), true);
  assert.equal(hasStorePermission("viewer", "manage_billing", true), true);

  assert.equal(canAccessRouteForRole("/admin", "store_owner", false), false);
  assert.equal(canAccessRouteForRole("/admin", "store_owner", true), true);
  assert.equal(canAccessRouteForRole("/settings/billing", "staff", false), false);
  assert.equal(canAccessRouteForRole("/settings/billing", "store_owner", false), true);
  assert.equal(canAccessRouteForRole("/reports", "staff", false), false);
  assert.equal(canAccessRouteForRole("/reports", "manager", false), true);

  assert.equal(isRouteAllowedInMode("/settings/billing", "business"), true);
  assert.equal(isRouteAllowedInMode("/settings/billing", "personal"), false);
  assert.equal(isRouteAllowedInMode("/settings/team", "business"), true);
  assert.equal(isRouteAllowedInMode("/settings/team", "personal"), false);
  assert.equal(isRouteAllowedInMode("/docs", "personal"), true);
  assert.equal(isRouteAllowedInMode("/docs", "business"), true);

  assert.equal(isWorkspaceWriteBlocked("active"), false);
  assert.equal(isWorkspaceWriteBlocked("past_due"), false);
  assert.equal(isWorkspaceWriteBlocked("pending_payment"), true);
  assert.equal(isWorkspaceWriteBlocked("read_only"), true);
  assert.equal(isWorkspaceWriteBlocked("suspended"), true);

  assert.equal(isWorkspaceHardBlocked("active"), false);
  assert.equal(isWorkspaceHardBlocked("trial"), false);
  assert.equal(isWorkspaceHardBlocked("read_only"), false);
  assert.equal(isWorkspaceHardBlocked("pending_payment"), true);
  assert.equal(isWorkspaceHardBlocked("suspended"), true);
  assert.equal(isWorkspaceHardBlocked("archived"), true);

  assert.equal(resolveInitialBusinessLifecycle("require_payment", 14), "pending_payment");
  assert.equal(resolveInitialBusinessLifecycle("open", 14), "trial");
  assert.equal(resolveInitialBusinessLifecycle("open", 0), "active");
  assert.equal(isRouteAllowedInMode("/onboarding", "personal"), true);
  assert.equal(isRouteAllowedInMode("/onboarding", "business"), true);

  const waUrl = buildWhatsappSupportUrl({
    phoneDigits: "+64 21-555-0199",
    workspaceName: "Kauri Café",
    workspaceId: "ws-123",
    userEmail: "owner@kauri.co.nz",
    topic: "Billing",
  });
  assert.ok(waUrl.startsWith("https://wa.me/64215550199?text="));
  assert.ok(decodeURIComponent(waUrl).includes("Kauri Café"));
});

test("owner-funded Managed AI stays hidden from public AI_PROVIDERS and activates transparently via runtime context", () => {
  assert.equal(
    AI_PROVIDERS.some((p) => (p.id as string) === "managed"),
    false,
    "Public AI_PROVIDERS list must never expose owner-funded Managed AI",
  );

  try {
    setManagedAiRuntimeContext({
      enabled: true,
      workspaceId: "ws-abc",
      provider: "gemini",
      model: "gemini-2.5-flash",
    });
    assert.equal(isAiConfigured(), true);
    const display = getActiveProviderDisplay();
    assert.equal(display.isManaged, true);
    assert.equal(display.ready, true);
  } finally {
    setManagedAiRuntimeContext(null);
  }
});

test("AdminBackoffice, QuickPaymentDrawer, and AiSettings enforce Platform Owner visibility gates", () => {
  const aiSettings = fs.readFileSync(
    path.resolve(__dirname, "../src/views/settings/AiSettings.vue"),
    "utf-8",
  );
  assert.match(
    aiSettings,
    /v-if="workspace\.isPlatformOwner && workspace\.activeWorkspace"/,
    "Owner-supported AI controls in AiSettings.vue must be hidden unless user is Platform Owner",
  );

  const backoffice = fs.readFileSync(
    path.resolve(__dirname, "../src/views/AdminBackoffice.vue"),
    "utf-8",
  );
  assert.match(backoffice, /!workspace\.isPlatformOwner/);
  assert.match(backoffice, /QuickClientPaymentDrawer/);
  assert.match(backoffice, /StoreControlDrawer/);

  const quickPayment = fs.readFileSync(
    path.resolve(__dirname, "../src/components/business/QuickPaymentDrawer.vue"),
    "utf-8",
  );
  assert.match(quickPayment, /resolveAccountOptionsForMode/);
  assert.match(quickPayment, /logFrequentPaymentAsExpense/);
  assert.match(quickPayment, /markSalePaid/);
});
