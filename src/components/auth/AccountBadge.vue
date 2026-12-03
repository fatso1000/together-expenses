<template>
  <div class="w-full">
    <Button
      v-if="auth.isAuthEnabled && auth.isAuthenticated"
      type="button"
      variant="text"
      severity="secondary"
      class="w-full! justify-start! gap-2! px-2.5! py-2!"
      :aria-label="t('auth.signOut')"
      :title="auth.user.email || auth.user.displayName || t('auth.account')"
      @click="auth.signOut()"
    >
      <UserCheck :size="18" class="shrink-0 text-accent" />
      <div v-if="expanded" class="flex flex-col items-start min-w-0">
        <span class="text-xs font-semibold text-text truncate max-w-[140px]">
          {{ auth.user.displayName || auth.user.email }}
        </span>
        <span class="text-[10px] text-muted">{{ t("auth.signOut") }}</span>
      </div>
    </Button>

    <Button
      v-else-if="auth.isAuthEnabled"
      type="button"
      variant="text"
      severity="secondary"
      class="w-full! justify-start! gap-2! px-2.5! py-2!"
      :aria-label="t('auth.signIn')"
      :title="t('auth.signIn')"
      @click="auth.openAuthModal('signin')"
    >
      <LogIn :size="18" class="shrink-0 text-accent" />
      <span v-if="expanded" class="text-xs font-semibold text-text truncate">
        {{ t("auth.signIn") }}
      </span>
    </Button>

    <Button
      v-else
      type="button"
      variant="text"
      severity="secondary"
      class="w-full! justify-start! gap-2! px-2.5! py-2!"
      :aria-label="t('auth.localModeLabel')"
      :title="t('auth.localModeTooltip')"
      @click="auth.openAuthModal('signin')"
    >
      <ShieldCheck :size="18" class="shrink-0 text-accent" />
      <div v-if="expanded" class="flex flex-col items-start min-w-0">
        <span class="text-xs font-semibold text-text truncate">
          {{ t("auth.localModeLabel") }}
        </span>
        <span class="text-[10px] text-muted truncate">
          {{ t("auth.noLoginNeeded") }}
        </span>
      </div>
    </Button>
  </div>
</template>

<script setup lang="ts">
/**
 * Compact authentication status button showing signed-in user, sign-in
 * trigger, or local-only mode indicator.
 *
 * Connected to:
 * - Consumes `useAuth` (`src/stores/auth.ts`) to trigger sign-out or open `AuthModal.vue`.
 */
import { LogIn, ShieldCheck, UserCheck } from "lucide-vue-next";
import Button from "primevue/button";
import { useAuth } from "@/stores/auth";
import { useI18n } from "@/lib/i18n";

defineProps<{
  expanded: boolean;
}>();

const auth = useAuth();
const { t } = useI18n();
</script>
