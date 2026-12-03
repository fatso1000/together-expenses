/**
 * Singleton Firebase App and Firestore initialization with multi-tab IndexedDB
 * offline persistence.
 *
 * Connected to:
 * - Used by `src/lib/workspace-cloud.ts`, `src/lib/cloud.ts`, and
 *   `src/lib/auth/firebase-auth-template.ts`.
 */
import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

const DEFAULT_FIREBASE_CONFIG = {
  apiKey:
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_FIREBASE_API_KEY || "AIzaSyAh72LBfBpJqjAOZm4zY4wlJ0t7kPwvU2c",
  authDomain:
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_FIREBASE_AUTH_DOMAIN || "expenses-tracker-fec08.firebaseapp.com",
  projectId:
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_FIREBASE_PROJECT_ID || "expenses-tracker-fec08",
  appId:
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_FIREBASE_APP_ID || "1:249381588839:web:be7ba242ccbe4083d429c2",
};

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) return cachedApp;
  const existing = getApps()[0];
  cachedApp = existing ?? initializeApp(DEFAULT_FIREBASE_CONFIG);
  return cachedApp;
}

/**
 * Returns the shared Firestore instance configured with IndexedDB multi-tab
 * offline persistence in browser environments, removing the 5MB localStorage
 * bottleneck for medium business workspaces.
 */
export function getSharedFirestore(): Firestore {
  if (cachedDb) return cachedDb;
  const app = getFirebaseApp();
  if (typeof window !== "undefined" && typeof indexedDB !== "undefined") {
    try {
      cachedDb = initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
      return cachedDb;
    } catch {
      // Firestore may already be initialized in HMR or tests
    }
  }
  cachedDb = getFirestore(app);
  return cachedDb;
}
