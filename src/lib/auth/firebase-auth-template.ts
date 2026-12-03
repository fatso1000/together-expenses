/**
 * Production Firebase Authentication provider with free built-in email
 * confirmation (`sendEmailVerification`), password reset, Google Sign-In,
 * and Platform Owner custom-claim resolution (`platformOwner: true`).
 * Activated automatically when `VITE_ENABLE_AUTH=true`.
 *
 * Connected to:
 * - Instantiated by `src/lib/auth/index.ts` and consumed by `src/stores/auth.ts`.
 * - Uses `getFirebaseApp` from `src/lib/firebase-client.ts` and `PlatformRole` from `src/lib/saas-types.ts`.
 */
import type {
  AuthProviderAdapter,
  AuthUser,
  EmailPasswordCredentials,
} from "@/lib/auth/types";
import type { PlatformRole } from "@/lib/saas-types";
import { createGuestUser } from "@/lib/auth/local-guest-provider";
import { getFirebaseApp } from "@/lib/firebase-client";

export class FirebaseAuthProviderTemplate implements AuthProviderAdapter {
  readonly kind = "firebase" as const;
  readonly isEnabled = true;
  private currentUser: AuthUser = createGuestUser();
  private listeners = new Set<(user: AuthUser) => void>();
  private authUnsub: (() => void) | null = null;
  private authEventSeq = 0;

  private notify() {
    for (const listener of this.listeners) {
      listener(this.currentUser);
    }
  }

  private async getFirebaseAuth() {
    const authMod = await import("firebase/auth");
    const app = getFirebaseApp();
    return {
      auth: authMod.getAuth(app),
      authMod,
    };
  }

  private async mapFirebaseUser(
    fbUser: import("firebase/auth").User | null,
    forceRefreshToken = false,
  ): Promise<AuthUser> {
    if (!fbUser) {
      return createGuestUser();
    }
    let platformRole: PlatformRole = "user";
    try {
      const tokenResult = await fbUser.getIdTokenResult(forceRefreshToken);
      if (
        tokenResult.claims?.platformOwner === true ||
        tokenResult.claims?.platformRole === "platform_owner"
      ) {
        platformRole = "platform_owner";
      }
    } catch {
      // Fallback to standard user claim if token lookup fails offline
    }
    return {
      uid: fbUser.uid,
      email: fbUser.email,
      displayName: fbUser.displayName,
      photoURL: fbUser.photoURL,
      emailVerified: Boolean(fbUser.emailVerified),
      platformRole,
      isAnonymous: fbUser.isAnonymous,
      provider: "firebase",
    };
  }

  async init(): Promise<AuthUser> {
    const { auth, authMod } = await this.getFirebaseAuth();
    this.authUnsub?.();
    this.authUnsub = null;
    return new Promise<AuthUser>((resolve) => {
      let resolved = false;
      this.authUnsub = authMod.onAuthStateChanged(auth, (fbUser) => {
        const eventSeq = ++this.authEventSeq;
        void (async () => {
          const mapped = await this.mapFirebaseUser(fbUser);
          // Discard out-of-order `getIdTokenResult()` completions when auth state changes rapidly.
          if (eventSeq !== this.authEventSeq) return;
          this.currentUser = mapped;
          this.notify();
          if (!resolved) {
            resolved = true;
            resolve(this.currentUser);
          }
        })();
      });
    });
  }

  getCurrentUser(): AuthUser {
    return this.currentUser;
  }

  onAuthStateChanged(listener: (user: AuthUser) => void): () => void {
    this.listeners.add(listener);
    listener(this.currentUser);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async signInWithEmail(credentials: EmailPasswordCredentials): Promise<AuthUser> {
    const { auth, authMod } = await this.getFirebaseAuth();
    const result = await authMod.signInWithEmailAndPassword(
      auth,
      credentials.email.trim(),
      credentials.password,
    );
    this.currentUser = await this.mapFirebaseUser(result.user, true);
    this.notify();
    return this.currentUser;
  }

  async signUpWithEmail(credentials: EmailPasswordCredentials): Promise<AuthUser> {
    const { auth, authMod } = await this.getFirebaseAuth();
    const result = await authMod.createUserWithEmailAndPassword(
      auth,
      credentials.email.trim(),
      credentials.password,
    );
    if (credentials.displayName?.trim()) {
      await authMod.updateProfile(result.user, {
        displayName: credentials.displayName.trim(),
      });
    }
    // Free built-in Firebase email confirmation
    try {
      await authMod.sendEmailVerification(result.user, {
        url: typeof window !== "undefined" ? window.location.origin : "https://expenses-tracker-fec08.web.app",
      });
    } catch {
      // User can retry sending confirmation email from the verification gate
    }
    this.currentUser = await this.mapFirebaseUser(result.user, true);
    this.notify();
    return this.currentUser;
  }

  async signInWithGoogle(): Promise<AuthUser> {
    const { auth, authMod } = await this.getFirebaseAuth();
    const provider = new authMod.GoogleAuthProvider();
    const result = await authMod.signInWithPopup(auth, provider);
    this.currentUser = await this.mapFirebaseUser(result.user, true);
    this.notify();
    return this.currentUser;
  }

  async sendEmailVerification(): Promise<void> {
    const { auth, authMod } = await this.getFirebaseAuth();
    if (!auth.currentUser) {
      throw new Error("Sign in first to send a verification email.");
    }
    await authMod.sendEmailVerification(auth.currentUser, {
      url: typeof window !== "undefined" ? window.location.origin : "https://expenses-tracker-fec08.web.app",
    });
  }

  async reloadUser(): Promise<AuthUser> {
    const { auth } = await this.getFirebaseAuth();
    if (!auth.currentUser) {
      this.currentUser = createGuestUser();
      this.notify();
      return this.currentUser;
    }
    await auth.currentUser.reload();
    this.currentUser = await this.mapFirebaseUser(auth.currentUser, true);
    this.notify();
    return this.currentUser;
  }

  async sendPasswordReset(email: string): Promise<void> {
    const { auth, authMod } = await this.getFirebaseAuth();
    await authMod.sendPasswordResetEmail(auth, email.trim());
  }

  async signOut(): Promise<AuthUser> {
    const { auth, authMod } = await this.getFirebaseAuth();
    await authMod.signOut(auth);
    this.currentUser = createGuestUser();
    this.notify();
    return this.currentUser;
  }
}
