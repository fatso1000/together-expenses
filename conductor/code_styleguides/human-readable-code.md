# Human-Readable Code Guidelines (For Humans & AI Agents)

> **Core rule:** Write code the way a thoughtful, experienced human teammate writes it — **clear, explicit, and easy to trace** — not compressed, clever, or stripped down to the fewest lines.
>
> This guide applies to **everything** in this repository: Vue SFCs, composables, Pinia stores, `src/lib/` utilities, Firebase Cloud Functions, `firestore.rules`, unit tests, E2E tests, and scripts.

---

## 1. Philosophy: Clear Beats Minimal

AI code generators often optimize for being "minimal and functional" — squeezing logic into dense one-liners, nested ternaries, chained array pipelines, and uncommented magic regexes. That saves 10 lines today and costs 30 minutes every time a human (or another AI session) opens the file next month.

Follow these principles instead:

1. **Write for the next reader, not for line count.**
   - Name intermediate values so each step explains what it represents.
   - Put distinct ideas in distinct statements or short helper functions.
   - Prefer `if` / `else` and early-return guard clauses over nested ternaries.
2. **Simplify only what is obviously messy.**
   - **Do remove:** dead code, unused variables/imports, duplicated business rules that can drift, and pointless pass-through wrappers.
   - **Do not trim:** clear intermediate variables, explicit branch conditions, descriptive error handling, or helpful comments just to make a function shorter.
3. **Avoid cleverness.**
   - No nested ternaries (`a ? b : c ? d : e`).
   - No silent side effects hidden inside `.map()` / `.filter()` / `&&` short-circuits.
   - No unexplained regular expressions or magic numbers (give them a named constant and a one-line comment).
4. **Keep business rules obvious.**
   - In a finance & NZ business app, money (integer cents), GST (15%), dates (`YYYY-MM-DD` local / `Pacific/Auckland`), and stock movements must read like plain English. A reader should never have to mentally unpack a formula to check whether it is right.

---

## 2. Comment Standard: Brief & Connected

Good comments in this codebase are **short** and **connect the dots between files**. Do not narrate syntax (`// increment count`). Explain **why** a rule exists and **which other files participate** in the flow.

### 2.1 File Header Comment (Required on Every Code File)
Every source file should start with a brief 2–5 line comment stating:
- **What this file owns** (its single responsibility).
- **How it connects** (who calls it and what it writes/reads).

```ts
/**
 * Business finance calculations: NZ GST (15%), P&L Lite, daily break-even,
 * and business account balances.
 *
 * Connected to:
 * - Called by `src/stores/expenses.ts` (derived business KPIs) and `BusinessReportsView.vue`.
 * - Uses region defaults from `src/lib/regions.ts` and types from `src/lib/types.ts`.
 */
```

For Vue SFCs, place the header comment inside `<script setup lang="ts">` right above the imports (remember: `<template>` must stay first per `vue.md`).

### 2.2 Connecting Comments (Cross-File Links)
Whenever a block of code depends on or triggers another file, add a one-line link:

```ts
// Saved to `workspaces/{id}/meta/settings` via `workspace-cloud.ts` →
// mirrored into `users/{uid}.memberships` by `functions/src/workspace-triggers.ts`.
```

```ts
// Must stay aligned with `firestore.rules` (`canWriteLedger`), which rejects writes
// while `lifecycleStatus` is pending_payment, read_only, paused, suspended, or archived.
```

### 2.3 Non-Obvious Rules & Edge Cases
Add a one-line comment before:
- Accounting or NZ tax formulas (`// NZ GST-inclusive is 3/23 of the gross total at 15%`).
- Regex patterns (`// Matches receipt total labels like "Grand Total", "Total inc. GST", "Amount Due"`).
- Ordering or concurrency constraints (`// Run sequentially via navigator.locks so multi-tab writes never collide`).
- Workarounds for browser, PrimeVue, Firestore, or Stripe quirks.

### 2.4 What NOT to Comment
```ts
// ❌ Noise: restates the code
const total = items.length; // get the length of items

// ✅ Useful: explains why and where it connects
// Cap matches `loadWorkspaceAppData` pagination and Firestore's 500-op batch limit (`workspace-cloud.ts`).
const MAX_BATCH_OPS = 350;
```

---

## 3. Concrete Examples (From This Codebase)

### 3.1 Replace Nested Ternaries With Explicit Branches
```ts
// ❌ Hard to scan — nested ternary hides plan limits
const maxUsers =
  params.maxUsers ??
  (params.planId === "multi-site" ? 30 : params.planId === "growth-shop" ? 15 : 5);

// ✅ Reads like a lookup table — easy to verify against `src/lib/saas-types.ts`
function defaultMaxUsersForPlan(planId?: string): number {
  if (planId === "multi-site") return 30;
  if (planId === "growth-shop") return 15;
  if (planId === "solo") return 2;
  return 5; // Small Shop default
}

const maxUsers = params.maxUsers ?? defaultMaxUsersForPlan(params.planId);
```

### 3.2 Break Dense One-Liners Into Named Steps
```ts
// ❌ Packed one-liner
export function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// ✅ Clear steps — immediately obvious this uses local time, not UTC
export function today(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
```

### 3.3 Name & Explain Regular Expressions
```ts
// ❌ Cryptic inline regex inside a filter
if (/^(?:grand\s+total|total(?:\s+(?:in[gc]\.?\s*gst|due|amount|nzd|usd))?|amount\s+due|balance\s+due)$/i.test(line)) {
  ...
}

// ✅ Named constant with a brief comment explaining what receipts it handles
// Matches final receipt total lines (NZ/US), e.g. "Grand Total", "Total inc. GST", "Amount Due".
const RECEIPT_TOTAL_LABEL_RE =
  /^(?:grand\s+total|total(?:\s+(?:in[gc]\.?\s*gst|due|amount|nzd|usd))?|amount\s+due|balance\s+due)$/i;

if (RECEIPT_TOTAL_LABEL_RE.test(line)) {
  ...
}
```

### 3.4 Use Guard Clauses Instead of Deep Nesting
```ts
// ❌ Deeply nested logic
function handleSave(amountText: string) {
  if (!workspace.isWriteBlocked) {
    if (amountText.trim()) {
      const cents = parseMoney(amountText);
      if (cents > 0) {
        saveExpense(cents);
      }
    }
  }
}

// ✅ Flat guard clauses — each failure reason is obvious
function handleSave(amountText: string): void {
  if (workspace.isWriteBlocked) return;

  const trimmed = amountText.trim();
  if (!trimmed) return;

  const cents = parseMoney(trimmed);
  if (cents <= 0) return;

  saveExpense(cents);
}
```

---

## 4. Area-by-Area Rules

### 4.1 Vue SFCs (`src/views/`, `src/components/`)
- Keep `<template>` first, `<script setup lang="ts">` second, `<style>` third (see `vue.md`).
- Move non-trivial conditions, formatting, or filtering out of `<template>` into clearly named `computed` properties or helper functions.
- Group `<script setup>` in a predictable human order with short section comments when a file is large:
  1. File header comment + imports
  2. Props & emits
  3. Store / composable bindings
  4. Local reactive state
  5. Derived `computed` state
  6. Actions / event handlers
  7. Watchers & lifecycle hooks
- Use `t("...")` keys from `src/locales/en.json` and `src/locales/es.json` for user-visible text.

### 4.2 Composables (`src/composables/`)
- Keep one clear domain responsibility per composable (e.g., `useOnboardingSetup.ts` owns wizard draft state and validation, while `src/stores/expenses.ts` owns committing the finished payload).
- Add a header comment linking the composable to the view(s) that consume it and the store(s) it writes to.
- Return a grouped, clearly named object so callers immediately see state vs derived values vs actions.

### 4.3 Pinia Stores (`src/stores/`)
- Document the persistence boundary clearly:
  - What is stored in `localStorage` (`daily-expenses-v1`, UI prefs, AI chat, rates).
  - What flows through `workspace-cloud.ts` (authenticated multi-tenant Firestore) vs `cloud.ts` (legacy E2EE device sync).
- Inside large stores (`expenses.ts`, `workspace.ts`), separate domains with short section banners (`// --- Sales & Daily Till Close ---`) so humans can navigate quickly.
- Always handle I/O errors explicitly; never swallow an error silently without a brief comment explaining *why* ignoring it is safe.

### 4.4 Pure Library Functions (`src/lib/`)
- Keep `src/lib/` functions pure and testable (no Vue reactivity or DOM side effects unless the module is specifically browser/device I/O like `receipt.ts` or `storage.ts`).
- Document units in parameter/variable names (`amountCents`, `ratePercent`, `monthIso`, `dueDateIso`) so cents vs dollars and UTC vs local dates can never be confused.
- Never duplicate constants like plan prices, quotas, or GST rates — reference the single source of truth (`src/lib/saas-types.ts`, `src/lib/regions.ts`, `src/lib/modes.ts`).

### 4.5 Firebase Cloud Functions (`functions/src/`)
- Start each callable, webhook, or scheduled job with a short comment stating:
  - **Who triggers it** (client callable, Stripe webhook, Firestore trigger, or daily NZT cron).
  - **Auth & permission requirement** (Platform Owner, `store_owner`, active member, or HMAC signature).
  - **Which Firestore collections it reads and writes**.
- Keep security checks (auth, role, signature verification, quota checks) at the very top of every handler as explicit guard clauses.
- Use `Pacific/Auckland` date formatting for NZ billing schedules — never `.toISOString().slice(0, 10)` when NZ calendar days are intended.

### 4.6 Firestore Security Rules (`firestore.rules`)
- Keep helper predicates small, named in plain English (`isStoreOwner`, `canWriteLedger`), and grouped at the top.
- Add a short comment on every `match` block noting which client file or Cloud Function reads/writes that path and what invariant the rule protects.
- Never compress boolean security conditions into clever shortcuts; put each clause on its own line so reviewers can audit every branch at a glance.

### 4.7 Tests (`tests/`, `e2e/`)
- Tests are living documentation: name each test for the **user or business behavior** it verifies (`"calculates 15% NZ GST-inclusive from gross sale total"`), not internal method names.
- Structure tests cleanly as **Arrange → Act → Assert** with clear fixture variable names (`cafeWorkspace`, `marchSale`, `expectedGstCents`).
- Add a 1–2 line header comment stating which module(s) and invariants the test file protects.
- Keep E2E page objects and specs readable step-by-step so a human can reproduce the same clicks manually in the browser.

### 4.8 Scripts (`scripts/`)
- Start every script with a header comment explaining **when to run it**, required environment variables, and an example command.
- Print clear progress and failure messages for the operator running it in a terminal.

---

## 5. Rules Specifically for AI Agents

When an AI agent generates, edits, or refactors code in this repository, it **must**:

1. **Read neighboring code first.** Match local conventions (e.g., double quotes, existing store helpers, PrimeVue 5 + Tailwind 4 patterns) instead of inventing a new style.
2. **Never compress code to save tokens or lines.** Write the complete, explicit, readable version with named intermediate steps and guard clauses.
3. **Add brief connecting comments whenever you wire two modules together** (store ↔ cloud helper, client ↔ Cloud Function, Vue view ↔ Pinia action, rule ↔ collection query).
4. **Do not strip existing helpful comments** during refactors. Update them if behavior changes.
5. **Respect source-text unit tests.** Around 21 tests in `tests/` read `.vue`, `.ts`, `.css`, or `.md` files as raw text and assert exact strings/classes/structure (e.g., `<template>` before `<script>`, PrimeVue usage, specific styleguide phrases). Always run `pnpm test` and `npx vue-tsc --noEmit` after edits.
6. **Keep diffs focused.** Do not reformat untouched code or perform unrelated rewrites in the same change.
7. **Be extra careful on security & billing paths.** Never weaken auth/role checks or alter logic casually in `firestore.rules`, `functions/src/stripe.ts`, `functions/src/billing.ts`, or `functions/src/provisioning.ts`.
