import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";
import {
  createAuthProvider,
  type AuthStatus,
  type AuthUser,
  type EmailPasswordCredentials,
} from "@/lib/auth";

export const useAuth = defineStore("auth", () => {
  const provider = createAuthProvider();
  const user = ref<AuthUser>(provider.getCurrentUser());
  const status = shallowRef<AuthStatus>(
    provider.isEnabled ? "loading" : "guest",
  );
  const authModalOpen = shallowRef(false);
  const authModalTab = shallowRef<"signin" | "signup">("signin");
  const busy = shallowRef(false);
  const error = shallowRef("");

  const isAuthEnabled = computed(() => provider.isEnabled);
  const isAuthenticated = computed(
    () => !user.value.isAnonymous && status.value === "authenticated",
  );

  provider.onAuthStateChanged((nextUser) => {
    user.value = nextUser;
    status.value = nextUser.isAnonymous ? "guest" : "authenticated";
  });

  if (provider.isEnabled) {
    void provider.init().catch((reason) => {
      status.value = "guest";
      error.value = reason instanceof Error ? reason.message : "Auth init failed";
    });
  }

  function openAuthModal(tab: "signin" | "signup" = "signin") {
    authModalTab.value = tab;
    error.value = "";
    authModalOpen.value = true;
  }

  function closeAuthModal() {
    authModalOpen.value = false;
    error.value = "";
  }

  async function signInWithEmail(credentials: EmailPasswordCredentials) {
    busy.value = true;
    error.value = "";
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
    try {
      await provider.signUpWithEmail(credentials);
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

  async function signOut() {
    busy.value = true;
    error.value = "";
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
    authModalOpen,
    authModalTab,
    busy,
    error,
    openAuthModal,
    closeAuthModal,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut,
  };
});
