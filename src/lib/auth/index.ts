import type { AuthProviderAdapter } from "@/lib/auth/types";
import { LocalGuestAuthProvider } from "@/lib/auth/local-guest-provider";
import { FirebaseAuthProviderTemplate } from "@/lib/auth/firebase-auth-template";

export * from "@/lib/auth/types";
export { LocalGuestAuthProvider, createGuestUser } from "@/lib/auth/local-guest-provider";
export { FirebaseAuthProviderTemplate } from "@/lib/auth/firebase-auth-template";

export function isAuthFeatureEnabled(): boolean {
  try {
    const flag = (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_ENABLE_AUTH;
    return flag === "true";
  } catch {
    return false;
  }
}

export function createAuthProvider(): AuthProviderAdapter {
  if (isAuthFeatureEnabled()) {
    return new FirebaseAuthProviderTemplate();
  }
  return new LocalGuestAuthProvider();
}
