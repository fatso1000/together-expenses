<template>
  <Drawer
    v-model:visible="visible"
    position="right"
    class="w-full! sm:w-[460px]! max-w-full!"
  >
    <template #header>
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
          <LifeBuoy :size="18" />
        </div>
        <div class="min-w-0">
          <h3 class="text-base font-bold text-text m-0 truncate">
            {{ t("support.title") }}
          </h3>
          <p class="text-xs text-muted m-0 truncate">
            {{ t("support.subtitle") }}
          </p>
        </div>
      </div>
    </template>

    <div class="space-y-5 pt-2 pb-6">
      <!-- Instant WhatsApp Card -->
      <Card class="card-inner border-[var(--success-border)]!">
        <template #content>
          <div class="space-y-3">
            <div class="flex items-start gap-2.5">
              <MessageCircle :size="20" class="text-accent shrink-0 mt-0.5" />
              <div class="space-y-0.5">
                <strong class="block text-sm font-bold text-text">
                  {{ t("support.whatsappTitle") }}
                </strong>
                <p class="text-xs text-muted m-0 leading-relaxed">
                  {{ t("support.whatsappDesc") }}
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span class="text-xs font-mono text-muted">
                +{{ workspace.platformConfig.supportWhatsappNumber }}
              </span>
              <a
                :href="whatsappUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="no-underline"
              >
                <Button
                  type="button"
                  severity="primary"
                  size="small"
                  class="inline-flex items-center gap-1.5 min-h-10"
                >
                  <MessageCircle :size="15" />
                  <span>{{ t("support.chatOnWhatsapp") }}</span>
                </Button>
              </a>
            </div>
          </div>
        </template>
      </Card>

      <!-- Direct Email Support Ticket Form -->
      <form class="space-y-3.5" @submit.prevent="sendTicket">
        <div class="flex items-center gap-2">
          <Mail :size="16" class="text-accent" />
          <h4 class="text-sm font-bold text-text m-0">
            {{ t("support.emailFormTitle") }}
          </h4>
        </div>

        <Message v-if="sent" severity="success" :closable="false">
          {{ t("support.sentConfirmation") }}
        </Message>
        <Message v-if="errorMsg" severity="error" :closable="false">
          {{ errorMsg }}
        </Message>

        <div class="flex flex-col gap-1.5">
          <label for="sup-email" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("support.yourEmail") }}
          </label>
          <InputText
            id="sup-email"
            v-model="contactEmail"
            type="email"
            required
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="sup-category" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("support.topicLabel") }}
          </label>
          <Select
            v-model="category"
            inputId="sup-category"
            :options="categoryOptions"
            optionLabel="label"
            optionValue="value"
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="sup-subject" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("support.subjectLabel") }}
          </label>
          <InputText
            id="sup-subject"
            v-model="subject"
            required
            fluid
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="sup-msg" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t("support.messageLabel") }}
          </label>
          <Textarea
            id="sup-msg"
            v-model="messageText"
            rows="4"
            autoResize
            required
            fluid
          />
        </div>

        <div class="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
          <a
            :href="`mailto:${workspace.platformConfig.supportEmail}?subject=${encodeURIComponent(subject || 'Support Request')}`"
            class="text-xs text-muted hover:text-accent no-underline"
          >
            {{ workspace.platformConfig.supportEmail }}
          </a>
          <Button
            type="submit"
            severity="primary"
            class="min-h-11 inline-flex items-center gap-1.5"
            :disabled="busy"
          >
            <Send :size="15" />
            <span>{{ t("support.sendButton") }}</span>
          </Button>
        </div>
      </form>
    </div>
  </Drawer>
</template>

<script setup lang="ts">
/**
 * Slide-over support drawer offering direct WhatsApp chat and an email
 * support ticket form prefilled with workspace metadata.
 *
 * Connected to:
 * - Rendered in `WorkspaceBlockedGate.vue`, `App.vue`, and `Settings.vue`.
 * - Submits tickets via `useWorkspace().submitSupportRequest` (`src/stores/workspace.ts`)
 *   and formats WhatsApp links via `buildWhatsappSupportUrl` (`src/lib/saas-types.ts`).
 */
import { computed, shallowRef, watch } from "vue";
import { LifeBuoy, Mail, MessageCircle, Send } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Drawer from "primevue/drawer";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import { useAuth } from "@/stores/auth";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { buildWhatsappSupportUrl, type SupportTicket } from "@/lib/saas-types";
import { useI18n } from "@/lib/i18n";

const props = defineProps<{
  modelValue: boolean;
  defaultTopic?: SupportTicket["category"];
  defaultSubject?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
}>();

const auth = useAuth();
const workspace = useWorkspace();
const store = useExpenses();
const { t } = useI18n();

const visible = computed<boolean>({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

const contactEmail = shallowRef(auth.user.email ?? "");
const category = shallowRef<SupportTicket["category"]>(props.defaultTopic ?? "technical");
const subject = shallowRef(props.defaultSubject ?? "");
const messageText = shallowRef("");
const busy = shallowRef(false);
const sent = shallowRef(false);
const errorMsg = shallowRef("");

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      contactEmail.value = auth.user.email ?? contactEmail.value;
      category.value = props.defaultTopic ?? "technical";
      subject.value = props.defaultSubject ?? "";
      messageText.value = "";
      sent.value = false;
      errorMsg.value = "";
    }
  },
);

const categoryOptions = computed(() => [
  { value: "billing" as const, label: t("support.topics.billing") },
  { value: "technical" as const, label: t("support.topics.technical") },
  { value: "account" as const, label: t("support.topics.account") },
  { value: "feature" as const, label: t("support.topics.feature") },
  { value: "other" as const, label: t("support.topics.other") },
]);

const whatsappUrl = computed(() =>
  buildWhatsappSupportUrl({
    phoneDigits: workspace.platformConfig.supportWhatsappNumber,
    workspaceName: workspace.activeWorkspace?.name || store.profile.name,
    workspaceId: workspace.activeWorkspace?.id,
    userEmail: contactEmail.value || auth.user.email,
    topic: subject.value || category.value,
  }),
);

async function sendTicket() {
  if (busy.value) return;
  busy.value = true;
  errorMsg.value = "";
  sent.value = false;
  try {
    await workspace.submitSupportRequest({
      subject: subject.value,
      category: category.value,
      message: messageText.value,
      contactEmail: contactEmail.value,
    });
    sent.value = true;
    messageText.value = "";
    store.message = t("support.sentConfirmation");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}
</script>
