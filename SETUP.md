# Use the app

Open https://expenses-tracker-fec08.web.app. If an old version appears, tap Update when offered, or close the app and reopen. Do not clear browser data to update.

## Connect your devices once

1. On the device with the expense records you want to keep, open Data and export a backup.
2. Choose Sync this database and wait until connected.
3. Copy the private connection link and open it on your other device, or paste it into the connection field in Data.
4. Review the replacement notice, tick the confirmation and choose Connect device. Its old local data is retained as a recovery backup.
5. Repeat for your other browsers/devices using the same link. Do not create a separate database on each device.

Keep the link private: anyone with it can read and change your expenses. Connected saves need internet. The app has no sign-in and cannot recover a lost key; keep both the link and exported backups somewhere safe.

On iPhone, use Safari → Share → Add to Home Screen. On Android, use Chrome → Install app. Connect from the installed app if it uses separate storage.

## Daily entry

Use Quick amount, Add items, Scan receipt, or Expenses → Add several expenses. Repeat copies an existing purchase to today for editing. Bulk entry accepts date, shop, NZD amount and optional category separated by pipes or spreadsheet tabs; review before saving.

All amounts entered are NZD. The NZD/USD toolbar changes only displayed totals. Rates are daily reference rates; the displayed date and cached status show freshness.

For two 500 g packs costing $4 each, enter price 4, quantity 2, size 500 and measure g. For 0.75 kg sold at $12/kg, enter price 12, quantity 0.75, size 1 and measure kg. Discount applies to the entire line: 2 or −2 both deduct $2. Receipt-level adjustments are signed: negative subtracts, positive adds.

Select a suggested saved product to reuse it across shops. New items are remembered only when saving an expense. Products lets you edit names/aliases, merge duplicates, compare prices and remove catalog entries without removing past purchases.

Set, edit or remove the recurring weekly limit on Overview. Each week runs Monday through Sunday, including weeks spanning two months.

## Check prices while shopping

Open Products → Check a price → Live camera. Allow camera access and point at one clear shelf label. The app repeatedly reads frames on the device and shows an editable product, price and pack size. You can also use Photo or type manually. Stop the camera to adjust fields; nothing is saved as an expense from this screen.

Choose the correct product and any ambiguous price. Comparisons use compatible units and your previous purchases: orange is over 5% above your average, green is over 5% below. No history means no reliable cheaper/higher judgment yet. Product price history also supports comparison with a similar product.

Receipt photos use the same free local reader. First use downloads its assets. Review and reconcile the total before saving. Photos are not stored or uploaded.

## Backups

Data → Export backup saves the full database. Restore replaces the current database, including on connected devices. Export CSV from reports for a spreadsheet. Deleted expenses can be undone from Data until reload or another deletion.

## Improve a difficult receipt scan

After selecting a photo, adjust Left, Right, Top and Bottom to put only the receipt inside the green box, then choose Read selected area. Keep the product descriptions, price column and final total included. The reader straightens text and tries an alternate layout when needed. For best results, photograph the receipt flat and close enough to fill the frame. Review any total mismatch rather than adding an adjustment to hide unread items.

Camera comparison shows the current OCR result over the live preview. Put one shelf label inside the white target box and hold steady; scans repeat after each recognition finishes. Uploaded photos keep a static preview: tap a label to read that part of the photo. Multiple prices require selection. Confirm names and pack sizes before adding an unknown product with Add product to database. Adding creates the reusable product; price history is based on saved purchases, so it cannot judge a new product until comparable purchase history exists. Small or blurred shelf text may need a closer photo or manual correction.

---

# SaaS Hosting, Auth, Backoffice & Functions Deployment

## 1. Recommended Low-Cost Stack (Free Start → Scales With Client Fees)

- **Frontend Hosting:** **Cloudflare Pages** ($0/month, unlimited bandwidth, commercial use allowed). Build command: `pnpm build`, output directory: `dist`. Security headers are already configured in `public/_headers`.
- **Auth & Free Email Confirmation:** **Firebase Authentication** ($0/month up to 50,000 MAU). Enable **Email/Password** and **Google** in Firebase Console → Authentication → Sign-in method, and add your Cloudflare Pages / custom domain to Authorized domains.
- **Database:** **Cloud Firestore** with IndexedDB multi-tab offline persistence (`persistentLocalCache`). Cloud Functions also maintain `monthlyAggregates/{YYYY-MM}` server-side rollup documents on sale/expense writes (reserved for future high-volume reporting). Fits ~40–50 small shops inside the free tier before pay-as-you-go kicks in.
- **Backend API & Billing Cron:** **Firebase Cloud Functions v2** (`functions/`, region `australia-southeast1`, Node 22) on the Blaze plan (includes 2M free invocations/month).
- **Store Transactional Emails:** **Resend** free tier (3,000 emails/month; upgrade to Pro or swap to Brevo's 9,000/month free tier as you grow).

## 2. Environment Variables (`.env.local` & Cloudflare Pages)

```env
VITE_ENABLE_AUTH=true
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=expenses-tracker-fec08.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=expenses-tracker-fec08
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_FUNCTIONS_REGION=australia-southeast1
VITE_SUPPORT_WHATSAPP=64210000000
VITE_SUPPORT_EMAIL=support@yourdomain.co.nz
```

## 3. Deploy Firestore Rules, Indexes & Cloud Functions

```bash
# 1. Deploy multi-tenant security rules & composite indexes
firebase deploy --only firestore:rules,firestore:indexes --project expenses-tracker-fec08

# 2. Configure server-side secrets / environment variables (never stored in browser bundles)
# Resend is bound via Firebase Secret Manager:
firebase functions:secrets:set RESEND_API_KEY --project expenses-tracker-fec08

# Optional Managed AI keys (read from functions/.env or Cloud Run env vars by managed-ai.ts;
# keep functions/.env out of Git):
#   OWNER_GEMINI_API_KEY=...
#   OWNER_OPENAI_API_KEY=...
#   OWNER_CLAUDE_API_KEY=...

# 3. Install & deploy Functions v2 (email dispatcher, billing cron, Managed AI proxy, monthly rollups)
cd functions && npm install && cd ..
firebase deploy --only functions --project expenses-tracker-fec08
```

## 4. Grant Platform Owner Access (`/admin` Backoffice & Managed AI Controls)

After registering and confirming your own email address in the app:

```bash
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json \
  node scripts/set-platform-owner.mjs your-owner-email@yourdomain.co.nz
```

Sign out and sign back in to refresh your ID token. You will now see the **Backoffice** button in the sidebar and the hidden **Managed AI (owner-funded)** controls.

## 5. Stripe Billing, Checkout, Customer Portal & Webhook Setup

The app integrates with **Stripe Billing** via Firebase Cloud Functions (`functions/src/stripe.ts`) using native `fetch` and HMAC-SHA256 webhook verification (no extra npm packages required). Manual NZ bank transfers continue to work alongside Stripe as a fallback.

### 5.1 Create Your Stripe Account & API Keys

1. Sign in to [Stripe Dashboard](https://dashboard.stripe.com) (set country to **New Zealand / NZD**).
2. Start in **Test mode** first so you can test the full checkout → webhook → auto-unlock flow safely.
3. Go to **Developers → API keys** and copy your **Secret key** (`sk_test_...` for testing, `sk_live_...` for production).

### 5.2 (Optional) Create Fixed Stripe Products & Prices

Stripe Checkout works out of the box using dynamic `price_data` from your Backoffice plan prices (`$19 / $33 / $59 / $99 NZD`). If you prefer fixed Stripe catalog prices (recommended for cleaner Stripe reports & Customer Portal plan switching):

1. In Stripe Dashboard → **Product catalog**, create products for your 4 Business Size tiers:
   - **Solo** — `$19.00 NZD/month` and `$190.00 NZD/year`
   - **Small Shop** — `$33.00 NZD/month` and `$330.00 NZD/year`
   - **Growth Shop** — `$59.00 NZD/month` and `$590.00 NZD/year`
   - **Multi-Site Pro** — `$99.00 NZD/month` and `$990.00 NZD/year`
2. Copy each `price_...` ID and paste it into **Backoffice (`/admin`) → Platform settings → Business plans & pricing** (`Stripe Monthly Price ID` / `Stripe Annual Price ID`), then click **Save**.
3. Optionally create promo codes under **Product catalog → Coupons** (e.g. `FOUNDING30` for 30% off for your first 10 local shops)—Checkout already has `allow_promotion_codes: true` enabled.

### 5.3 Enable the Stripe Customer Portal

1. Go to **Settings → Billing → Customer portal** in Stripe Dashboard.
2. Enable:
   - Update payment methods (cards, Apple Pay, Google Pay)
   - View invoice history & download PDF receipts
   - Switch plans (if using fixed Stripe Prices above)
   - Cancel subscriptions (set to **Cancel at end of billing period** so shops keep access through paid days)
3. Set the default return URL to `https://expenses-tracker-fec08.web.app/#/settings/billing` (or your custom domain) and click **Save changes**.

### 5.4 Configure Webhook Endpoint in Stripe

1. Go to **Developers → Webhooks → Add endpoint**.
2. Set the **Endpoint URL** to your deployed `stripeWebhook` function URL:
   ```text
   https://australia-southeast1-expenses-tracker-fec08.cloudfunctions.net/stripeWebhook
   ```
3. Select these **6 events**:
   - `checkout.session.completed`
   - `invoice.paid`
   - `invoice.payment_failed`
   - `customer.subscription.trial_will_end`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
4. Click **Add endpoint**, then click **Reveal** on **Signing secret** (`whsec_...`).

### 5.5 Add Stripe Environment Variables & Deploy Functions

Create `functions/.env` (never commit this file—ensure `.env` is ignored) or set the variables in Google Cloud Run / Cloud Functions environment config for project `expenses-tracker-fec08`:

```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

> Note: Keep `functions/.env` out of Git (`echo "functions/.env" >> .gitignore` if not already ignored). When switching from Test mode to Live mode, replace both values with your live `sk_live_...` and live webhook `whsec_...` and redeploy.

Deploy the functions & updated Firestore rules:

```bash
firebase deploy --only firestore:rules,functions --project expenses-tracker-fec08
```

### 5.6 Test End-to-End Before Going Live

1. Create a test Business workspace during onboarding (verify the Business Size selector updates the price and the 30-day trial disclaimer checkbox is required).
2. Open **Settings → Billing & Invoices** (or **Backoffice → Control → Billing → Generate Stripe pay link**) and click **Pay online with Stripe**.
3. Complete checkout with Stripe test card `4242 4242 4242 4242` (any future expiry & CVC).
4. Confirm:
   - Stripe Dashboard → Webhooks shows `200 OK` on `checkout.session.completed` and `invoice.paid`.
   - The workspace immediately switches to **Active** in real time (without reloading) and shows the paid invoice with a **PDF** link.
   - Clicking **Manage billing** opens the Stripe Customer Portal cleanly.
5. In **Backoffice (`/admin`)**, test **Block access** → verify the client browser immediately switches to the lock screen (`WorkspaceBlockedGate`) with **Pay online with Stripe** and **Download my data (JSON)**, then click **Enable project** to confirm instant unlock.

## 6. Blaze Cost Guardrails

Before onboarding paying shops on Firebase Blaze:
1. Open **Google Cloud Console → Billing → Budgets & alerts** for `expenses-tracker-fec08`.
2. Create alerts at **$5, $15, and $50/month** emailed to your owner address.
3. Keep per-store `monthlyRequestLimit` set on every Managed AI store so no single client can run up unexpected LLM token costs.

