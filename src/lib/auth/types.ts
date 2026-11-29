export type AuthProviderKind = "guest" | "firebase";

export type AuthStatus = "guest" | "loading" | "authenticated";

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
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
  signOut(): Promise<AuthUser>;
}
