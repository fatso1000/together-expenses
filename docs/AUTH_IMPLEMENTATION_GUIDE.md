# Authentication Implementation Guide (Future Login Template)

The application currently runs **100% login-free** using `LocalGuestAuthProvider` (`src/lib/auth/local-guest-provider.ts`) and optional end-to-end encrypted private sync links (`src/lib/cloud.ts`).

When you are ready to introduce user accounts (for SaaS billing, cloud backups without private links, or multi-staff Business access), the auth boundary is already wired in `src/lib/auth/`, `src/stores/auth.ts`, `src/components/auth/AccountBadge.vue`, and `src/components/auth/AuthModal.vue`.

---

## Step 1: Enable Firebase Authentication in Firebase Console

1. Open the Firebase Console for project `expenses-tracker-fec08`.
2. Navigate to **Authentication → Sign-in method**.
3. Enable **Email/Password** and **Google** providers.
4. Add your production domain (`expenses-tracker-fec08.web.app` and any custom domain) to **Authorized domains**.

## Step 2: Enable the Feature Flag

Add the following variables to `.env.local` (and your CI/hosting build environment):

```env
VITE_ENABLE_AUTH=true
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=expenses-tracker-fec08.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=expenses-tracker-fec08
VITE_FIREBASE_APP_ID=...
```

When `VITE_ENABLE_AUTH=true`, `createAuthProvider()` (`src/lib/auth/index.ts`) automatically switches from `LocalGuestAuthProvider` to `FirebaseAuthProviderTemplate` (`src/lib/auth/firebase-auth-template.ts`).

## Step 3: Deploy Authenticated Firestore Rules

Uncomment the `users/{uid}` section in `firestore.rules`:

```firestore
match /users/{uid}/records/{recordId} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```

## Step 4: Migrate Local Data on First Sign-In

1. Read the current local `AppData` snapshot via `readData(localStorage)`.
2. Write the snapshot into `users/{uid}/records/*` using the same batched encryption/upload pattern already implemented in `src/lib/cloud.ts`.
3. Keep `localStorage` as an offline cache and subscribe to `users/{uid}/records` via `onSnapshot`.
4. (Optional for Business Tier) Add a `businesses/{businessId}/members/{uid}` role document (`owner | cashier`) to grant staff access to `/sales` without exposing `/reports` or `/settings`.
