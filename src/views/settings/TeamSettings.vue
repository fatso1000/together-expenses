<template>
  <div class="space-y-5">
    <Message v-if="!auth.isAuthenticated" severity="info" :closable="false">
      {{ t("team.signInRequired") }}
    </Message>

    <!-- Invite Team Member Card -->
    <Card>
      <template #content>
        <div class="space-y-4">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
              <UserPlus :size="20" />
            </div>
            <div>
              <h2 class="text-lg font-bold text-text m-0">{{ t("team.inviteTitle") }}</h2>
              <p class="text-xs text-muted m-0">{{ t("team.inviteSubtitle") }}</p>
            </div>
          </div>

          <form class="grid grid-cols-1 md:grid-cols-3 gap-3 items-end" @submit.prevent="sendInvite">
            <div class="flex flex-col gap-1.5">
              <label for="team-invite-email" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {{ t("auth.emailLabel") }}
              </label>
              <InputText
                id="team-invite-email"
                v-model="inviteEmail"
                type="email"
                placeholder="staff@shop.co.nz"
                required
                fluid
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label for="team-invite-role" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {{ t("team.roleLabel") }}
              </label>
              <Select
                v-model="inviteRole"
                inputId="team-invite-role"
                :options="roleOptions"
                optionLabel="label"
                optionValue="value"
                fluid
              />
            </div>

            <Button
              type="submit"
              severity="primary"
              class="min-h-11 inline-flex items-center justify-center gap-1.5"
              :disabled="!canManage || workspace.busy"
            >
              <UserPlus :size="15" />
              <span>{{ t("team.sendInvite") }}</span>
            </Button>
          </form>

          <!-- Role Permissions Legend -->
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-white/8 text-[11px] text-muted">
            <div><strong class="text-text">{{ t("team.roles.store_admin") }}:</strong> {{ t("team.roleDesc.store_admin") }}</div>
            <div><strong class="text-text">{{ t("team.roles.manager") }}:</strong> {{ t("team.roleDesc.manager") }}</div>
            <div><strong class="text-text">{{ t("team.roles.staff") }}:</strong> {{ t("team.roleDesc.staff") }}</div>
            <div><strong class="text-text">{{ t("team.roles.viewer") }}:</strong> {{ t("team.roleDesc.viewer") }}</div>
          </div>
        </div>
      </template>
    </Card>

    <!-- Active Members Table -->
    <Card>
      <template #content>
        <div class="space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <Users :size="18" class="text-accent" />
              <h3 class="text-base font-bold text-text m-0">{{ t("team.membersTitle") }}</h3>
            </div>
            <Tag
              :value="`${workspace.members.length} / ${workspace.activeWorkspace?.quotas.maxUsers ?? 5}`"
              severity="secondary"
              class="text-xs!"
            />
          </div>

          <DataTable
            v-if="workspace.members.length"
            :value="workspace.members"
            responsiveLayout="scroll"
            stripedRows
            class="text-xs"
          >
            <Column field="displayName" :header="t('auth.nameLabel')" />
            <Column field="email" :header="t('auth.emailLabel')" />
            <Column :header="t('team.roleLabel')">
              <template #body="{ data }">
                <Select
                  v-if="canManage && data.role !== 'store_owner'"
                  :modelValue="data.role"
                  :options="roleOptions"
                  optionLabel="label"
                  optionValue="value"
                  size="small"
                  :disabled="teamActionBusy"
                  @update:modelValue="(nextRole) => updateRole(data.uid, nextRole)"
                />
                <Tag
                  v-else
                  :value="t(`team.roles.${data.role}`)"
                  severity="success"
                  class="text-[10px]!"
                />
              </template>
            </Column>
            <Column :header="t('billing.colAction')">
              <template #body="{ data }">
                <Button
                  v-if="canManage && data.role !== 'store_owner' && data.uid !== auth.user.uid"
                  type="button"
                  severity="danger"
                  variant="text"
                  size="small"
                  rounded
                  :disabled="teamActionBusy"
                  :aria-label="t('common.delete')"
                  @click="confirmRemoveStaff(data.uid, data.displayName || data.email)"
                >
                  <Trash2 :size="14" />
                </Button>
              </template>
            </Column>
          </DataTable>

          <div
            v-else
            class="rounded-xl border border-dashed border-[var(--border)] p-5 text-center text-xs text-muted"
          >
            {{ t("team.noMembersYet") }}
          </div>
        </div>
      </template>
    </Card>

    <!-- Pending Invites -->
    <Card v-if="pendingInvites.length">
      <template #content>
        <div class="space-y-3">
          <h3 class="text-base font-bold text-text m-0">{{ t("team.pendingInvitesTitle") }}</h3>
          <div class="grid gap-2">
            <div
              v-for="inv in pendingInvites"
              :key="inv.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] px-3.5 py-2.5 text-xs"
            >
              <div class="flex items-center gap-2 min-w-0">
                <strong class="text-text truncate">{{ inv.email }}</strong>
                <Tag :value="t(`team.roles.${inv.role}`)" severity="info" class="text-[10px]!" />
              </div>
              <Button
                v-if="canManage"
                type="button"
                severity="danger"
                variant="text"
                size="small"
                :disabled="teamActionBusy"
                @click="handleRevokeInvite(inv.id)"
              >
                {{ t("team.revokeInvite") }}
              </Button>
            </div>
          </div>
        </div>
      </template>
    </Card>

    <!-- Store Audit Log -->
    <Card>
      <template #content>
        <div class="space-y-3">
          <div class="flex items-center gap-2.5">
            <History :size="18" class="text-accent" />
            <div>
              <h3 class="text-base font-bold text-text m-0">{{ t("team.auditTitle") }}</h3>
              <p class="text-xs text-muted m-0">{{ t("team.auditSubtitle") }}</p>
            </div>
          </div>

          <DataTable
            v-if="workspace.auditLogs.length"
            :value="workspace.auditLogs.slice(0, 25)"
            responsiveLayout="scroll"
            stripedRows
            class="text-xs"
          >
            <Column :header="t('expenses.date')">
              <template #body="{ data }">
                <span class="tabular-nums text-muted">
                  {{ new Date(data.createdAt).toLocaleString() }}
                </span>
              </template>
            </Column>
            <Column field="actorEmail" :header="t('team.auditActor')" />
            <Column field="summary" :header="t('team.auditAction')" />
          </DataTable>

          <div
            v-else
            class="rounded-xl border border-dashed border-[var(--border)] p-5 text-center text-xs text-muted"
          >
            {{ t("team.noAuditYet") }}
          </div>
        </div>
      </template>
    </Card>
  </div>
</template>

<script setup lang="ts">
/**
 * Team & Access settings view (`/settings/team`): invites staff/managers/admins,
 * updates member roles, revokes pending invites, and displays the store audit log.
 *
 * Connected to:
 * - Reads members, invites, quotas, and audit logs from `src/stores/workspace.ts`.
 * - Enforces `manage_team` permission (`src/lib/saas-types.ts`) and verified-auth state (`src/stores/auth.ts`).
 */
import { computed, shallowRef } from "vue";
import { History, Trash2, UserPlus, Users } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import { useConfirm } from "primevue/useconfirm";
import { useAuth } from "@/stores/auth";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import type { StoreRole } from "@/lib/saas-types";
import { useI18n } from "@/lib/i18n";

const auth = useAuth();
const workspace = useWorkspace();
const store = useExpenses();
const confirm = useConfirm();
const { t } = useI18n();

const inviteEmail = shallowRef("");
const inviteRole = shallowRef<StoreRole>("staff");
const teamActionBusy = shallowRef(false);

// --- Permissions & Pending Invites ---
const canManage = computed(
  () =>
    auth.isAuthenticated &&
    !auth.needsEmailVerification &&
    Boolean(workspace.activeWorkspace) &&
    !workspace.isWriteBlocked &&
    workspace.can("manage_team"),
);

const pendingInvites = computed(() =>
  workspace.invites.filter((i) => i.status === "pending"),
);

const roleOptions = computed(() => [
  { value: "store_admin" as StoreRole, label: t("team.roles.store_admin") },
  { value: "manager" as StoreRole, label: t("team.roles.manager") },
  { value: "staff" as StoreRole, label: t("team.roles.staff") },
  { value: "viewer" as StoreRole, label: t("team.roles.viewer") },
]);

// --- Team Management Actions ---
async function sendInvite() {
  if (!inviteEmail.value.trim()) return;
  try {
    await workspace.inviteMember(inviteEmail.value, inviteRole.value);
    inviteEmail.value = "";
    store.message = t("team.inviteSentToast");
  } catch (reason) {
    store.error = friendlyError(reason);
  }
}

async function updateRole(uid: string, role: StoreRole) {
  if (teamActionBusy.value) return;
  teamActionBusy.value = true;
  try {
    await workspace.changeMemberRole(uid, role);
    store.message = t("team.roleUpdatedToast");
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    teamActionBusy.value = false;
  }
}

function confirmRemoveStaff(uid: string, label: string) {
  if (teamActionBusy.value) return;
  confirm.require({
    header: t("common.delete"),
    message: `${t("common.delete")} ${label}?`,
    acceptLabel: t("common.delete"),
    rejectLabel: t("common.cancel"),
    acceptProps: { severity: "danger" },
    rejectProps: { severity: "secondary", variant: "outlined" },
    accept: async () => {
      teamActionBusy.value = true;
      try {
        await workspace.removeMember(uid);
        store.message = t("team.memberRemovedToast");
      } catch (reason) {
        store.error = friendlyError(reason);
      } finally {
        teamActionBusy.value = false;
      }
    },
  });
}

async function handleRevokeInvite(inviteId: string) {
  if (teamActionBusy.value) return;
  teamActionBusy.value = true;
  try {
    await workspace.revokeInvite(inviteId);
    store.message = t("team.revokeInvite");
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    teamActionBusy.value = false;
  }
}
</script>
