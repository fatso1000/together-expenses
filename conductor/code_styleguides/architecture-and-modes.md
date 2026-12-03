# Architecture, Modes, Region & Data Integrity Guidelines

> **Purpose:** Enforce reliable, sellable, zero-regression architecture across both **Personal Finance Mode** and **Local Business Mode** (`together-expenses`), while keeping New Zealand (`NZD` + `GST`) first-class and extensible to future regions and user authentication.

---

## 1. One Mode Per Installation & Strict Mode Isolation

- Every installation runs in a single configured mode stored in `AppData.profile.mode`:
  - `"personal"` — Personal Money & Goals ("decide what to do with my money").
  - `"business"` — Local NZ Business Cashflow, Sales, Stock, Suppliers & GST.
- **Single Source of Truth (`src/lib/modes.ts`):**
  - Navigation items, mobile dock items, settings sections, allowed routes, default categories, dashboard widget catalogs, and mode terminology MUST resolve through `MODE_CONFIG[mode]` rather than scattered hardcoded conditionals.
  - Vue Router route records declare `meta.modes?: AppMode[]`. Navigating to a route disallowed in the active mode redirects cleanly to `/`.
- **No Mode Bleed:**
  - Business Mode MUST NOT display personal-only UI (Weekly Spending Limit, Salary/Payday Split, Savings Goals, USD display conversion toggle, Supermarket Shelf-Label Price Camera).
  - Personal Mode MUST NOT display business-only UI (Sales/Till Cash-Up, Stock/Inventory quantities, GST/IRD Payable, Supplier Reorder Lists).
  - Switching mode after onboarding is an explicit destructive/reset action under `Settings → Data & Setup` with a JSON backup prompt.

---

## 2. Region & Currency Template (`src/lib/regions.ts`)

- Never hardcode `"NZD"` or `"15%"` in UI views or calculation helpers. Resolve currency, locale, tax label, tax rate, and financial year rules from `getRegionPreset(profile.regionCode)`.
- **Current Market:** Only New Zealand (`code: "NZ"`, `currency: "NZD"`, `GST 15% inclusive`, Financial Year `1 April – 31 March`, IRD 2-month & 6-month GST cycles) has `enabled: true`.
- **Extensibility:** Additional regions (`AU`, `US`, `AR`, etc.) remain registered as `enabled: false` templates so onboarding and settings render a clean region selector ready for future expansion.

---

## 3. Money Arithmetic & NZ GST Consistency

- **Integer Cents Only:** Every monetary amount (prices, costs, balances, discounts, GST, goals, till float) MUST be stored and calculated as safe integer cents (`Number.isSafeInteger`). Formatting happens solely at the display boundary via `Intl.NumberFormat`.
- **Single GST Utility (`src/lib/finance-business.ts` → `calculateGst`):**
  - GST-inclusive (NZ retail standard at 15%): `Math.round((amountCents * rate) / (100 + rate))` (equals `3/23` for 15%).
  - GST-exclusive: `Math.round((amountCents * rate) / 100)`.
  - Never duplicate tax formulas inside `.vue` components.

---

## 4. Stock & Inventory Ledger Integrity

- Products opt into stock tracking via `trackStock: boolean` (services such as haircuts or call-out fees set `trackStock: false`).
- **Ledger Rule:** Every change to `product.stockQuantity` MUST emit a corresponding `StockMovement` record (`sale`, `restock`, `adjustment`, `waste`, `stocktake`, or `reversal`) linked by `sourceId` when tied to a `SaleEntry` or `Expense`.
- **Safe Edit / Delete Reversals:** Editing or deleting an itemized sale or stock-restocking expense MUST compute the exact reversal of prior stock deltas before applying the new quantities so stock on hand never drifts.

---

## 5. Schema Versioning & Zero-Loss Migrations (`src/lib/storage.ts`)

- Current schema version is **`version: 5`**.
- `parseBackup()` MUST remain backward-compatible with `v1`, `v2`, `v3`, `v4`, and `v5` JSON files and local storage snapshots without losing expenses, products, shops, accounts, salary, frequent payments, or savings records.
- Migrating `v4 → v5` automatically assigns `profile.mode = "personal"`, `regionCode = "NZ"`, `baseCurrency = "NZD"`, and maps legacy `accounts` (`global` & `nz`) into `accountsList` while preserving exact account IDs (`"global"` and `"nz"`).
- **Cloud Sync Batching (`src/lib/cloud.ts`):** Sync writes exceeding 400 records MUST chunk into sequential Firestore batches so large restores and Business Mode ledgers never fail against Firestore's 500-op transaction limit.

---

## 6. Auth Boundary & Multi-Tenant Workspaces

- All identity state flows through `src/lib/auth/` and `src/stores/auth.ts`.
- **Production (`VITE_ENABLE_AUTH=true`):** `FirebaseAuthProviderTemplate` handles Email/Password sign-up (with email verification), Google Sign-In, and password resets. Authenticated users own or join multi-tenant Firestore workspaces (`src/stores/workspace.ts` → `src/lib/workspace-cloud.ts`), with a **Personal** workspace or one or more **Business** workspaces.
- **Local / Test Fallback (`VITE_ENABLE_AUTH` unset or `false`):** `LocalGuestAuthProvider` supplies an offline guest identity with zero network calls for local-only development and automated tests. Legacy E2EE passphrase sync (`src/lib/cloud.ts`) remains supported for local-only device links.

---

## 7. UI Craft, Bilingual Parity & Verification Gates

- Every `.vue` component MUST satisfy `conductor/code_styleguides/vue.md` and `conductor/code_styleguides/ui-craft-guidelines.md`:
  - `<template>` before `<script setup lang="ts">`.
  - Zero new custom CSS (`<style>` blocks or custom classes in `src/styles.css`).
  - PrimeVue 5 controls only (no raw `<button>`, `<select>`, `<textarea>`, `<dialog>`, or non-file `<input>`).
  - `tabular-nums` + `font-heading` on financial totals; ≥`44×44px` mobile touch targets; `aria-label` + `title` on icon-only buttons.
- **Bilingual Parity (`en` + `es`):** Every new UI string MUST be defined in both `src/locales/en.json` and `src/locales/es.json` (enforced by automated unit test).
- **Mandatory Gate:** Every milestone must pass `pnpm test` and `pnpm build` (`vue-tsc --noEmit && vite build`).
