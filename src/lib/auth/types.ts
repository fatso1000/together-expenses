/**
 * Auth adapter contracts (`AuthUser`, `AuthStatus`, `AuthProviderAdapter`) shared by
 * guest and Firebase auth providers.
 *
 * Connected to:
 * - Implemented by `src/lib/auth/local-guest-provider.ts` and `firebase-auth-template.ts`.
 * - Consumed by `src/stores/auth.ts`, `src/stores/workspace.ts`, and `src/lib/saas-types.ts`.
 */
import type { PlatformRole } from "@/lib/saas-types";

export type AuthProviderKind = "guest" | "firebase";

export type AuthStatus = "guest" | "loading" | "authenticated";

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  platformRole: PlatformRole;
  isAnonymous: boolean;
  provider: AuthProviderKind;
}

export interface EmailPasswordCredentials {
  email: string;
  password: string;
  displayName?: string;
}

export interface AuthProviderAdapter {
  readonly kind: AuthProviderKind;
  readonly isEnabled: boolean;
  init(): Promise<AuthUser>;
  getCurrentUser(): AuthUser;
  onAuthStateChanged(listener: (user: AuthUser) => void): () => void;
  signInWithEmail(credentials: EmailPasswordCredentials): Promise<AuthUser>;
  signUpWithEmail(credentials: EmailPasswordCredentials): Promise<AuthUser>;
  signInWithGoogle(): Promise<AuthUser>;
  sendEmailVerification(): Promise<void>;
  reloadUser(): Promise<AuthUser>;
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<AuthUser>;
}
