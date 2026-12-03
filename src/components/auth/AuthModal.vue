<template>
  <Dialog
    v-model:visible="auth.authModalOpen"
    modal
    :draggable="false"
    class="w-full! max-w-md!"
    :header="auth.isAuthEnabled ? modalHeading : t('auth.localModeLabel')"
  >
    <div v-if="!auth.isAuthEnabled" class="space-y-4">
      <div class="flex items-start gap-3 p-3.5 rounded-xl bg-[var(--success-bg)] border border-[var(--success-border)]">
        <ShieldCheck :size="20" class="text-accent shrink-0 mt-0.5" />
        <div class="space-y-1">
          <p class="text-sm font-semibold text-text m-0">
            {{ t("auth.localModeHeading") }}
          </p>
          <p class="text-xs text-muted m-0 leading-relaxed">
            {{ t("auth.localModeDescription") }}
          </p>
        </div>
      </div>

      <p class="text-xs text-muted m-0 leading-relaxed">
        {{ t("auth.templateNotice") }}
      </p>

      <div class="flex justify-end gap-2 pt-2">
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          @click="auth.closeAuthModal()"
        >
          {{ t("common.close") }}
        </Button>
      </div>
    </div>

    <div v-else class="space-y-4">
      <SelectButton
        v-if="auth.authModalTab !== 'reset'"
        v-model="auth.authModalTab"
        :options="tabOptions"
        optionLabel="label"
        optionValue="value"
        :allowEmpty="false"
        fluid
      />

      <Message v-if="auth.error" severity="error" :closable="false">
        {{ auth.error }}
      </Message>

      <Message v-if="auth.notice" severity="success" :closable="false">
        {{ auth.notice }}
      </Message>

      <!-- Forgot Password View -->
      <form
        v-if="auth.authModalTab === 'reset'"
        class="grid gap-3.5"
        @submit.prevent="handlePasswordReset"
      >
        <p class="text-xs text-muted m-0 leading-relaxed">
          {{ t("auth.resetPasswordHint") }}
        </p>

        <div class="flex flex-col gap-1.5">
          <label for="auth-reset-email" class="text-xs font-semibold text-muted">
            {{ t("auth.emailLabel") }}
          </label>
          <InputText
            id="auth-reset-email"
            v-model="email"
            type="email"
            autocomplete="email"
            required
            fluid
          />
        </div>

        <Button
          type="submit"
          severity="primary"
          class="min-h-11"
          :disabled="auth.busy"
          fluid
        >
          {{ t("auth.sendResetLink") }}
        </Button>

        <Button
          type="button"
          severity="secondary"
          variant="text"
          size="small"
          @click="auth.authModalTab = 'signin'"
        >
          {{ t("auth.backToSignIn") }}
        </Button>
      </form>

      <!-- Sign In / Sign Up View -->
      <form v-else class="grid gap-3.5" @submit.prevent="handleSubmit">
        <div v-if="auth.authModalTab === 'signup'" class="flex flex-col gap-1.5">
          <label for="auth-display-name" class="text-xs font-semibold text-muted">
            {{ t("auth.nameLabel") }}
          </label>
          <InputText
            id="auth-display-name"
            v-model="displayName"
            autocomplete="name"
            required
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="auth-email" class="text-xs font-semibold text-muted">
            {{ t("auth.emailLabel") }}
          </label>
          <InputText
            id="auth-email"
            v-model="email"
            type="email"
            autocomplete="email"
            required
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <div class="flex items-center justify-between gap-2">
            <label for="auth-password" class="text-xs font-semibold text-muted">
              {{ t("auth.passwordLabel") }}
            </label>
            <Button
              v-if="auth.authModalTab === 'signin'"
              type="button"
              variant="link"
              size="small"
              class="p-0! h-auto! text-xs!"
              @click="auth.authModalTab = 'reset'"
            >
              {{ t("auth.forgotPassword") }}
            </Button>
          </div>
          <Password
            v-model="password"
            inputId="auth-password"
            :feedback="auth.authModalTab === 'signup'"
            toggleMask
            :autocomplete="auth.authModalTab === 'signup' ? 'new-password' : 'current-password'"
            required
            fluid
          />
        </div>

        <p
          v-if="auth.authModalTab === 'signup'"
          class="text-[11px] text-muted m-0 leading-relaxed"
        >
          {{ t("auth.verificationSentHint") }}
        </p>

        <Button
          type="submit"
          severity="primary"
          class="min-h-11"
          :disabled="auth.busy"
          fluid
        >
          {{
            auth.authModalTab === "signup"
              ? t("auth.createAccount")
              : t("auth.signIn")
          }}
        </Button>

        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          class="min-h-11"
          :disabled="auth.busy"
          fluid
          @click="auth.signInWithGoogle()"
        >
          {{ t("auth.continueWithGoogle") }}
        </Button>
      </form>
    </div>
  </Dialog>
</template>

<script setup lang="ts">
/**
 * Modal dialog for Firebase Email/Password sign-in, registration, password
 * reset, Google OAuth, and local-mode explanation when auth is unconfigured.
 *
 * Connected to:
 * - Rendered globally in `App.vue`, controlled by `auth.authModalOpen`.
 * - Calls authentication actions on `useAuth` (`src/stores/auth.ts`).
 */
import { computed, shallowRef, watch } from "vue";
import { ShieldCheck } from "lucide-vue-next";
import Dialog from "primevue/dialog";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Password from "primevue/password";
import SelectButton from "primevue/selectbutton";
import { useAuth } from "@/stores/auth";
import { useI18n } from "@/lib/i18n";

const auth = useAuth();
const { t } = useI18n();

const email = shallowRef("");
const password = shallowRef("");
const displayName = shallowRef("");

// Clear sensitive password input on modal close and reset stale feedback when switching tabs.
watch(
  () => auth.authModalOpen,
  (isOpen) => {
    if (!isOpen) {
      password.value = "";
    }
  },
);

watch(
  () => auth.authModalTab,
  () => {
    auth.error = "";
    auth.notice = "";
    password.value = "";
  },
);

const modalHeading = computed(() =>
  auth.authModalTab === "reset"
    ? t("auth.resetPasswordTitle")
    : t("auth.accountTitle"),
);

const tabOptions = computed(() => [
  { label: t("auth.signIn"), value: "signin" as const },
  { label: t("auth.signUp"), value: "signup" as const },
]);

async function handleSubmit() {
  if (auth.authModalTab === "signup") {
    await auth.signUpWithEmail({
      email: email.value,
      password: password.value,
      displayName: displayName.value,
    });
  } else {
    await auth.signInWithEmail({
      email: email.value,
      password: password.value,
    });
  }
}

async function handlePasswordReset() {
  if (!email.value.trim()) return;
  await auth.sendPasswordReset(email.value);
}
</script>
