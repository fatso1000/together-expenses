# App Workflow & Purpose Guide (`together-expenses`)

> **Want an interactive visual version?** Open [`docs/app-workflow-map.html`](./app-workflow-map.html) directly in any browser — no server or build step needed.

---

## 1. What This App Is (And Why It Exists)

**Together Expenses** is a New Zealand–focused financial & operations Progressive Web App (PWA) built as **two focused experiences inside one codebase**:

| Mode | Who It Is For | Core Question It Answers | Key Tools |
|---|---|---|---|
| **Personal Finance Mode** (`mode: "personal"`) | Individuals & households in NZ | *"How much is actually safe to spend this week, and am I on track for my goals?"* | Quick/itemized expenses, Receipt & shelf-label OCR, Payday split (`MoneyPlan`), Weekly spending limit, Savings goals, NZD/USD reference conversion, Price comparison, AI Spending Advisor |
| **Local NZ Business Mode** (`mode: "business"`) | Solo operators, cafés, dairies, retail shops, salons & multi-site stores | *"Did my shop make money today, what is my NZ GST reserve, and what stock is running low?"* | Quick POS & itemized sales, Automatic stock ledger, Daily Till Close (cash-up), Supplier directory & reorder list, Recurring overheads, P&L Lite & 15% NZ GST reports, Team roles, Stripe & manual billing |

> **One mode per workspace:** Each workspace runs strictly in `"personal"` or `"business"` mode (`src/lib/modes.ts`). Personal UI never leaks into Business workspaces, and Business POS/GST UI never clutters Personal workspaces. A signed-in user can own a Personal workspace **and** one or more Business workspaces and switch between them from the sidebar account menu (`SidebarAccountMenu.vue`).

---

## 2. Big-Picture Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser / Installed PWA (Vue 3 + PrimeVue 5 + Tailwind 4)"]
    UI["Views & Components<br/>(src/views, src/components)"]
    Stores["Pinia Stores<br/>useAuth · useWorkspace<br/>useExpenses · useAiChat"]
    Lib["Pure Domain Logic<br/>finance* · stock-ledger<br/>storage · modes · regions"]
    LocalAI["On-Device Tools<br/>Tesseract.js OCR Worker<br/>Local Ollama (optional)"]
  end

  subgraph Persistence["Client Storage"]
    LS["localStorage<br/>(daily-expenses-v1,<br/>UI prefs, rates, chat)"]
    IDB["Firestore IndexedDB<br/>Offline Cache<br/>(multi-tab persistent)"]
  end

  subgraph Firebase["Firebase Cloud (australia-southeast1)"]
    Auth["Firebase Auth<br/>Email/Pass + Google"]
    FS["Cloud Firestore<br/>users/{uid}<br/>workspaces/{id}/*<br/>platform/*<br/>privateDatabases/*"]
    Fns["Cloud Functions v2<br/>provisioning · billing<br/>stripe · managed-ai<br/>rollups · triggers"]
  end

  subgraph External["External Services"]
    Stripe["Stripe Billing<br/>Checkout · Portal · Webhooks"]
    Resend["Resend Email<br/>Invites · Invoices · Digests"]
    LLM["Cloud AI APIs<br/>Gemini / OpenAI / Claude"]
    FX["Frankfurter API<br/>Daily NZD ↔ USD Rate"]
  end

  UI --> Stores
  Stores --> Lib
  UI --> LocalAI
  Stores --> LS
  Stores --> Auth
  Stores --> IDB --> FS
  Stores --> Fns
  Stores -.-> FX
  Fns --> FS
  Fns <--> Stripe
  Fns --> Resend
  Fns --> LLM
```

**How to read this diagram:**
- **Everything fast & offline happens in the browser:** money math (integer cents), 15% NZ GST calculations, receipt OCR (Tesseract.js WebAssembly), and IndexedDB offline caching.
- **Cloud Firestore** is the multi-tenant source of truth for signed-in workspaces (`workspaces/{workspaceId}/*`), guarded by `firestore.rules`.
- **Cloud Functions (`functions/src/`)** handle anything sensitive: creating business workspaces & checking trial eligibility, Stripe checkout/webhooks, daily NZT billing & low-stock digests, transactional emails, and owner-funded Managed AI proxying.

---

## 3. End-to-End User Journey

From first visit to daily use, every visitor flows through these gates (`src/App.vue` + `src/main.ts`):

```mermaid
flowchart TD
  Start([Visitor Opens App]) --> Resolving{Workspace & Auth<br/>Resolving?}
  Resolving -- Yes --> Splash[Loading Screen]
  Resolving -- No --> AuthCheck{Signed In &<br/>Onboarding Done?}

  AuthCheck -- No --> Landing["Product Intro Landing<br/>(ProductIntroLanding.vue)"]
  Landing -- "Get Started / Sign In" --> Onboard["/onboarding<br/>(OnboardingFlow.vue)"]
  Landing -- "Try Live Shop Demo" --> Demo["Café Sandbox Demo<br/>(Local Business Preview)"]

  Onboard --> PickMode{Choose Mode}
  PickMode -- "Personal (5 steps)" --> PSteps["1. Accounts & Salary<br/>2. Weekly Limit & Split<br/>3. Categories<br/>4. Frequent Payments<br/>5. Review & Finish"]
  PickMode -- "Business (6 steps)" --> BSteps["1. Profile, Size & GST<br/>2. Till / Bank / EFTPOS<br/>3. Starter Catalog<br/>4. Overheads<br/>5. Plan & Trial Terms<br/>6. Review & Provision"]
  PickMode -- "Restore / Device Link" --> Restore["Restore JSON Backup or<br/>Connect E2EE Sync Link"]

  PSteps --> Provision["Create Cloud Workspace<br/>(workspace.ts / provisioning.ts)"]
  BSteps --> Provision
  Provision --> VerifyCheck{Email Verified?}

  AuthCheck -- Yes --> VerifyCheck
  VerifyCheck -- "No (Email/Pass)" --> VerifyGate["Email Verification Banner<br/>(Writes Blocked Until Verified)"]
  VerifyCheck -- Yes --> BlockCheck{Workspace Status<br/>Hard-Blocked?}

  BlockCheck -- "pending_payment /<br/>suspended / archived" --> BlockedGate["WorkspaceBlockedGate.vue<br/>Pay with Stripe · Bank Transfer<br/>Export JSON · Switch Workspace"]
  BlockCheck -- "active / trial /<br/>past_due / read_only / paused" --> MainApp["Main App Shell (App.vue)<br/>Sidebar + Mobile Dock + Active View"]

  MainApp --> BannerNote["If trial / past_due / read_only / paused:<br/>Show Lifecycle Banner (read_only & paused block writes)"]
```

---

## 4. Screens, Routes & Role Permissions

Every route is declared in `src/main.ts` and filtered by `MODE_CONFIG` (`src/lib/modes.ts`) and `ROLE_PERMISSIONS` (`src/lib/saas-types.ts`).

### 4.1 Main Navigation Map

| Route | Personal Mode | Business Mode | What It Does |
|---|---|---|---|
| `/` | **Overview** (`Dashboard.vue`) | **Shop Overview** (`Dashboard.vue` + `BusinessDashboardWidgets.vue`) | Customizable KPI dashboard: safe-to-spend / weekly limit in Personal; today's sales, break-even, GST reserve, P&L, low stock, unpaid tabs & quick POS in Business |
| `/expenses` | **Expenses** (`Expenses.vue`) | **Expenses & Bills** (`Expenses.vue`) | Filterable ledger, quick/itemized entry (`ExpenseForm.vue`), receipt OCR (`ReceiptReader.vue`), bulk entry (`BulkEntry.vue`), CSV export |
| `/plan` | **Money Plan** (`MoneyPlan.vue`) | *(disabled)* | Payday allocation split (`bills`/`spending`/`savings`/`invest`), savings goals, income log |
| `/sales` | *(disabled)* | **Sales & Till** (`Sales.vue`) | Fast POS sale entry (`SaleForm.vue`), customer tabs, WhatsApp receipts, Daily Till Close (`DailyCloseDrawer.vue`) |
| `/products` | **Products & Prices** (`ProductCatalog.vue`) | **Inventory & Stock** (`BusinessInventoryView.vue`) | Personal: unit-price history + live shelf-label camera (`QuickCompare.vue`). Business: stock levels, margins, stock adjustments, CSV import, supplier reorder list |
| `/shops` | **Shops** (`Shops.vue`) | **Suppliers** (`Shops.vue`) | Merchant history (Personal) or supplier directory with contact details & spend (Business) |
| `/reports` | **Reports** (`Reports.vue`) | **P&L & GST Reports** (`BusinessReportsView.vue`) | Personal: 7 charts & AI report layout. Business: P&L Lite, NZ 15% GST summary, accountant CSV exports |
| `/chat` | **AI Advisor** (`AiChat.vue`) | **Business Advisor** (`AiChat.vue`) | Conversational financial Q&A using Local Ollama, user BYOK (Gemini/OpenAI/Claude), or owner-funded Managed AI |
| `/settings/*` | Accounts, Categories, Frequent, AI, Data | Business Details, Categories, Overheads, AI, Data, **Billing**, **Team** | Workspace configuration, backups, Stripe billing portal, and staff invites |
| `/docs` | **Guide & Support** | **Guide & Support** | Mode-filtered user guide + WhatsApp / support ticket drawer (`SupportContactDrawer.vue`) |
| `/admin` | *(Platform Owner only)* | *(Platform Owner only)* | Multi-tenant SaaS Backoffice (`AdminBackoffice.vue` + `StoreControlDrawer.vue`): MRR, trials, impersonation, blocking, manual payments, pricing config |

### 4.2 Business Workspace Roles (`src/lib/saas-types.ts`)

| Capability | `store_owner` | `store_admin` | `manager` | `staff` | `viewer` |
|---|:---:|:---:|:---:|:---:|:---:|
| Record sales, expenses & daily till close | ✅ | ✅ | ✅ | ✅ | ❌ |
| Manage products, stock & suppliers | ✅ | ✅ | ✅ | ❌ | ❌ |
| View P&L, GST reports & AI advisor | ✅ | ✅ | ✅ | ❌ | ✅ (reports only) |
| Edit workspace settings & accounts | ✅ | ✅ | ❌ | ❌ | ❌ |
| Invite & manage team members | ✅ | ✅ *(cannot touch owner)* | ❌ | ❌ | ❌ |
| Manage Stripe billing & invoices | ✅ | ❌ | ❌ | ❌ | ❌ |
| Delete ledger records in Firestore | ✅ | ✅ | ❌ | ❌ | ❌ |

---

## 5. Core Operational Workflows

### 5.1 Personal Daily Money Loop
```mermaid
flowchart LR
  Pay["Log Weekly Salary<br/>(/plan)"] --> Split["Payday Allocation Split<br/>Bills · Spending · Savings · Invest"]
  Split --> Limit["Recurring Mon–Sun<br/>Weekly Spending Limit"]
  Limit --> Spend["Add Expense<br/>Quick · Itemized · Receipt OCR · Bulk"]
  Spend --> Price["Normalize Unit Prices<br/>(kg/g/L/ml/each) & Warn if +5%"]
  Price --> Review["Safe-to-Spend + Reports<br/>+ AI Spending Advisor"]
```

### 5.2 Business Daily Shop Loop
```mermaid
flowchart LR
  Sale["Record Sale / POS<br/>(SaleForm.vue)"] --> StockOut["Auto StockMovement<br/>(-qty via stock-ledger.ts)"]
  Sale --> GSTOut["NZ 15% GST Collected<br/>(finance-business.ts)"]
  StockBuy["Restock / Supplier Bill<br/>(ExpenseForm.vue)"] --> StockIn["Auto StockMovement<br/>(+qty) & GST Paid"]
  StockOut --> LowStock["Low-Stock Alert →<br/>Supplier Reorder List"]
  Sale --> Till["Daily Till Close<br/>(Expected vs Counted Cash)"]
  GSTOut --> PnL["P&L Lite & Net GST Payable<br/>→ Accountant CSV Export"]
  StockIn --> PnL
```

### 5.3 Business Billing & Lifecycle State Machine
```mermaid
stateDiagram-v2
  [*] --> trial: Business onboarding (30-day free trial)
  [*] --> pending_payment: Already used trial OR require_payment policy
  [*] --> complimentary: Platform Owner grant

  trial --> active: Stripe Checkout / Manual payment
  trial --> past_due: Trial expires unpaid (08:00 NZT cron)
  pending_payment --> active: Stripe Checkout / Manual payment

  active --> past_due: Stripe invoice.payment_failed OR manual invoice overdue
  past_due --> active: Payment succeeds
  past_due --> read_only: Overdue > grace period (writes blocked)
  read_only --> suspended: Still unpaid (hard lock screen)
  read_only --> active: Payment succeeds
  suspended --> active: Payment succeeds / Owner unlocks

  active --> paused: Platform Owner pauses store
  paused --> active: Platform Owner re-enables
  suspended --> archived: Long-term close / Owner archives
```

- **Automated jobs (`functions/src/billing.ts`):**
  - `dailyBillingAutomation` runs daily at **08:00 NZT**: sends trial-ending reminders, issues recurring manual NZ GST invoices, and escalates unpaid invoices (`past_due` → `read_only` → `suspended`).
  - `dailyLowStockAndOwnerDigest` runs daily at **20:00 NZT**: emails store owners their end-of-day sales summary and low-stock alerts.
- **Real-time Stripe webhooks (`functions/src/stripe.ts`):**
  - `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.trial_will_end`, `customer.subscription.updated`, `customer.subscription.deleted`.

---

## 6. How Data Moves (From Click to Storage)

```mermaid
sequenceDiagram
  actor User
  participant View as Vue Form / View
  participant Store as useExpenses (Pinia)
  participant Validate as parseBackup (storage.ts)
  participant Local as localStorage
  participant Cloud as workspace-cloud.ts / cloud.ts
  participant FS as Cloud Firestore

  User->>View: Saves expense / sale / product
  View->>Store: Calls store action (e.g. savePurchases, saveSale)
  Store->>Store: Serializes mutation in change() queue + navigator.locks
  Store->>Validate: Validates full AppData snapshot (integer cents, schema v5)

  alt Signed into Cloud Workspace
    Store->>Cloud: workspace.persistAppDataToCloud(nextData)
    Cloud->>FS: Writes meta/settings + batched subcollection diffs (<=350 ops)
    FS-->>Cloud: IndexedDB caches locally & syncs when online
  else Local-Only / Legacy E2EE Sync
    Store->>Local: Writes JSON to localStorage["daily-expenses-v1"]
    opt E2EE Sync Link Active
      Store->>Cloud: AES-GCM encrypts changed records
      Cloud->>FS: Commits to privateDatabases/{hash}/records
    end
  end
```

**Why this matters for developers:**
- **Single write funnel:** Almost every ledger mutation goes through `change()` in `src/stores/expenses.ts`, which guarantees validation (`parseBackup`) and sequential writes across browser tabs.
- **Integer cents everywhere:** Amounts are parsed once at the UI boundary (`parseMoney` in `src/lib/finance.ts`) and kept as integer cents throughout stores, Firestore documents, and Cloud Functions.
- **Schema migrations (`src/lib/storage.ts`):** `parseBackup()` accepts backup versions `v1` through `v5` so older local backups restore cleanly without data loss.

---

## 7. Further Reading

- Coding & comment rules (humans & AI): [`conductor/code_styleguides/human-readable-code.md`](../conductor/code_styleguides/human-readable-code.md)
- Vue, PrimeVue 5 & Tailwind 4 rules: [`conductor/code_styleguides/vue.md`](../conductor/code_styleguides/vue.md)
- Mode isolation, NZ GST & stock ledger rules: [`conductor/code_styleguides/architecture-and-modes.md`](../conductor/code_styleguides/architecture-and-modes.md)
- Deployment, Firebase Functions, Resend & Stripe setup: [`SETUP.md`](../SETUP.md)
