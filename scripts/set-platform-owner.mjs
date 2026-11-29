#!/usr/bin/env node
/**
 * Grants or revokes the `platformOwner` custom claim for a Firebase Auth user
 * so they can access the Platform Owner Backoffice (`/admin`) and Owner-Supported
 * Managed AI controls.
 *
 * Usage:
 *   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json \
 *     node scripts/set-platform-owner.mjs owner@yourdomain.com
 *
 * To revoke:
 *   node scripts/set-platform-owner.mjs owner@yourdomain.com --revoke
 */
import { createRequire } from "node:module";
import process from "node:process";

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

await auth.setCustomUserClaims(user.uid, {
  ...(user.customClaims ?? {}),
  platformOwner,
  platformRole: platformOwner ? "platform_owner" : "user",
});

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
