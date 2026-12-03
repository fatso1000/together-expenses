# Repository Guidelines for AI Agents & Contributors

This repository (`together-expenses`) is a Vue 3 + TypeScript + Pinia + PrimeVue 5 + Tailwind CSS 4 + Firebase (Firestore, Auth, Cloud Functions v2) + Stripe app supporting both **Personal Money & Goals** and **Local NZ Business Operations**.

Before writing or editing code, read the full guides:
- **Primary coding & comment standard:** `conductor/code_styleguides/human-readable-code.md`
- **App architecture, workflows & purpose:** `docs/APP_WORKFLOW_AND_PURPOSE.md` (interactive map: `docs/app-workflow-map.html`)
- **Vue / UI rules:** `conductor/code_styleguides/vue.md` and `conductor/code_styleguides/ui-craft-guidelines.md`
- **Modes, regions, GST & data integrity:** `conductor/code_styleguides/architecture-and-modes.md`

---

## Non-Negotiable Code Generation Rules

1. **Write like a thoughtful human — never "minimal and functional" code golf.**
   - Use explicit control flow, guard clauses, and named intermediate variables.
   - Keep distinct concepts in distinct statements. Avoid nested ternaries, clever one-liners, and unexplained regexes.
   - Simplify only obvious issues (dead code, real duplication, pointless wrappers). Do not shorten readable code just to reduce line count.
2. **Add brief, connected comments across every layer** (Vue SFCs, composables, stores, `src/lib/`, Cloud Functions, `firestore.rules`, tests, scripts).
   - Start every code file with a short header comment describing what it owns and which files it connects to.
   - Explain *why* non-obvious logic exists and *how it connects* to other files (e.g. store → `workspace-cloud.ts` → `firestore.rules` / Cloud Functions).
   - Never write comments that merely restate syntax.
3. **Follow local repo conventions over external style templates.**
   - Double quotes (`"`), explicit semicolons, integer cents for all money (`amountCents`), local `YYYY-MM-DD` / `Pacific/Auckland` dates for NZ schedules.
   - In `.vue` files: `<template>` first, `<script setup lang="ts">` second, `<style>` third. Use PrimeVue 5 components + Tailwind CSS 4 utilities (no new raw `<button>`/`<select>`/`<textarea>`/`<dialog>` or unnecessary custom CSS).
   - Keep `src/locales/en.json` and `src/locales/es.json` in 100% key parity.
4. **Watch out for source-text unit tests.**
   - Over 20 tests in `tests/` read `.vue`, `.ts`, `.css`, and `.md` files directly via `fs.readFileSync` and assert exact patterns (SFC block order, PrimeVue usage, specific Tailwind/theme classes, and doc headings).
   - Do not casually rename identifiers, CSS classes, or doc headings without running the test suite.
5. **Security & billing boundaries require extra care.**
   - Never weaken role, ownership, or lifecycle checks in `firestore.rules`, `functions/src/provisioning.ts`, `functions/src/stripe.ts`, or `functions/src/billing.ts`.
   - Never commit `.env.local`, `functions/.env`, or `*firebase-adminsdk*.json`.

---

## Verification Commands

Run after code changes:
- Unit & governance tests: `pnpm test`
- Type-check frontend: `npx vue-tsc --noEmit`
- Build frontend: `pnpm build`
- Build Cloud Functions (when editing `functions/`): `npm --prefix functions run build`
