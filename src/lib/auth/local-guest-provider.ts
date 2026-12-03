/**
 * Zero-login local guest auth provider used when `VITE_ENABLE_AUTH` is unset or false.
 * Persists a stable local device UID in `localStorage` with zero network calls.
 *
 * Connected to:
 * - Instantiated by `src/lib/auth/index.ts` and used as the fallback user in
 *   `firebase-auth-template.ts` and `src/stores/auth.ts`.
 */
import type {
  AuthProviderAdapter,
  AuthUser,
  EmailPasswordCredentials,
} from "@/lib/auth/types";

const LOCAL_GUEST_UID_KEY = "together-local-guest-uid";

function resolveGuestUid(): string {
  try {
    if (typeof localStorage !== "undefined") {
      const existing = localStorage.getItem(LOCAL_GUEST_UID_KEY);
      if (existing && existing.trim()) return existing;
      const created = `guest-${crypto.randomUUID()}`;
      localStorage.setItem(LOCAL_GUEST_UID_KEY, created);
      return created;
    }
  } catch {
    // Fallback for restricted storage environments
  }
  return "guest-local";
}

export function createGuestUser(): AuthUser {
  return {
    uid: resolveGuestUid(),
    email: null,
    displayName: "Local Device",
    photoURL: null,
    emailVerified: true,
    platformRole: "user",
    isAnonymous: true,
    provider: "guest",
  };
}

/**
 * Active zero-login provider used when VITE_ENABLE_AUTH is unset/false.
 * Keeps the app 100% local-first with zero network calls or login walls.
 */
export class LocalGuestAuthProvider implements AuthProviderAdapter {
  readonly kind = "guest" as const;
  readonly isEnabled = false;
  private user: AuthUser = createGuestUser();
  private listeners = new Set<(user: AuthUser) => void>();

  async init(): Promise<AuthUser> {
    this.user = createGuestUser();
    return this.user;
  }

  getCurrentUser(): AuthUser {
    return this.user;
  }

  onAuthStateChanged(listener: (user: AuthUser) => void): () => void {
    this.listeners.add(listener);
    listener(this.user);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async signInWithEmail(_credentials: EmailPasswordCredentials): Promise<AuthUser> {
    throw new Error(
      "User login is not enabled yet. Set VITE_ENABLE_AUTH=true and follow SETUP.md.",
    );
  }

  async signUpWithEmail(_credentials: EmailPasswordCredentials): Promise<AuthUser> {
    throw new Error(
      "User accounts are not enabled yet. Set VITE_ENABLE_AUTH=true and follow SETUP.md.",
    );
  }

  async signInWithGoogle(): Promise<AuthUser> {
    throw new Error(
      "Google Sign-In is not enabled yet. Set VITE_ENABLE_AUTH=true and follow SETUP.md.",
    );
  }

  async sendEmailVerification(): Promise<void> {
    // Local guest accounts require no email confirmation
  }

  async reloadUser(): Promise<AuthUser> {
    return this.user;
  }

  async sendPasswordReset(_email: string): Promise<void> {
    throw new Error("Password reset requires Firebase Authentication (VITE_ENABLE_AUTH=true).");
  }

  async signOut(): Promise<AuthUser> {
    this.user = createGuestUser();
    for (const listener of this.listeners) {
      listener(this.user);
    }
    return this.user;
  }
}
