# Product Definition: Together Expenses (`together-expenses`)

## Vision
A fast, New Zealand–first financial & daily operations Progressive Web Application (PWA) for desktop, mobile (iOS/Android), and tablets — built as **two isolated modes inside one codebase**:

1. **Personal Finance Mode** — helps individuals and households see what is safe to spend this week, track supermarket unit prices, and stay on track for payday allocations and savings goals.
2. **Local NZ Business Mode** — helps solo operators, cafés, retail shops, salons, and multi-site stores manage daily sales, cash till reconciliation, inventory stock ledgers, supplier bills, 15% NZ GST, and P&L Lite without heavyweight accounting software.

## Core Value Proposition
- **Strict Mode Isolation:** Every workspace runs in `"personal"` or `"business"` mode (`src/lib/modes.ts`). Users can hold a Personal workspace alongside one or more Business workspaces and switch cleanly from the account menu.
- **Offline-First Cloud Sync & Data Ownership:** Signed-in workspaces persist to multi-tenant Cloud Firestore with multi-tab IndexedDB offline caching (`persistentLocalCache`), full JSON backup/restore (`v1`–`v5`), and CSV exports. Local-only usage and optional AES-GCM encrypted device-link sync remain supported for offline/guest mode.
- **Fast Daily Entry & Local Receipt OCR:** Quick totals, itemized purchases, recurring payments, bulk entry, and embedded Tesseract.js WebAssembly OCR that reads receipts and shelf labels locally in a browser worker without uploading photos.
- **NZ-First Money & GST Integrity:** All amounts use integer cents (`NZD` default, `15%` NZ GST, `Pacific/Auckland` schedules, optional daily Frankfurter `USD` reference display in Personal mode).
- **Multi-Tenant SaaS & Team Roles:** Firebase Auth (Email/Password + Google), role-based access (`store_owner`, `store_admin`, `manager`, `staff`, `viewer`), 30-day business trials, Stripe Checkout & Customer Portal billing, manual NZ bank-transfer invoicing, daily NZT digests, and a Platform Owner Backoffice (`/admin`).
- **Flexible Financial AI:** Supports local private Ollama, user-provided API keys (Gemini/OpenAI/Claude), and owner-funded Managed AI proxied through Cloud Functions with per-store quotas.

## Target Audience
- **Personal Mode:** Households and budget-conscious shoppers in New Zealand tracking daily spending, payday splits, and supermarket unit prices.
- **Business Mode:** New Zealand solo operators, cafés, dairies, retail shops, salons, and small multi-site businesses needing simple daily cashflow, inventory, and GST visibility.
