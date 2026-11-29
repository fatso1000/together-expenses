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
- **Database:** **Cloud Firestore** with IndexedDB multi-tab offline persistence (`persistentLocalCache`) and pre-computed `monthlyAggregates/{YYYY-MM}` rollups. Fits ~40–50 small shops inside the free tier before pay-as-you-go kicks in.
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

# 2. Configure server-side secrets (never stored in browser bundles)
firebase functions:secrets:set RESEND_API_KEY --project expenses-tracker-fec08
firebase functions:secrets:set OWNER_GEMINI_API_KEY --project expenses-tracker-fec08
# Optional if using OpenAI or Claude for owner-funded Managed AI:
firebase functions:secrets:set OWNER_OPENAI_API_KEY --project expenses-tracker-fec08
firebase functions:secrets:set OWNER_CLAUDE_API_KEY --project expenses-tracker-fec08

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

## 5. Blaze Cost Guardrails

Before onboarding paying shops on Firebase Blaze:
1. Open **Google Cloud Console → Billing → Budgets & alerts** for `expenses-tracker-fec08`.
2. Create alerts at **$5, $15, and $50/month** emailed to your owner address.
3. Keep per-store `monthlyRequestLimit` set on every Managed AI store so no single client can run up unexpected LLM token costs.

