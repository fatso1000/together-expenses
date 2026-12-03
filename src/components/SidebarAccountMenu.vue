<template>
  <SidebarMenuButton
    :is-active="isFooterRouteActive"
    aria-haspopup="true"
    aria-controls="sidebar-account-menu"
    :aria-label="triggerAriaLabel"
    :title="triggerAriaLabel"
    data-testid="sidebar-account-menu-trigger"
    :class="expanded ? 'h-auto! py-1.5! px-2!' : ''"
    @click="toggleMenu"
  >
    <div
      class="relative flex size-7 shrink-0 items-center justify-center rounded-full border border-[var(--success-border)] bg-[var(--success-bg)] text-[11px] font-bold text-accent"
    >
      <span v-if="isSignedIn">{{ userInitials }}</span>
      <LogIn v-else-if="auth.isAuthEnabled" :size="15" />
      <ShieldCheck v-else :size="15" />
      <span
        v-if="hasPendingInvites"
        class="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-accent ring-2 ring-[#16201d]"
        aria-hidden="true"
      />
    </div>

    <div v-if="expanded" class="flex min-w-0 flex-1 flex-col items-start text-left leading-tight">
      <span class="w-full truncate text-xs font-semibold text-text">
        {{ triggerTitle }}
      </span>
      <span class="w-full truncate text-[10px] text-muted">
        {{ triggerSubtitle }}
      </span>
    </div>

    <ChevronsUpDown
      v-if="expanded"
      :size="15"
      class="ml-auto shrink-0 text-muted"
    />
  </SidebarMenuButton>

  <Menu
    id="sidebar-account-menu"
    ref="menuRef"
    :model="menuItems"
    popup
    class="w-64 max-h-[75vh] overflow-y-auto"
  >
    <template #start>
      <div class="flex items-center gap-2.5 border-b border-[var(--border)] px-3 py-2.5">
        <div
          class="flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--success-border)] bg-[var(--success-bg)] text-xs font-bold text-accent"
        >
          <span v-if="isSignedIn">{{ userInitials }}</span>
          <LogIn v-else-if="auth.isAuthEnabled" :size="15" />
          <ShieldCheck v-else :size="15" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="truncate text-xs font-semibold text-text">
            {{ headerTitle }}
          </div>
          <div class="truncate text-[11px] text-muted">
            {{ headerSubtitle }}
          </div>
        </div>
      </div>
    </template>

    <template #item="{ item, props }">
      <a
        v-bind="props.action"
        class="flex w-full cursor-pointer items-center gap-2.5 text-sm no-underline"
        :class="getItemClasses(item as SidebarMenuOption)"
      >
        <component
          :is="(item as SidebarMenuOption).lucideIcon"
          v-if="(item as SidebarMenuOption).lucideIcon"
          :size="16"
          class="shrink-0"
          :class="getIconClasses(item as SidebarMenuOption)"
        />
        <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
        <span
          v-if="(item as SidebarMenuOption).badge"
          class="shrink-0 rounded-full border border-white/12 bg-white/6 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted"
        >
          {{ (item as SidebarMenuOption).badge }}
        </span>
        <Check
          v-if="(item as SidebarMenuOption).active"
          :size="15"
          class="shrink-0 text-accent"
        />
      </a>
    </template>
  </Menu>
</template>

<script setup lang="ts">
/**
 * Compact sidebar footer trigger and popup menu for account identity,
 * cloud workspace switching, pending store invites, docs, and sign-in/out.
 *
 * Connected to:
 * - Rendered in the sidebar footer of `App.vue`.
 * - Coordinates `useAuth` (`src/stores/auth.ts`), `useWorkspace` (`src/stores/workspace.ts`),
 *   and `useExpenses().hydrateFromCloudWorkspace` (`src/stores/expenses.ts`).
 */
import { computed, shallowRef, useTemplateRef, type Component } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  BookOpen,
  Building2,
  Check,
  ChevronsUpDown,
  CloudUpload,
  LogIn,
  LogOut,
  Plus,
  Shield,
  ShieldCheck,
  UserPlus,
  Wallet,
} from "lucide-vue-next";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import SidebarMenuButton from "primevue/sidebarmenubutton";
import { useAuth } from "@/stores/auth";
import { useWorkspace } from "@/stores/workspace";
import { useExpenses, friendlyError } from "@/stores/expenses";
import { useI18n } from "@/lib/i18n";
import type { WorkspaceInvite } from "@/lib/saas-types";

interface Props {
  expanded: boolean;
}

type MenuTone = "default" | "accent" | "warn" | "danger";

interface SidebarMenuOption extends MenuItem {
  lucideIcon?: Component;
  badge?: string;
  active?: boolean;
  tone?: MenuTone;
  items?: SidebarMenuOption[];
}

defineProps<Props>();

const auth = useAuth();
const workspace = useWorkspace();
const store = useExpenses();
const route = useRoute();
const router = useRouter();
const { t } = useI18n();

const menuRef = useTemplateRef<InstanceType<typeof Menu>>("menuRef");
const creatingWorkspace = shallowRef(false);

// --- Account Identity & Status Labels ---
const isSignedIn = computed(
  () => auth.isAuthEnabled && auth.isAuthenticated,
);

const hasPendingInvites = computed(
  () => auth.isAuthenticated && workspace.incomingInvites.length > 0,
);

const isFooterRouteActive = computed(
  () => route.path === "/docs" || route.path === "/admin",
);

const userInitials = computed(() => {
  const source = (auth.user.displayName || auth.user.email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
});

const triggerTitle = computed(() => {
  if (isSignedIn.value) {
    return auth.user.displayName || auth.user.email || t("auth.account");
  }
  if (auth.isAuthEnabled) {
    return t("auth.signIn");
  }
  return t("auth.localModeLabel");
});

const triggerSubtitle = computed(() => {
  if (isSignedIn.value) {
    if (workspace.activeWorkspace?.name) {
      return workspace.activeWorkspace.name;
    }
    if (auth.user.displayName && auth.user.email) {
      return auth.user.email;
    }
    return t("auth.account");
  }
  if (auth.isAuthEnabled) {
    return t("auth.account");
  }
  return t("auth.noLoginNeeded");
});

const headerTitle = computed(() => {
  if (isSignedIn.value) {
    return auth.user.displayName || auth.user.email || t("auth.account");
  }
  if (auth.isAuthEnabled) {
    return t("auth.account");
  }
  return t("auth.localModeLabel");
});

const headerSubtitle = computed(() => {
  if (isSignedIn.value) {
    if (auth.user.displayName && auth.user.email) {
      return auth.user.email;
    }
    return workspace.activeWorkspace?.name || t("auth.account");
  }
  if (auth.isAuthEnabled) {
    return t("auth.signIn");
  }
  return t("auth.noLoginNeeded");
});

const triggerAriaLabel = computed(
  () => `${triggerTitle.value} · ${triggerSubtitle.value}`,
);

// --- Popup Menu Items Model ---
const menuItems = computed<SidebarMenuOption[]>(() => {
  const items: SidebarMenuOption[] = [];

  if (auth.isAuthenticated) {
    let hasCloudWorkspaceSection = false;

    if (workspace.memberships.length > 0) {
      items.push({
        key: "workspace-group",
        label: t("workspace.activeStore"),
        items: workspace.memberships.map((membership) => ({
          key: `workspace-${membership.workspaceId}`,
          label: membership.workspaceName,
          lucideIcon: membership.mode === "personal" ? Wallet : Building2,
          badge:
            membership.mode === "personal"
              ? t("workspace.personalBadge")
              : membership.role.replace("_", " "),
          active: membership.workspaceId === workspace.activeWorkspace?.id,
          command: () => {
            void handleSwitchWorkspace(membership.workspaceId);
          },
        })),
      });
      hasCloudWorkspaceSection = true;
    } else if (!workspace.activeWorkspace && !auth.needsEmailVerification) {
      items.push({
        key: "save-to-cloud",
        label: t("workspace.saveToCloud"),
        lucideIcon: CloudUpload,
        tone: "accent",
        disabled: creatingWorkspace.value,
        command: () => {
          void createCloudWorkspaceFromCurrent();
        },
      });
      hasCloudWorkspaceSection = true;
    }

    if (workspace.canCreatePersonalWorkspace) {
      items.push({
        key: "create-personal-project",
        label: t("workspace.createPersonalProject"),
        lucideIcon: Plus,
        badge: t("workspace.personalBadge"),
        tone: "accent",
        command: () => {
          void openCreateProject("personal");
        },
      });
      hasCloudWorkspaceSection = true;
    }

    if (workspace.canCreateBusinessWorkspace) {
      items.push({
        key: "create-business-project",
        label: workspace.hasBusinessWorkspace
          ? t("workspace.createAnotherBusinessProject")
          : t("workspace.createBusinessProject"),
        lucideIcon: Plus,
        badge: t("workspace.businessBadge"),
        tone: "accent",
        command: () => {
          void openCreateProject("business");
        },
      });
      hasCloudWorkspaceSection = true;
    }

    if (workspace.incomingInvites.length > 0) {
      items.push({
        key: "invites-group",
        label: t("team.pendingInvitesTitle"),
        items: workspace.incomingInvites.map((invite) => ({
          key: `invite-${invite.id}`,
          label: invite.workspaceName,
          lucideIcon: UserPlus,
          badge: t("workspace.joinStore"),
          tone: "accent",
          disabled: workspace.busy,
          command: () => {
            void joinInvitedStore(invite);
          },
        })),
      });
      hasCloudWorkspaceSection = true;
    }

    if (hasCloudWorkspaceSection) {
      items.push({ separator: true });
    }
  }

  // Platform Owner Backoffice Entry (strictly hidden unless platformOwner)
  if (auth.isAuthenticated && workspace.isPlatformOwner) {
    items.push({
      key: "backoffice",
      label: t("admin.navTitle"),
      lucideIcon: Shield,
      tone: "warn",
      active: route.path === "/admin",
      command: () => {
        void router.push("/admin");
      },
    });
  }

  items.push({
    key: "docs",
    label: t("docs.navTitle"),
    lucideIcon: BookOpen,
    active: route.path === "/docs",
    command: () => {
      void router.push("/docs");
    },
  });

  items.push({ separator: true });

  if (isSignedIn.value) {
    items.push({
      key: "sign-out",
      label: t("auth.signOut"),
      lucideIcon: LogOut,
      tone: "danger",
      command: () => {
        void auth.signOut();
      },
    });
  } else if (auth.isAuthEnabled) {
    items.push({
      key: "sign-in",
      label: t("auth.signIn"),
      lucideIcon: LogIn,
      tone: "accent",
      command: () => {
        auth.openAuthModal("signin");
      },
    });
  } else {
    items.push({
      key: "local-mode",
      label: t("auth.localModeLabel"),
      lucideIcon: ShieldCheck,
      tone: "accent",
      command: () => {
        auth.openAuthModal("signin");
      },
    });
  }

  return items;
});

// --- Workspace & Auth Actions ---
function toggleMenu(event: Event) {
  menuRef.value?.toggle(event);
}

async function openCreateProject(mode: "personal" | "business") {
  await router.push({
    path: "/onboarding",
    query: { mode, action: "new-project" },
  });
}

async function handleSwitchWorkspace(nextId: string) {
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
  creatingWorkspace.value = true;
  try {
    await workspace.createNewWorkspaceFromData({
      initialData: store.data,
      billingEmail: auth.user.email ?? undefined,
    });
    store.message = t("workspace.savedToCloudToast");
  } catch (reason) {
    store.error = friendlyError(reason);
  } finally {
    creatingWorkspace.value = false;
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

// --- Styling Helpers ---
function getItemClasses(item: SidebarMenuOption): string[] {
  const classes: string[] = [];
  if (item.disabled) {
    classes.push("opacity-50 pointer-events-none");
  }
  if (item.tone === "danger") {
    classes.push("text-[var(--danger-colour)]!");
  } else if (item.tone === "warn") {
    classes.push("text-[var(--warning-colour)]!");
  } else if (item.tone === "accent") {
    classes.push("text-accent!");
  }
  return classes;
}

function getIconClasses(item: SidebarMenuOption): string {
  if (item.tone === "danger") return "text-[var(--danger-colour)]";
  if (item.tone === "warn") return "text-[var(--warning-colour)]";
  if (item.tone === "accent" || item.active) return "text-accent";
  return "text-muted";
}
</script>
