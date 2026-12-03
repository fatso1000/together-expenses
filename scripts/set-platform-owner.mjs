#!/usr/bin/env node
/**
 * Grants or revokes the `platformOwner` custom claim and `users/{uid}.platformRole`
 * for a Firebase Auth user so they can access the Platform Owner Backoffice (`/admin`)
 * and Owner-Supported Managed AI controls.
 *
 * When to run: Manually by a project operator when provisioning or revoking a platform owner.
 * Prerequisites: `GOOGLE_APPLICATION_CREDENTIALS` pointing to a Firebase service-account JSON,
 * and `functions/node_modules` installed (`firebase-admin` is resolved from `functions/package.json`).
 * Example:
 *   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json \
 *     node scripts/set-platform-owner.mjs owner@yourdomain.com
 * To revoke:
 *   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json \
 *     node scripts/set-platform-owner.mjs owner@yourdomain.com --revoke
 *
 * Connects to:
 * - `firestore.rules` (`isPlatformOwner()` checks `platformOwner == true` or `platformRole == 'platform_owner'`).
 * - `src/stores/workspace.ts` and `src/main.ts` (`/admin` route guard for `src/views/AdminBackoffice.vue`).
 */
import { createRequire } from "node:module";
import process from "node:process";

// Resolve `firebase-admin` from `functions/package.json` since the root app only uses the client SDK.
const requireFromFunctions = createRequire(
  new URL("../functions/package.json", import.meta.url),
);
const { initializeApp, applicationDefault } =
  requireFromFunctions("firebase-admin/app");
const { getAuth } = requireFromFunctions("firebase-admin/auth");
const { getFirestore } = requireFromFunctions("firebase-admin/firestore");

const email = process.argv[2];
const revoke = process.argv.includes("--revoke");

if (!email || !email.includes("@")) {
  console.error("Usage: node scripts/set-platform-owner.mjs <email> [--revoke]");
  process.exit(1);
}

initializeApp({ credential: applicationDefault() });
const auth = getAuth();
const db = getFirestore();

const user = await auth.getUserByEmail(email.trim().toLowerCase());
const platformOwner = !revoke;

// Preserve existing custom claims while updating platform owner flags checked by `firestore.rules`.
await auth.setCustomUserClaims(user.uid, {
  ...(user.customClaims ?? {}),
  platformOwner,
  platformRole: platformOwner ? "platform_owner" : "user",
});

// Mirror `platformRole` into the Firestore user directory so `/admin` and profile reads stay in sync.
await db.collection("users").doc(user.uid).set(
  {
    uid: user.uid,
    email: user.email ?? email,
    displayName: user.displayName ?? email.split("@")[0],
    emailVerified: Boolean(user.emailVerified),
    platformRole: platformOwner ? "platform_owner" : "user",
    lastLoginAt: Date.now(),
  },
  { merge: true },
);

console.log(
  `${platformOwner ? "Granted" : "Revoked"} platformOwner claim for ${user.email} (${user.uid}). Ask the user to sign out and back in to refresh their ID token.`,
);
