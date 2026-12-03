<template>
  <div v-if="auth.isAuthenticated" class="space-y-2 px-1">
    <!-- Active Store / Workspace Switcher -->
    <div v-if="expanded && workspace.memberships.length > 0" class="space-y-1">
      <span class="block text-[10px] font-semibold uppercase tracking-wider text-muted px-1.5">
        {{ t("workspace.activeStore") }}
      </span>
      <Select
        :modelValue="workspace.activeWorkspace?.id ?? ''"
        :options="workspaceOptions"
        optionLabel="label"
        optionValue="value"
        :placeholder="t('workspace.selectStore')"
        size="small"
        fluid
        @update:modelValue="handleSwitch"
      />
    </div>

    <!-- Migrate Local Data into Cloud Workspace if user has none yet -->
    <Button
      v-else-if="expanded && !workspace.activeWorkspace && !auth.needsEmailVerification"
      type="button"
      severity="primary"
      variant="outlined"
      size="small"
      class="w-full! justify-start! gap-2! text-xs!"
      :disabled="creating"
      @click="createCloudWorkspaceFromCurrent"
    >
      <CloudUpload :size="15" class="shrink-0" />
      <span class="truncate">{{ t("workspace.saveToCloud") }}</span>
    </Button>

    <!-- Create Additional Personal (if not created) or Business Project -->
    <div
      v-if="
        expanded &&
        (workspace.canCreatePersonalWorkspace || workspace.canCreateBusinessWorkspace)
      "
      class="space-y-1.5"
    >
      <Button
        v-if="workspace.canCreatePersonalWorkspace"
        type="button"
        severity="secondary"
        variant="outlined"
        size="small"
        class="w-full! justify-start! gap-2! text-xs!"
        @click="openCreateProject('personal')"
      >
        <Plus :size="15" class="shrink-0 text-accent" />
        <span class="truncate">{{ t("workspace.createPersonalProject") }}</span>
      </Button>
      <Button
        v-if="workspace.canCreateBusinessWorkspace"
        type="button"
        severity="secondary"
        variant="outlined"
        size="small"
        class="w-full! justify-start! gap-2! text-xs!"
        @click="openCreateProject('business')"
      >
        <Plus :size="15" class="shrink-0 text-accent" />
        <span class="truncate">
          {{
            workspace.hasBusinessWorkspace
              ? t("workspace.createAnotherBusinessProject")
              : t("workspace.createBusinessProject")
          }}
        </span>
      </Button>
    </div>

    <!-- Pending Incoming Store Invitations -->
    <div
      v-if="expanded && workspace.incomingInvites.length > 0"
      class="space-y-1.5 rounded-xl border border-[var(--success-border)] bg-[var(--success-bg)]/40 p-2"
    >
      <div
        v-for="inv in workspace.incomingInvites"
        :key="inv.id"
        class="flex items-center justify-between gap-1.5 text-[11px]"
      >
        <span class="truncate font-semibold text-text">{{ inv.workspaceName }}</span>
        <Button
          type="button"
          severity="primary"
          size="small"
          class="text-[10px]! px-2! py-1!"
          :disabled="workspace.busy"
          @click="joinInvitedStore(inv)"
        >
          {{ t("workspace.joinStore") }}
        </Button>
      </div>
    </div>

    <!-- Platform Owner Backoffice Entry (STRICTLY HIDDEN unless platformOwner) -->
    <RouterLink
      v-if="workspace.isPlatformOwner"
      to="/admin"
      class="block no-underline"
    >
      <Button
        type="button"
        severity="warn"
        variant="outlined"
        size="small"
        class="w-full! gap-2! text-xs!"
        :class="expanded ? 'justify-start! px-2.5!' : 'justify-center! px-0!'"
        :aria-label="t('admin.navTitle')"
        :title="t('admin.navTitle')"
      >
        <Shield :size="16" class="shrink-0" />
        <span v-if="expanded" class="truncate font-semibold">
          {{ t("admin.navTitle") }}
        </span>
      </Button>
    </RouterLink>
  </div>
</template>

<script setup lang="ts">
/**
 * Compact workspace/store selector, cloud migration prompt, new-project
 * shortcuts, pending invite acceptor, and Platform Owner backoffice link.
 *
 * Connected to:
 * - Coordinates `useAuth` (`src/stores/auth.ts`), `useWorkspace` (`src/stores/workspace.ts`),
 *   and `useExpenses().hydrateFromCloudWorkspace` (`src/stores/expenses.ts`).
 */
import { computed, shallowRef } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { CloudUpload, Plus, Shield } from "lucide-vue-next";
import Button from "primevue/button";
import Select from "primevue/select";
import { useAuth } from "@/stores/auth";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import type { WorkspaceInvite } from "@/lib/saas-types";
import { useI18n } from "@/lib/i18n";

defineProps<{
  expanded: boolean;
}>();

const auth = useAuth();
const workspace = useWorkspace();
const store = useExpenses();
const router = useRouter();
const { t } = useI18n();

const creating = shallowRef(false);

const workspaceOptions = computed(() =>
  workspace.memberships.map((m) => ({
    value: m.workspaceId,
    label:
      m.mode === "personal"
        ? `${m.workspaceName} (${t("workspace.personalBadge")})`
        : `${m.workspaceName} (${m.role.replace("_", " ")})`,
  })),
);

async function openCreateProject(mode: "personal" | "business") {
  await router.push({
    path: "/onboarding",
    query: { mode, action: "new-project" },
  });
}

async function handleSwitch(nextId: string) {
  if (!nextId || nextId === workspace.activeWorkspace?.id) return;
  try {
    const loaded = await workspace.selectWorkspace(nextId);
    if (loaded) {
      store.hydrateFromCloudWorkspace(loaded);
      store.message = t("workspace.switchedToast");
    }
  } catch (reason) {
    store.error = friendlyError(reason);
  }
}

async function createCloudWorkspaceFromCurrent() {
  creating.value = true;
  try {
    await workspace.createNewWorkspaceFromData({
      initialData: store.data,
      billingEmail: auth.user.email ?? undefined,
    });
    store.message = t("workspace.savedToCloudToast");
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    creating.value = false;
  }
}

async function joinInvitedStore(invite: WorkspaceInvite) {
  try {
    const loaded = await workspace.acceptIncomingInvite(invite);
    if (loaded) {
      store.hydrateFromCloudWorkspace(loaded);
      store.message = t("workspace.switchedToast");
    }
  } catch (reason) {
    store.error = friendlyError(reason);
  }
}
</script>
