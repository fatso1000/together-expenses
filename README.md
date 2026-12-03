# Together Expenses (`together-expenses`)

New Zealand–focused **Personal Finance & Local Business Operations** Progressive Web App (PWA) built with Vue 3, TypeScript, Pinia, PrimeVue 5, Tailwind CSS 4, Firebase (Auth, Firestore, Cloud Functions v2), and Stripe.

> **New to the codebase?**
> - Visual app purpose & workflow guide: [`docs/APP_WORKFLOW_AND_PURPOSE.md`](./docs/APP_WORKFLOW_AND_PURPOSE.md) (interactive browser map: [`docs/app-workflow-map.html`](./docs/app-workflow-map.html))
> - Coding & comment rules (for humans & AI agents): [`AGENTS.md`](./AGENTS.md) and [`conductor/code_styleguides/human-readable-code.md`](./conductor/code_styleguides/human-readable-code.md)
> - Firebase, Stripe, Resend & deployment instructions: [`SETUP.md`](./SETUP.md)

---

## Two Modes in One App

### Personal Finance Mode (`mode: "personal"`)
- **Daily Entry & Receipt OCR:** Quick totals, itemized purchases, repeat payments, bulk entry, and local in-browser Tesseract.js receipt scanning (images are never uploaded).
- **Money Plan & Weekly Limit:** Payday allocation split (bills, spending, savings, investments), recurring weekly limit, savings goal buckets, and multi-account tracking.
- **Product Catalog & Price History:** Unit-price normalization (`kg/g/lb/oz`, `L/ml`, `m/cm`, `each`), cheaper/higher alerts, and live shelf-label camera comparison.
- **Multi-Currency Display:** NZD base currency with optional USD display conversion via cached daily Frankfurter reference rates.
- **Reports & AI Advisor:** Interactive spending charts, CSV export, JSON backup/restore, and optional AI spending advisor (local Ollama or BYOK Gemini/OpenAI/Claude).

### Local NZ Business Mode (`mode: "business"`)
- **POS Sales & Daily Till Close:** Fast cash/EFTPOS/bank/tab sales, WhatsApp tax receipts, unpaid receivables tracking, and end-of-day cash reconciliation.
- **Inventory & Automatic Stock Ledger:** Stock-tracked products vs services, automatic `StockMovement` history on every sale/restock/edit/reversal, margin tracking, CSV import, and supplier reorder lists.
- **NZ 15% GST & P&L Lite:** Built-in NZ GST calculations, P&L Lite dashboard, and accountant-ready CSV exports.
- **Multi-Tenant Teams & Billing:** Multi-workspace accounts (`store_owner`, `store_admin`, `manager`, `staff`, `viewer`), 30-day business trials, Stripe Checkout & Customer Portal subscriptions, manual NZ bank-transfer invoicing, daily NZT billing & low-stock digests, and a Platform Owner Backoffice (`/admin`).

---

## Local Development & Scripts

Use **pnpm 11.5.0**:

```bash
pnpm install        # Install frontend dependencies
pnpm dev            # Prepare OCR assets and start Vite on http://127.0.0.1:8080
pnpm test           # Run Node unit & governance tests (tests/*.test.ts)
pnpm build          # Prepare OCR assets, type-check (vue-tsc), and build dist/
pnpm test:e2e       # Run Playwright end-to-end tests
```

Cloud Functions (`functions/`, Node 22, region `australia-southeast1`):

```bash
cd functions && npm install && npm run build
```

See [`SETUP.md`](./SETUP.md) for `.env.local`, `functions/.env`, Firebase rules/indexes deployment, Stripe webhook configuration, and granting Platform Owner access.

---

## Data Storage & Privacy

- **Signed-in Cloud Workspaces (`VITE_ENABLE_AUTH=true`):** Data is stored per workspace in Cloud Firestore (`workspaces/{workspaceId}/*`) with multi-tab IndexedDB offline caching (`persistentLocalCache`) and role-based security rules (`firestore.rules`).
- **Local-Only & Legacy Encrypted Device Sync:** When running without cloud auth (`VITE_ENABLE_AUTH=false`), data stays in `localStorage["daily-expenses-v1"]` (schema `v5`, backward-compatible with `v1`–`v5` backups). Optional AES-GCM zero-knowledge sync over a private URL-fragment key remains available in **Settings → Data**.
- **On-Device OCR:** Tesseract.js downloads English language + WebAssembly assets from app hosting on first use and processes receipt/shelf photos locally in a browser worker.
