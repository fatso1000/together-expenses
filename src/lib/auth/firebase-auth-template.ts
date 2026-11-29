import type {
  AuthProviderAdapter,
  AuthUser,
  EmailPasswordCredentials,
} from "@/lib/auth/types";
import { createGuestUser } from "@/lib/auth/local-guest-provider";

/**
 * Ready-to-wire Firebase Auth provider template.
 *
 * Activated automatically when `VITE_ENABLE_AUTH=true` is set in `.env.local`
 * and Email/Password + Google providers are enabled in Firebase Console.
 * Uses dynamic `import("firebase/auth")` so zero Firebase Auth bytes are bundled
 * while the app runs in zero-login local mode.
 */
export class FirebaseAuthProviderTemplate implements AuthProviderAdapter {
  readonly kind = "firebase" as const;
  readonly isEnabled = true;
  private currentUser: AuthUser = createGuestUser();
  private listeners = new Set<(user: AuthUser) => void>();

  private notify() {
    for (const listener of this.listeners) {
      listener(this.currentUser);
    }
  }

  private async getFirebaseAuth() {
    const [{ getApps, initializeApp }, authMod] = await Promise.all([
      import("firebase/app"),
      import("firebase/auth"),
    ]);

    const existing = getApps()[0];
    const app =
      existing ??
      initializeApp({
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "",
        authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "",
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "",
        appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "",
      });

    return {
      auth: authMod.getAuth(app),
      authMod,
    };
  }

  async init(): Promise<AuthUser> {
    const { auth, authMod } = await this.getFirebaseAuth();
    return new Promise<AuthUser>((resolve) => {
      let resolved = false;
      authMod.onAuthStateChanged(auth, (fbUser) => {
        if (fbUser) {
          this.currentUser = {
            uid: fbUser.uid,
            email: fbUser.email,
            displayName: fbUser.displayName,
            photoURL: fbUser.photoURL,
            isAnonymous: fbUser.isAnonymous,
            provider: "firebase",
          };
        } else {
          this.currentUser = createGuestUser();
        }
        this.notify();
        if (!resolved) {
          resolved = true;
          resolve(this.currentUser);
        }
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
    this.currentUser = {
      uid: result.user.uid,
      email: result.user.email,
      displayName: result.user.displayName,
      photoURL: result.user.photoURL,
      isAnonymous: false,
      provider: "firebase",
    };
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
    this.currentUser = {
      uid: result.user.uid,
      email: result.user.email,
      displayName: credentials.displayName?.trim() || result.user.displayName,
      photoURL: result.user.photoURL,
      isAnonymous: false,
      provider: "firebase",
    };
    this.notify();
    return this.currentUser;
  }

  async signInWithGoogle(): Promise<AuthUser> {
    const { auth, authMod } = await this.getFirebaseAuth();
    const provider = new authMod.GoogleAuthProvider();
    const result = await authMod.signInWithPopup(auth, provider);
    this.currentUser = {
      uid: result.user.uid,
      email: result.user.email,
      displayName: result.user.displayName,
      photoURL: result.user.photoURL,
      isAnonymous: false,
      provider: "firebase",
    };
    this.notify();
    return this.currentUser;
  }

  async signOut(): Promise<AuthUser> {
    const { auth, authMod } = await this.getFirebaseAuth();
    await authMod.signOut(auth);
    this.currentUser = createGuestUser();
    this.notify();
    return this.currentUser;
  }
}
