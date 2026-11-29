<template>
  <Message
    v-if="auth.needsEmailVerification"
    severity="warn"
    :closable="false"
    class="mb-2"
  >
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
      <div class="flex items-start gap-2.5 min-w-0">
        <MailCheck :size="18" class="shrink-0 mt-0.5" />
        <div class="space-y-0.5 min-w-0">
          <strong class="block text-xs sm:text-sm font-semibold">
            {{ t("auth.verifyEmailHeading") }}
          </strong>
          <p class="text-xs opacity-90 m-0 leading-relaxed">
            {{ t("auth.verifyEmailDescription", { email: auth.user.email || "" }) }}
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <Button
          type="button"
          severity="secondary"
          variant="outlined"
          size="small"
          class="min-h-10"
          :disabled="auth.busy || auth.verificationCooldownSec > 0"
          @click="auth.sendVerificationEmail()"
        >
          {{
            auth.verificationCooldownSec > 0
              ? t("auth.resendCooldown", { sec: auth.verificationCooldownSec })
              : t("auth.resendVerification")
          }}
        </Button>

        <Button
          type="button"
          severity="primary"
          size="small"
          class="min-h-10"
          :disabled="auth.busy"
          @click="auth.checkEmailVerification()"
        >
          {{ t("auth.iveVerified") }}
        </Button>
      </div>
    </div>
  </Message>
</template>

<script setup lang="ts">
import { MailCheck } from "lucide-vue-next";
import Button from "primevue/button";
import Message from "primevue/message";
import { useAuth } from "@/stores/auth";
import { useI18n } from "@/lib/i18n";

const auth = useAuth();
const { t } = useI18n();
</script>
