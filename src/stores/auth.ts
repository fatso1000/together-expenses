/**
 * Authentication session store: manages current user identity, email verification
 * status/cooldown, platform-owner role, and Auth modal UI state.
 *
 * Persistence: Delegates session persistence to `src/lib/auth.ts` (Firebase Auth SDK
 * when configured, or local guest mode). Modal/busy/error refs are ephemeral.
 * Connected to:
 * - Consumed by `App.vue`, `AuthModal.vue`, `EmailVerificationGate.vue`, `AccountBadge.vue`, and `SidebarAccountMenu.vue`.
 * - Observed by `src/stores/workspace.ts` and `src/stores/expenses.ts` to trigger cloud bootstrap on sign-in.
 */
import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";
import {
  createAuthProvider,
  type AuthStatus,
  type AuthUser,
  type EmailPasswordCredentials,
} from "@/lib/auth";

export const useAuth = defineStore("auth", () => {
  // --- Auth Provider & Reactive Session State ---
  const provider = createAuthProvider();
  const user = ref<AuthUser>(provider.getCurrentUser());
  const status = shallowRef<AuthStatus>(
    provider.isEnabled ? "loading" : "guest",
  );
  const authModalOpen = shallowRef(false);
  const authModalTab = shallowRef<"signin" | "signup" | "reset">("signin");
  const busy = shallowRef(false);
  const error = shallowRef("");
  const notice = shallowRef("");
  const verificationCooldownSec = shallowRef(0);

  let cooldownTimer: ReturnType<typeof setInterval> | null = null;

  const isAuthEnabled = computed(() => provider.isEnabled);
  const isAuthenticated = computed(
    () => !user.value.isAnonymous && status.value === "authenticated",
  );
  const isEmailVerified = computed(() =>
    isAuthenticated.value ? user.value.emailVerified : true,
  );
  const needsEmailVerification = computed(
    () => isAuthEnabled.value && isAuthenticated.value && !user.value.emailVerified,
  );
  const isPlatformOwner = computed(
    () => isAuthenticated.value && user.value.platformRole === "platform_owner",
  );

  // --- Auth Initialization & Listener ---
  // Wait for `provider.init()` to settle before marking an anonymous callback as `"guest"`
  // so returning Firebase users do not flash a guest state on initial page load.
  let authInitialized = !provider.isEnabled;

  provider.onAuthStateChanged((nextUser) => {
    user.value = nextUser;
    if (!authInitialized && nextUser.isAnonymous) {
      return;
    }
    status.value = nextUser.isAnonymous ? "guest" : "authenticated";
  });

  if (provider.isEnabled) {
    void provider
      .init()
      .then((initialUser) => {
        authInitialized = true;
        user.value = initialUser;
        status.value = initialUser.isAnonymous ? "guest" : "authenticated";
      })
      .catch((reason) => {
        authInitialized = true;
        status.value = "guest";
        error.value = reason instanceof Error ? reason.message : "Auth init failed";
      });
  }

  // --- Verification Cooldown & Modal Controls ---
  function startVerificationCooldown(seconds = 60) {
    if (cooldownTimer) clearInterval(cooldownTimer);
    verificationCooldownSec.value = seconds;
    cooldownTimer = setInterval(() => {
      if (verificationCooldownSec.value <= 1) {
        verificationCooldownSec.value = 0;
        if (cooldownTimer) {
          clearInterval(cooldownTimer);
          cooldownTimer = null;
        }
      } else {
        verificationCooldownSec.value -= 1;
      }
    }, 1000);
  }

  function openAuthModal(tab: "signin" | "signup" | "reset" = "signin") {
    authModalTab.value = tab;
    error.value = "";
    notice.value = "";
    authModalOpen.value = true;
  }

  function closeAuthModal() {
    authModalOpen.value = false;
    error.value = "";
    notice.value = "";
  }

  // --- Authentication Actions ---
  async function signInWithEmail(credentials: EmailPasswordCredentials) {
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
      await provider.signInWithEmail(credentials);
      authModalOpen.value = false;
    } catch (reason) {
      error.value = reason instanceof Error ? reason.message : "Sign-in failed.";
    } finally {
      busy.value = false;
    }
  }

  async function signUpWithEmail(credentials: EmailPasswordCredentials) {
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
      await provider.signUpWithEmail(credentials);
      startVerificationCooldown(60);
      authModalOpen.value = false;
    } catch (reason) {
      error.value = reason instanceof Error ? reason.message : "Sign-up failed.";
    } finally {
      busy.value = false;
    }
  }

  async function signInWithGoogle() {
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
      await provider.signInWithGoogle();
      authModalOpen.value = false;
    } catch (reason) {
      error.value =
        reason instanceof Error ? reason.message : "Google sign-in failed.";
    } finally {
      busy.value = false;
    }
  }

  async function sendVerificationEmail() {
    if (verificationCooldownSec.value > 0) return;
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
      await provider.sendEmailVerification();
      notice.value = "Confirmation email sent. Check your inbox and spam folder.";
      startVerificationCooldown(60);
    } catch (reason) {
      error.value =
        reason instanceof Error
          ? reason.message
          : "Could not send confirmation email.";
    } finally {
      busy.value = false;
    }
  }

  async function checkEmailVerification(): Promise<boolean> {
    busy.value = true;
    error.value = "";
    try {
      const updated = await provider.reloadUser();
      if (!updated.emailVerified) {
        notice.value = "Email is still unverified. Click the link in your inbox first.";
      }
      return updated.emailVerified;
    } catch (reason) {
      error.value =
        reason instanceof Error ? reason.message : "Could not check verification status.";
      return false;
    } finally {
      busy.value = false;
    }
  }

  async function sendPasswordReset(email: string) {
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
      await provider.sendPasswordReset(email);
      notice.value = "Password reset link sent to your email.";
    } catch (reason) {
      error.value =
        reason instanceof Error ? reason.message : "Password reset failed.";
    } finally {
      busy.value = false;
    }
  }

  async function signOut() {
    busy.value = true;
    error.value = "";
    notice.value = "";
    if (cooldownTimer) {
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
    verificationCooldownSec.value = 0;
    try {
      await provider.signOut();
    } catch (reason) {
      error.value = reason instanceof Error ? reason.message : "Sign-out failed.";
    } finally {
      busy.value = false;
    }
  }

  return {
    user,
    status,
    isAuthEnabled,
    isAuthenticated,
    isEmailVerified,
    needsEmailVerification,
    isPlatformOwner,
    authModalOpen,
    authModalTab,
    busy,
    error,
    notice,
    verificationCooldownSec,
    openAuthModal,
    closeAuthModal,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    sendVerificationEmail,
    checkEmailVerification,
    sendPasswordReset,
    signOut,
  };
});
