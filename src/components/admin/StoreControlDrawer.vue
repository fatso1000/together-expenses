<template>
  <Drawer
    :visible="Boolean(target)"
    position="right"
    :dismissable="!busy"
    :closeOnEscape="!busy"
    class="w-full! sm:w-[640px]! max-w-full!"
    @update:visible="(val) => { if (!val && !busy) emit('close'); }"
  >
    <template #header>
      <div v-if="target" class="flex items-center justify-between gap-2 w-full min-w-0 pr-2">
        <div class="min-w-0">
          <div class="flex items-center gap-2 min-w-0">
            <h3 class="text-base sm:text-lg font-bold text-text m-0 truncate">
              {{ target.name }}
            </h3>
            <Tag
              :value="t(`billing.status.${lifecycleStatus}`)"
              :severity="statusSeverity(lifecycleStatus)"
              class="text-[10px]! uppercase shrink-0"
            />
          </div>
          <p class="text-xs text-muted m-0 truncate">
            {{ target.ownerEmail }} · ID: {{ target.id.slice(0, 8) }}
            <template v-if="target.businessSize">
              · {{ t(`business.sizes.${target.businessSize}.label`) }}
            </template>
          </p>
        </div>
      </div>
    </template>

    <div v-if="target" class="space-y-4 pt-2 pb-6">
      <Message v-if="errorMsg" severity="error" :closable="false">{{ errorMsg }}</Message>
      <Message v-if="successMsg" severity="success" :closable="false">{{ successMsg }}</Message>

      <!-- Inspector Section Tabs -->
      <div class="overflow-x-auto pb-1">
        <SelectButton
          v-model="drawerTab"
          :options="drawerTabOptions"
          optionLabel="label"
          optionValue="value"
          :allowEmpty="false"
          size="small"
        />
      </div>

      <!-- TAB 1: OVERVIEW & HEALTH -->
      <div v-if="drawerTab === 'overview'" class="space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3 space-y-0.5">
            <span class="text-muted block">{{ t("admin.businessPlanLabel") }}</span>
            <strong class="text-sm text-text">{{ target.billing.planName }}</strong>
            <span class="block text-[11px] text-accent tabular-nums">
              {{ money(effectiveMonthlyFeeCents, "NZD") }}/mo
            </span>
          </div>
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3 space-y-0.5">
            <span class="text-muted block">{{ t("admin.trialAndRenewal") }}</span>
            <strong class="text-sm text-text tabular-nums">
              {{
                trialDaysLeft !== null
                  ? `${trialDaysLeft}d ${t("admin.daysLeftShort")}`
                  : target.billing.nextInvoiceDate || "—"
              }}
            </strong>
            <span class="block text-[11px] text-muted uppercase">
              {{ target.billing.billingProvider || "manual" }}
            </span>
          </div>
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3 space-y-0.5 col-span-2 sm:col-span-1">
            <span class="text-muted block">{{ t("admin.lastActivity") }}</span>
            <strong class="text-sm text-text tabular-nums">
              {{ target.stats?.lastActivityAt ? new Date(target.stats.lastActivityAt).toLocaleDateString() : "—" }}
            </strong>
            <span class="block text-[11px] text-muted tabular-nums">
              {{ target.stats?.saleCount ?? 0 }}s · {{ target.stats?.expenseCount ?? 0 }}e
            </span>
          </div>
        </div>

        <!-- Live Usage vs Quotas -->
        <Card class="card-inner">
          <template #content>
            <div class="space-y-3 text-xs">
              <strong class="block text-sm font-bold text-text">{{ t("admin.usageAndQuotas") }}</strong>
              <div class="space-y-1">
                <div class="flex justify-between">
                  <span class="text-muted">{{ t("admin.planMaxUsers") }}</span>
                  <strong class="tabular-nums text-text">
                    {{ projectMembers.length || target.stats?.memberCount || 1 }} / {{ target.quotas?.maxUsers ?? 5 }}
                  </strong>
                </div>
                <ProgressBar
                  :value="Math.min(100, Math.round(((projectMembers.length || target.stats?.memberCount || 1) / Math.max(1, target.quotas?.maxUsers ?? 5)) * 100))"
                  :showValue="false"
                  class="h-1.5!"
                />
              </div>

              <div class="space-y-1">
                <div class="flex justify-between">
                  <span class="text-muted">{{ t("admin.planMaxProducts") }}</span>
                  <strong class="tabular-nums text-text">
                    {{ target.stats?.productCount ?? 0 }} / {{ (target.quotas?.maxProducts ?? 1000).toLocaleString() }}
                  </strong>
                </div>
                <ProgressBar
                  :value="Math.min(100, Math.round(((target.stats?.productCount ?? 0) / Math.max(1, target.quotas?.maxProducts ?? 1000)) * 100))"
                  :showValue="false"
                  class="h-1.5!"
                />
              </div>

              <div class="space-y-1">
                <div class="flex justify-between">
                  <span class="text-muted">{{ t("billing.aiUsageMonth") }}</span>
                  <strong class="tabular-nums text-text">
                    {{ projectAiUsage?.requests ?? 0 }} / {{ target.managedAi?.monthlyRequestLimit ?? 300 }}
                    <span v-if="projectAiUsage?.estimatedCostCents" class="text-muted font-normal">
                      (~{{ money(projectAiUsage.estimatedCostCents, "NZD") }} est. cost)
                    </span>
                  </strong>
                </div>
                <ProgressBar
                  :value="Math.min(100, Math.round(((projectAiUsage?.requests ?? 0) / Math.max(1, target.managedAi?.monthlyRequestLimit ?? 300)) * 100))"
                  :showValue="false"
                  class="h-1.5!"
                />
              </div>
            </div>
          </template>
        </Card>

        <!-- Quick Actions Strip -->
        <div class="flex flex-wrap gap-2">
          <Button type="button" severity="primary" size="small" :disabled="busy" @click="enableStore('active')">
            <Unlock :size="14" />
            <span>{{ t("admin.enableProject") }}</span>
          </Button>
          <Button type="button" severity="danger" variant="outlined" size="small" :disabled="busy" @click="drawerTab = 'access'">
            <Lock :size="14" />
            <span>{{ t("admin.blockProject") }}</span>
          </Button>
          <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy" @click="exportJson">
            <Download :size="14" />
            <span>{{ t("admin.exportStoreJson") }}</span>
          </Button>
        </div>
      </div>

      <!-- TAB 2: ACCESS, LIFECYCLE & FEATURE FLAGS -->
      <div v-else-if="drawerTab === 'access'" class="space-y-4">
        <Card class="card-inner">
          <template #content>
            <div class="space-y-4">
              <strong class="block text-sm font-bold text-text">{{ t("admin.instantAccessControls") }}</strong>

              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <Button
                  type="button"
                  size="small"
                  :severity="lifecycleStatus === 'active' ? 'primary' : 'secondary'"
                  :variant="lifecycleStatus === 'active' ? undefined : 'outlined'"
                  class="text-xs! justify-center"
                  :disabled="busy"
                  @click="enableStore('active')"
                >
                  <Unlock :size="13" />
                  <span>{{ t("admin.enableProject") }}</span>
                </Button>
                <Button
                  type="button"
                  size="small"
                  :severity="lifecycleStatus === 'complimentary' ? 'success' : 'secondary'"
                  :variant="lifecycleStatus === 'complimentary' ? undefined : 'outlined'"
                  class="text-xs! justify-center"
                  :disabled="busy"
                  @click="enableStore('complimentary')"
                >
                  <span>{{ t("billing.status.complimentary") }}</span>
                </Button>
                <Button
                  type="button"
                  size="small"
                  :severity="lifecycleStatus === 'read_only' ? 'warn' : 'secondary'"
                  :variant="lifecycleStatus === 'read_only' ? undefined : 'outlined'"
                  class="text-xs! justify-center"
                  :disabled="busy"
                  @click="applyBlock('read_only')"
                >
                  <span>{{ t("billing.status.read_only") }}</span>
                </Button>
                <Button
                  type="button"
                  size="small"
                  :severity="lifecycleStatus === 'paused' ? 'warn' : 'secondary'"
                  :variant="lifecycleStatus === 'paused' ? undefined : 'outlined'"
                  class="text-xs! justify-center"
                  :disabled="busy"
                  @click="applyBlock('paused')"
                >
                  <span>{{ t("billing.status.paused") }}</span>
                </Button>
                <Button
                  type="button"
                  size="small"
                  :severity="lifecycleStatus === 'pending_payment' ? 'warn' : 'secondary'"
                  :variant="lifecycleStatus === 'pending_payment' ? undefined : 'outlined'"
                  class="text-xs! justify-center"
                  :disabled="busy"
                  @click="applyBlock('pending_payment')"
                >
                  <Lock :size="13" />
                  <span>{{ t("admin.quickBlockUnpaid") }}</span>
                </Button>
                <Button
                  type="button"
                  size="small"
                  :severity="lifecycleStatus === 'suspended' ? 'danger' : 'secondary'"
                  :variant="lifecycleStatus === 'suspended' ? undefined : 'outlined'"
                  class="text-xs! justify-center"
                  :disabled="busy"
                  @click="applyBlock('suspended')"
                >
                  <Ban :size="13" />
                  <span>{{ t("billing.status.suspended") }}</span>
                </Button>
              </div>

              <!-- Block Reason & Client Message -->
              <div class="space-y-2.5 pt-3 border-t border-white/8">
                <div class="flex flex-col gap-1">
                  <label for="ctrl-block-reason" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.blockReasonLabel") }}
                  </label>
                  <InputText
                    id="ctrl-block-reason"
                    v-model="blockReason"
                    :placeholder="t('admin.blockReasonPlaceholder')"
                    fluid
                  />
                </div>
                <div class="flex flex-col gap-1">
                  <label for="ctrl-block-msg" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.blockClientMsgLabel") }}
                  </label>
                  <Textarea
                    id="ctrl-block-msg"
                    v-model="blockClientMessage"
                    rows="2"
                    :placeholder="t('admin.blockClientMsgPlaceholder')"
                    fluid
                  />
                </div>
                <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs">
                  <span class="text-text">{{ t("admin.allowExportBlockedToggle") }}</span>
                  <ToggleSwitch v-model="allowExportWhileBlocked" />
                </div>
              </div>

              <!-- Trial Extension Tools -->
              <div class="space-y-2 pt-3 border-t border-white/8">
                <div class="flex items-center justify-between text-xs">
                  <strong class="text-text">{{ t("admin.extendTrialTitle") }}</strong>
                  <span v-if="trialDaysLeft !== null" class="text-accent tabular-nums">
                    {{ trialDaysLeft }} {{ t("admin.daysLeftShort") }}
                  </span>
                </div>
                <div class="flex flex-wrap gap-2">
                  <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy" @click="extendTrial(7)">
                    +7 {{ t("admin.daysUnit") }}
                  </Button>
                  <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy" @click="extendTrial(14)">
                    +14 {{ t("admin.daysUnit") }}
                  </Button>
                  <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy" @click="extendTrial(30)">
                    +30 {{ t("admin.daysUnit") }}
                  </Button>
                </div>
              </div>
            </div>
          </template>
        </Card>

        <!-- Per-Project Feature Flags -->
        <Card class="card-inner">
          <template #content>
            <div class="space-y-3">
              <strong class="block text-sm font-bold text-text">{{ t("admin.featureFlagsTitle") }}</strong>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <span class="text-text">{{ t("admin.features.quickPos") }}</span>
                  <ToggleSwitch v-model="featuresDraft.quickPos" />
                </div>
                <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <span class="text-text">{{ t("admin.features.customerInvoicing") }}</span>
                  <ToggleSwitch v-model="featuresDraft.customerInvoicing" />
                </div>
                <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <span class="text-text">{{ t("admin.features.inventoryTracking") }}</span>
                  <ToggleSwitch v-model="featuresDraft.inventoryTracking" />
                </div>
                <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <span class="text-text">{{ t("admin.features.staffPinMode") }}</span>
                  <ToggleSwitch v-model="featuresDraft.staffPinMode" />
                </div>
                <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <span class="text-text">{{ t("admin.features.receiptOcr") }}</span>
                  <ToggleSwitch v-model="featuresDraft.receiptOcr" />
                </div>
                <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <span class="text-text">{{ t("admin.features.dailyOwnerDigest") }}</span>
                  <ToggleSwitch v-model="featuresDraft.dailyOwnerDigest" />
                </div>
              </div>
              <Button type="button" severity="primary" size="small" :disabled="busy" @click="saveFeatureFlags">
                {{ t("common.save") }}
              </Button>
            </div>
          </template>
        </Card>
      </div>

      <!-- TAB 3: BILLING, STRIPE & MANAGED AI -->
      <div v-else-if="drawerTab === 'billing'" class="space-y-4">
        <Card class="card-inner">
          <template #content>
            <div class="space-y-3.5">
              <strong class="block text-sm font-bold text-text">{{ t("admin.lifecycleAndBilling") }}</strong>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="flex flex-col gap-1">
                  <label for="ctrl-mode" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.workspaceModeLabel") }}
                  </label>
                  <Select
                    v-model="workspaceMode"
                    inputId="ctrl-mode"
                    :options="modeOptions"
                    optionLabel="label"
                    optionValue="value"
                    fluid
                    @change="onModeChanged"
                  />
                </div>

                <div class="flex flex-col gap-1">
                  <label for="ctrl-size" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("business.sizes.heading") }}
                  </label>
                  <Select
                    v-model="businessSize"
                    inputId="ctrl-size"
                    :options="businessSizeOptions"
                    optionLabel="label"
                    optionValue="value"
                    fluid
                    @change="onSizeChanged"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="flex flex-col gap-1">
                  <label for="ctrl-plan" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.businessPlanLabel") }}
                  </label>
                  <Select
                    v-model="planId"
                    inputId="ctrl-plan"
                    :options="planOptions"
                    optionLabel="label"
                    optionValue="value"
                    fluid
                    @change="onPlanChanged"
                  />
                </div>

                <div class="flex flex-col gap-1">
                  <label for="ctrl-status" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.lifecycleStatus") }}
                  </label>
                  <Select
                    v-model="lifecycleStatus"
                    inputId="ctrl-status"
                    :options="lifecycleOptions"
                    optionLabel="label"
                    optionValue="value"
                    fluid
                  />
                </div>
              </div>

              <div class="grid grid-cols-3 gap-2.5">
                <div class="flex flex-col gap-1">
                  <label for="ctrl-fee" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.monthlyBaseFee") }}
                  </label>
                  <InputText id="ctrl-fee" v-model="monthlyFeeText" inputmode="decimal" fluid />
                </div>
                <div class="flex flex-col gap-1">
                  <label for="ctrl-overdue" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.overdueDays") }}
                  </label>
                  <InputText id="ctrl-overdue" v-model="overdueDaysText" inputmode="numeric" fluid />
                </div>
                <div class="flex flex-col gap-1">
                  <label for="ctrl-grace" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.graceDays") }}
                  </label>
                  <InputText id="ctrl-grace" v-model="graceDaysText" inputmode="numeric" fluid />
                </div>
              </div>

              <div class="flex flex-wrap gap-2">
                <Button type="button" severity="primary" size="small" :disabled="busy" @click="saveControls">
                  {{ t("common.save") }}
                </Button>
                <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy" @click="generateStripeLink">
                  <Link2 :size="14" />
                  <span>{{ t("admin.generateStripeLink") }}</span>
                </Button>
                <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy" @click="generateInvoice">
                  {{ t("admin.generateAndEmailInvoice") }}
                </Button>
              </div>

              <div
                v-if="generatedPayUrl"
                class="rounded-xl border border-[var(--success-border)] bg-[var(--success-bg)]/30 p-3 space-y-2 text-xs"
              >
                <strong class="block text-text">{{ t("admin.stripeLinkReady") }}</strong>
                <InputText :modelValue="generatedPayUrl" readonly class="font-mono text-xs" fluid />
                <div class="flex flex-wrap gap-2">
                  <Button type="button" severity="secondary" variant="outlined" size="small" @click="copyPayUrl">
                    {{ copiedPayUrl ? t("sync.copied") : t("admin.copyLink") }}
                  </Button>
                  <a
                    :href="whatsappPayLinkUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="no-underline"
                  >
                    <Button type="button" severity="primary" size="small">
                      {{ t("admin.sendLinkWhatsapp") }}
                    </Button>
                  </a>
                </div>
              </div>
            </div>
          </template>
        </Card>

        <!-- Owner-Supported Managed AI -->
        <Card class="card-inner border-[var(--success-border)]!">
          <template #content>
            <div class="space-y-3.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <Sparkles :size="16" class="text-accent" />
                  <strong class="text-sm font-bold text-text">{{ t("admin.managedAiTitle") }}</strong>
                </div>
                <ToggleSwitch v-model="aiEnabled" />
              </div>

              <p class="text-xs text-muted m-0 leading-relaxed">
                {{ t("admin.managedAiHint") }}
              </p>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="flex flex-col gap-1">
                  <label for="ctrl-ai-provider" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.aiProvider") }}
                  </label>
                  <Select
                    v-model="aiProvider"
                    inputId="ctrl-ai-provider"
                    :options="aiProviderOptions"
                    optionLabel="label"
                    optionValue="value"
                    fluid
                  />
                </div>
                <div class="flex flex-col gap-1">
                  <label for="ctrl-ai-model" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("aiSettings.modelName") }}
                  </label>
                  <InputText id="ctrl-ai-model" v-model="aiModel" fluid />
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div class="flex flex-col gap-1">
                  <label for="ctrl-ai-fee" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.aiExtraFee") }} (NZD/mo)
                  </label>
                  <InputText id="ctrl-ai-fee" v-model="aiExtraFeeText" inputmode="decimal" fluid />
                </div>
                <div class="flex flex-col gap-1">
                  <label for="ctrl-ai-limit" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("admin.aiMonthlyReqLimit") }}
                  </label>
                  <InputText id="ctrl-ai-limit" v-model="aiRequestLimitText" inputmode="numeric" fluid />
                </div>
              </div>

              <Button type="button" severity="primary" size="small" :disabled="busy" @click="saveManagedAi">
                {{ t("admin.saveManagedAi") }}
              </Button>
            </div>
          </template>
        </Card>

        <!-- Recent Invoices for This Store -->
        <Card v-if="projectInvoices.length" class="card-inner">
          <template #content>
            <div class="space-y-2.5 text-xs">
              <strong class="block text-sm font-bold text-text">{{ t("billing.invoicesTitle") }}</strong>
              <div class="divide-y divide-white/8">
                <div
                  v-for="inv in projectInvoices.slice(0, 8)"
                  :key="inv.id"
                  class="py-2 flex items-center justify-between gap-2"
                >
                  <div>
                    <strong class="text-text">{{ inv.invoiceNumber }}</strong>
                    <span class="text-muted ml-2">{{ inv.period }} · Due {{ inv.dueDate }}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <strong class="tabular-nums text-text">{{ money(inv.totalCents, "NZD") }}</strong>
                    <Tag :value="inv.status" :severity="inv.status === 'paid' ? 'success' : inv.status === 'overdue' ? 'danger' : 'warn'" class="text-[10px]! uppercase" />
                  </div>
                </div>
              </div>
            </div>
          </template>
        </Card>
      </div>

      <!-- TAB 4: TEAM & OWNERSHIP -->
      <div v-else-if="drawerTab === 'team'" class="space-y-4">
        <Card class="card-inner">
          <template #content>
            <form class="space-y-3" @submit.prevent="assignUser">
              <strong class="block text-sm font-bold text-text">{{ t("admin.assignUserTitle") }}</strong>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <InputText
                  v-model="assignEmail"
                  type="email"
                  placeholder="user@store.co.nz"
                  required
                  fluid
                />
                <Select
                  v-model="assignRole"
                  :options="roleOptions"
                  optionLabel="label"
                  optionValue="value"
                  fluid
                />
              </div>
              <Button type="submit" severity="primary" size="small" :disabled="busy">
                {{ t("admin.assignUserButton") }}
              </Button>
            </form>
          </template>
        </Card>

        <!-- Current Members -->
        <Card class="card-inner">
          <template #content>
            <div class="space-y-2.5 text-xs">
              <strong class="block text-sm font-bold text-text">
                {{ t("team.membersTitle") }} ({{ projectMembers.length }})
              </strong>
              <div v-if="!projectMembers.length" class="text-muted">{{ t("team.noMembersYet") }}</div>
              <div v-else class="divide-y divide-white/8">
                <div
                  v-for="m in projectMembers"
                  :key="m.uid"
                  class="py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <div class="min-w-0">
                    <strong class="block text-text truncate">{{ m.displayName }}</strong>
                    <span class="text-muted truncate">{{ m.email }} · {{ t(`team.roles.${m.role}`) }}</span>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <Tag :value="m.status" :severity="m.status === 'active' ? 'success' : 'danger'" class="text-[10px]! uppercase" />
                    <Button
                      v-if="m.role !== 'store_owner'"
                      type="button"
                      size="small"
                      severity="secondary"
                      variant="outlined"
                      :disabled="busy"
                      @click="toggleMemberStatus(m)"
                    >
                      {{ m.status === "active" ? t("admin.disableUser") : t("admin.enableUser") }}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </Card>

        <!-- Transfer Ownership -->
        <Card class="card-inner">
          <template #content>
            <form class="space-y-3" @submit.prevent="transferOwnership">
              <strong class="block text-sm font-bold text-text">{{ t("admin.transferOwnershipTitle") }}</strong>
              <p class="text-xs text-muted m-0">{{ t("admin.transferOwnershipHint") }}</p>
              <InputText
                v-model="transferEmail"
                type="email"
                placeholder="new-owner@store.co.nz"
                required
                fluid
              />
              <Button type="submit" severity="warn" variant="outlined" size="small" :disabled="busy || !transferEmail.trim()">
                {{ t("admin.transferOwnershipButton") }}
              </Button>
            </form>
          </template>
        </Card>
      </div>

      <!-- TAB 5: ALERTS & PRIVATE CRM NOTES -->
      <div v-else-if="drawerTab === 'notes'" class="space-y-4">
        <Card class="card-inner">
          <template #content>
            <div class="space-y-3">
              <strong class="block text-sm font-bold text-text">{{ t("admin.crmNotesTitle") }}</strong>
              <p class="text-xs text-muted m-0">{{ t("admin.crmNotesHint") }}</p>
              <div class="flex flex-col gap-1">
                <label for="crm-lead-source" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.leadSourceLabel") }}
                </label>
                <InputText
                  id="crm-lead-source"
                  v-model="crmLeadSource"
                  placeholder="Walk-in, Referral, Facebook, Local Chamber..."
                  fluid
                />
              </div>
              <div class="flex flex-col gap-1">
                <label for="crm-notes-body" class="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {{ t("admin.internalNotesLabel") }}
                </label>
                <Textarea
                  id="crm-notes-body"
                  v-model="crmNotes"
                  rows="4"
                  :placeholder="t('admin.internalNotesPlaceholder')"
                  fluid
                />
              </div>
              <Button type="button" severity="primary" size="small" :disabled="busy" @click="saveCrmNote">
                {{ t("common.save") }}
              </Button>
            </div>
          </template>
        </Card>

        <Card class="card-inner">
          <template #content>
            <div class="space-y-3">
              <strong class="block text-sm font-bold text-text">{{ t("admin.storeAlertsTitle") }}</strong>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Select
                  v-model="bannerSeverity"
                  :options="bannerSeverityOptions"
                  optionLabel="label"
                  optionValue="value"
                  fluid
                />
                <InputText
                  v-model="bannerMessage"
                  class="sm:col-span-2"
                  :placeholder="t('admin.bannerPlaceholder')"
                  fluid
                />
              </div>
              <div class="flex flex-wrap gap-2">
                <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy" @click="saveBanner">
                  {{ t("admin.setBanner") }}
                </Button>
                <Button type="button" severity="secondary" variant="text" size="small" :disabled="busy" @click="clearBanner">
                  {{ t("admin.clearBanner") }}
                </Button>
              </div>

              <div class="pt-3 border-t border-white/8 space-y-2">
                <InputText v-model="emailSubject" :placeholder="t('support.subjectLabel')" fluid />
                <Textarea v-model="emailBody" rows="3" :placeholder="t('admin.emailBodyPlaceholder')" fluid />
                <div class="flex flex-wrap gap-2">
                  <Button type="button" severity="warn" size="small" :disabled="busy || !emailSubject.trim()" @click="sendEmail('overdue_warning')">
                    {{ t("admin.sendOverdueWarning") }}
                  </Button>
                  <Button type="button" severity="secondary" variant="outlined" size="small" :disabled="busy || !emailSubject.trim()" @click="sendEmail('store_alert')">
                    {{ t("admin.sendStoreAlert") }}
                  </Button>
                </div>
              </div>
            </div>
          </template>
        </Card>
      </div>

      <!-- TAB 6: AUDIT TIMELINE -->
      <div v-else class="space-y-3">
        <Card class="card-inner">
          <template #content>
            <div class="space-y-2.5 text-xs">
              <strong class="block text-sm font-bold text-text">{{ t("team.auditTitle") }}</strong>
              <div v-if="!projectAuditLogs.length" class="text-muted">{{ t("team.noAuditYet") }}</div>
              <div v-else class="divide-y divide-white/8">
                <div
                  v-for="entry in projectAuditLogs.slice(0, 30)"
                  :key="entry.id"
                  class="py-2 space-y-0.5"
                >
                  <div class="flex items-center justify-between gap-2">
                    <strong class="text-text">{{ entry.summary }}</strong>
                    <span class="text-[11px] text-muted tabular-nums shrink-0">
                      {{ new Date(entry.createdAt).toLocaleString() }}
                    </span>
                  </div>
                  <span class="text-[11px] text-muted">
                    {{ entry.actorEmail }} · {{ entry.action }}
                  </span>
                </div>
              </div>
            </div>
          </template>
        </Card>
      </div>
    </div>
  </Drawer>
</template>

<script setup lang="ts">
/**
 * Multi-tab Platform Owner inspector drawer for managing a client workspace's
 * lifecycle, feature flags, Stripe/invoice billing, Managed AI quota, team, and CRM notes.
 *
 * Connected to:
 * - Rendered inside `AdminBackofficeView.vue` (`/admin` route).
 * - Dispatches admin mutations via `useWorkspace` (`src/stores/workspace.ts`) backed by
 *   `functions/src/provisioning.ts`, `functions/src/stripe.ts`, and `functions/src/billing.ts`.
 */
import { computed, reactive, ref, shallowRef, watch } from "vue";
import { Ban, Download, Link2, Lock, Sparkles, Unlock } from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import Drawer from "primevue/drawer";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import ProgressBar from "primevue/progressbar";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { useWorkspace } from "@/stores/workspace";
import { friendlyError } from "@/stores/expenses";
import { formatIsoDate, money, parseOptionalMoney, today } from "@/lib/finance";
import type { AppMode, BusinessSize } from "@/lib/types";
import {
  BUSINESS_SIZE_OPTIONS,
  DEFAULT_WORKSPACE_FEATURES,
  getPlanForBusinessSize,
  getTrialDaysRemaining,
  type AiUsageMonth,
  type AuditLogEntry,
  type StoreInvoice,
  type StoreRole,
  type WorkspaceDocument,
  type WorkspaceFeatureFlags,
  type WorkspaceLifecycleStatus,
  type WorkspaceMember,
} from "@/lib/saas-types";
import { useI18n } from "@/lib/i18n";

const props = defineProps<{
  target: WorkspaceDocument | null;
}>();

const emit = defineEmits<{
  (e: "close"): void;
}>();

const workspace = useWorkspace();
const { t } = useI18n();

// --- Inspector Tabs & Draft State ---
type DrawerTab = "overview" | "access" | "billing" | "team" | "notes" | "audit";
const drawerTab = shallowRef<DrawerTab>("overview");

const drawerTabOptions = computed(() => [
  { value: "overview" as const, label: t("admin.drawerTabs.overview") },
  { value: "access" as const, label: t("admin.drawerTabs.access") },
  { value: "billing" as const, label: t("admin.drawerTabs.billing") },
  { value: "team" as const, label: t("admin.drawerTabs.team") },
  { value: "notes" as const, label: t("admin.drawerTabs.notes") },
  { value: "audit" as const, label: t("admin.drawerTabs.audit") },
]);

const workspaceMode = shallowRef<AppMode>("business");
const businessSize = shallowRef<BusinessSize>("small");
const planId = shallowRef("small-shop");
const lifecycleStatus = shallowRef<WorkspaceLifecycleStatus>("active");
const monthlyFeeText = shallowRef("33.00");
const overdueDaysText = shallowRef("0");
const graceDaysText = shallowRef("7");
const blockReason = shallowRef("");
const blockClientMessage = shallowRef("");
const allowExportWhileBlocked = shallowRef(true);

const featuresDraft = reactive<WorkspaceFeatureFlags>({
  ...DEFAULT_WORKSPACE_FEATURES,
});

const aiEnabled = shallowRef(false);
const aiProvider = shallowRef<"gemini" | "openai" | "claude">("gemini");
const aiModel = shallowRef("gemini-3.5-flash-lite");
const aiExtraFeeText = shallowRef("12.00");
const aiRequestLimitText = shallowRef("300");

const assignEmail = shallowRef("");
const assignRole = shallowRef<StoreRole>("store_admin");
const transferEmail = shallowRef("");

const bannerSeverity = shallowRef<"info" | "warn" | "error">("warn");
const bannerMessage = shallowRef("");
const emailSubject = shallowRef("");
const emailBody = shallowRef("");

const crmLeadSource = shallowRef("");
const crmNotes = shallowRef("");

const generatedPayUrl = shallowRef("");
const copiedPayUrl = shallowRef(false);

const projectMembers = ref<WorkspaceMember[]>([]);
const projectInvoices = ref<StoreInvoice[]>([]);
const projectAuditLogs = ref<AuditLogEntry[]>([]);
const projectAiUsage = ref<AiUsageMonth | null>(null);

const busy = shallowRef(false);
const errorMsg = shallowRef("");
const successMsg = shallowRef("");

// --- Derived Metrics & Select Options ---
const modeOptions = computed(() => [
  { value: "personal" as const, label: t("onboarding.personalBadge") },
  { value: "business" as const, label: t("onboarding.businessBadge") },
]);

const businessSizeOptions = computed(() =>
  BUSINESS_SIZE_OPTIONS.map((opt) => ({
    value: opt.id,
    label: `${t(opt.labelKey)} (${t(opt.teamRangeKey)})`,
  })),
);

const planOptions = computed(() => [
  { value: "personal-free", label: "Personal Free ($0.00/mo)" },
  ...workspace.platformConfig.pricingPlans.map((plan) => ({
    value: plan.id,
    label: `${plan.name} (${money(plan.monthlyPriceCents, "NZD")}/mo)`,
  })),
]);

const lifecycleOptions = computed(() => [
  { value: "pending_payment" as const, label: t("billing.status.pending_payment") },
  { value: "trial" as const, label: t("billing.status.trial") },
  { value: "active" as const, label: t("billing.status.active") },
  { value: "complimentary" as const, label: t("billing.status.complimentary") },
  { value: "past_due" as const, label: t("billing.status.past_due") },
  { value: "read_only" as const, label: t("billing.status.read_only") },
  { value: "paused" as const, label: t("billing.status.paused") },
  { value: "suspended" as const, label: t("billing.status.suspended") },
  { value: "archived" as const, label: t("billing.status.archived") },
]);

const aiProviderOptions = [
  { value: "gemini" as const, label: "Google Gemini" },
  { value: "openai" as const, label: "OpenAI" },
  { value: "claude" as const, label: "Anthropic Claude" },
];

const roleOptions = computed(() => [
  { value: "store_owner" as const, label: t("team.roles.store_owner") },
  { value: "store_admin" as const, label: t("team.roles.store_admin") },
  { value: "manager" as const, label: t("team.roles.manager") },
  { value: "staff" as const, label: t("team.roles.staff") },
  { value: "viewer" as const, label: t("team.roles.viewer") },
]);

const bannerSeverityOptions = [
  { value: "info" as const, label: "Info" },
  { value: "warn" as const, label: "Warning" },
  { value: "error" as const, label: "Critical" },
];

const trialDaysLeft = computed(() =>
  props.target?.lifecycleStatus === "trial"
    ? getTrialDaysRemaining(props.target.billing.trialEndsAt)
    : null,
);

const effectiveMonthlyFeeCents = computed(() => {
  if (!props.target) return 0;
  return (
    (props.target.billing.monthlyBaseCents || 0) +
    (props.target.managedAi?.enabled ? props.target.managedAi.extraMonthlyFeeCents || 0 : 0)
  );
});

const whatsappPayLinkUrl = computed(() => {
  if (!generatedPayUrl.value || !props.target) return "";
  const msg = `Hi ${props.target.name}, here is your secure payment link to activate Together Business:\n${generatedPayUrl.value}`;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
});

function statusSeverity(
  status: WorkspaceLifecycleStatus,
): "success" | "info" | "warn" | "danger" | "secondary" {
  if (status === "active" || status === "complimentary") return "success";
  if (status === "trial") return "info";
  if (status === "past_due" || status === "pending_payment" || status === "paused") return "warn";
  if (status === "read_only" || status === "suspended") return "danger";
  return "secondary";
}

// --- Sync Draft State on Target Change ---
async function loadInspectorDetails(wsId: string) {
  projectMembers.value = [];
  projectInvoices.value = [];
  projectAuditLogs.value = [];
  projectAiUsage.value = null;
  crmLeadSource.value = "";
  crmNotes.value = "";
  try {
    const details = await workspace.adminFetchProjectDetails(wsId);
    // Discard stale responses if the admin switched to a different store while fetching.
    if (props.target?.id !== wsId) return;
    projectMembers.value = details.members;
    projectInvoices.value = details.invoices;
    projectAuditLogs.value = details.auditLogs;
    projectAiUsage.value = details.aiUsage;
    crmLeadSource.value = details.adminNote?.leadSource ?? "";
    crmNotes.value = details.adminNote?.notes ?? "";
  } catch {
    // Non-fatal
  }
}

watch(
  () => props.target,
  (ws) => {
    if (!ws) return;
    drawerTab.value = "overview";
    errorMsg.value = "";
    successMsg.value = "";
    generatedPayUrl.value = "";
    workspaceMode.value = ws.mode;
    businessSize.value = ws.businessSize ?? "small";
    planId.value = ws.billing.planId || (ws.mode === "business" ? "small-shop" : "personal-free");
    lifecycleStatus.value = ws.lifecycleStatus;
    monthlyFeeText.value = (ws.billing.monthlyBaseCents / 100).toFixed(2);
    overdueDaysText.value = String(ws.billing.overdueDays ?? 0);
    graceDaysText.value = String(ws.billing.graceDays ?? 7);
    blockReason.value = ws.blockReason ?? "";
    blockClientMessage.value = ws.blockClientMessage ?? "";
    allowExportWhileBlocked.value = ws.allowExportWhileBlocked !== false;
    Object.assign(featuresDraft, DEFAULT_WORKSPACE_FEATURES, ws.featureFlags ?? {});
    aiEnabled.value = Boolean(ws.managedAi?.enabled);
    aiProvider.value = ws.managedAi?.provider ?? "gemini";
    aiModel.value = ws.managedAi?.model ?? "gemini-3.5-flash-lite";
    aiExtraFeeText.value = ((ws.managedAi?.extraMonthlyFeeCents ?? 1200) / 100).toFixed(2);
    aiRequestLimitText.value = String(ws.managedAi?.monthlyRequestLimit ?? 300);
    bannerSeverity.value = ws.supportBanner?.severity ?? "warn";
    bannerMessage.value = ws.supportBanner?.message ?? "";
    void loadInspectorDetails(ws.id);
  },
  { immediate: true },
);

function onModeChanged() {
  if (workspaceMode.value === "personal") {
    planId.value = "personal-free";
    monthlyFeeText.value = "0.00";
  } else if (planId.value === "personal-free") {
    const matched = getPlanForBusinessSize(businessSize.value, workspace.platformConfig.pricingPlans);
    planId.value = matched.id;
    monthlyFeeText.value = (matched.monthlyPriceCents / 100).toFixed(2);
  }
}

function onSizeChanged() {
  const matched = getPlanForBusinessSize(businessSize.value, workspace.platformConfig.pricingPlans);
  planId.value = matched.id;
  workspaceMode.value = "business";
  monthlyFeeText.value = (matched.monthlyPriceCents / 100).toFixed(2);
}

function onPlanChanged() {
  if (planId.value === "personal-free") {
    workspaceMode.value = "personal";
    monthlyFeeText.value = "0.00";
    return;
  }
  const match = workspace.platformConfig.pricingPlans.find((p) => p.id === planId.value);
  if (match) {
    workspaceMode.value = "business";
    if (match.businessSize) businessSize.value = match.businessSize;
    monthlyFeeText.value = (match.monthlyPriceCents / 100).toFixed(2);
  }
}

// --- Lifecycle, Billing & Managed AI Actions ---
async function enableStore(targetStatus: "active" | "complimentary") {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  successMsg.value = "";
  try {
    await workspace.adminEnableWorkspace(props.target.id, targetStatus);
    lifecycleStatus.value = targetStatus;
    blockReason.value = "";
    blockClientMessage.value = "";
    successMsg.value = t("admin.storeUpdatedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function applyBlock(status: "suspended" | "pending_payment" | "read_only" | "paused") {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  successMsg.value = "";
  try {
    await workspace.adminBlockWorkspace({
      workspaceId: props.target.id,
      status,
      blockReason: blockReason.value,
      blockClientMessage: blockClientMessage.value,
      allowExportWhileBlocked: allowExportWhileBlocked.value,
    });
    lifecycleStatus.value = status;
    successMsg.value = t("admin.storeUpdatedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function extendTrial(days: number) {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  successMsg.value = "";
  try {
    await workspace.adminExtendTrial(props.target.id, days);
    lifecycleStatus.value = "trial";
    successMsg.value = t("admin.trialExtendedToast", { days });
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function saveFeatureFlags() {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  successMsg.value = "";
  try {
    await workspace.adminUpdateWorkspace(props.target.id, {
      featureFlags: { ...featuresDraft },
    });
    successMsg.value = t("admin.storeUpdatedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function saveControls() {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  successMsg.value = "";
  try {
    const selectedPlan = workspace.platformConfig.pricingPlans.find(
      (p) => p.id === planId.value,
    );
    let resolvedPlanName = props.target.billing.planName;
    if (planId.value === "personal-free") {
      resolvedPlanName = "Personal Free";
    } else if (selectedPlan?.name) {
      resolvedPlanName = selectedPlan.name;
    }

    const isStandingGood =
      lifecycleStatus.value === "active" || lifecycleStatus.value === "complimentary";
    const parsedOverdueRaw = Number.parseInt(overdueDaysText.value, 10);
    const parsedOverdueDays = isStandingGood
      ? 0
      : Number.isFinite(parsedOverdueRaw)
        ? Math.max(0, parsedOverdueRaw)
        : 0;
    const parsedGraceRaw = Number.parseInt(graceDaysText.value, 10);
    const parsedGraceDays = Number.isFinite(parsedGraceRaw)
      ? Math.max(0, parsedGraceRaw)
      : 7;

    await workspace.adminUpdateWorkspace(props.target.id, {
      mode: workspaceMode.value,
      businessSize: businessSize.value,
      ownerUid: props.target.ownerUid,
      lifecycleStatus: lifecycleStatus.value,
      billing: {
        planId: planId.value,
        planName: resolvedPlanName,
        monthlyBaseCents: parseOptionalMoney(monthlyFeeText.value),
        overdueDays: parsedOverdueDays,
        graceDays: parsedGraceDays,
      },
      ...(selectedPlan
        ? {
            quotas: {
              maxUsers: selectedPlan.maxUsers,
              maxProducts: selectedPlan.maxProducts,
            },
          }
        : {}),
    });
    successMsg.value = t("admin.storeUpdatedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function generateStripeLink() {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    generatedPayUrl.value = await workspace.adminGeneratePaymentLink({
      workspaceId: props.target.id,
      planId: planId.value !== "personal-free" ? planId.value : undefined,
      interval: props.target.billing.billingInterval ?? "month",
    });
    successMsg.value = t("admin.stripeLinkReady");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function copyPayUrl() {
  if (!generatedPayUrl.value) return;
  try {
    await navigator.clipboard.writeText(generatedPayUrl.value);
    copiedPayUrl.value = true;
    setTimeout(() => {
      copiedPayUrl.value = false;
    }, 2000);
  } catch {
    // URL input remains visible
  }
}

async function saveManagedAi() {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  successMsg.value = "";
  try {
    const extraFeeCents = parseOptionalMoney(aiExtraFeeText.value);
    const reqLimit = Math.max(50, Number.parseInt(aiRequestLimitText.value, 10) || 300);
    await workspace.adminUpdateWorkspace(props.target.id, {
      managedAi: {
        enabled: aiEnabled.value,
        provider: aiProvider.value,
        model: aiModel.value.trim() || "gemini-3.5-flash-lite",
        extraMonthlyFeeCents: extraFeeCents,
        monthlyRequestLimit: reqLimit,
        monthlyTokenLimit: reqLimit * 2000,
        updatedAt: Date.now(),
      },
      billing: {
        aiAddonCents: aiEnabled.value ? extraFeeCents : 0,
      },
    });
    successMsg.value = t("admin.managedAiSavedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function generateInvoice() {
  if (!props.target || busy.value) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    const due = formatIsoDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
    const inv = await workspace.adminCreateAndSendInvoice({
      workspace: props.target,
      period: today().slice(0, 7),
      dueDate: due,
      sendEmail: true,
    });
    projectInvoices.value = [inv, ...projectInvoices.value];
    successMsg.value = `Invoice ${inv.invoiceNumber} created & queued for email.`;
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

// --- Team, CRM Notes, Banners & Snapshot Export ---
async function assignUser() {
  if (!props.target || !assignEmail.value.trim()) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    await workspace.adminAssignUser({
      workspaceId: props.target.id,
      email: assignEmail.value.trim().toLowerCase(),
      role: assignRole.value,
    });
    assignEmail.value = "";
    successMsg.value = t("admin.userAssignedToast");
    void loadInspectorDetails(props.target.id);
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function toggleMemberStatus(member: WorkspaceMember) {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    const nextStatus = member.status === "active" ? "disabled" : "active";
    await workspace.adminSetMemberStatus(props.target.id, member.uid, nextStatus);
    projectMembers.value = projectMembers.value.map((m) =>
      m.uid === member.uid ? { ...m, status: nextStatus } : m,
    );
    successMsg.value = t("admin.storeUpdatedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function transferOwnership() {
  if (!props.target || !transferEmail.value.trim()) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    await workspace.adminTransferOwnership(
      props.target.id,
      transferEmail.value.trim().toLowerCase(),
    );
    transferEmail.value = "";
    successMsg.value = t("admin.ownershipTransferredToast");
    void loadInspectorDetails(props.target.id);
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function saveCrmNote() {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    await workspace.adminSaveWorkspaceNote({
      workspaceId: props.target.id,
      leadSource: crmLeadSource.value.trim(),
      notes: crmNotes.value.trim(),
    });
    successMsg.value = t("admin.crmNotesSavedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function saveBanner() {
  if (!props.target || !bannerMessage.value.trim()) return;
  busy.value = true;
  try {
    await workspace.adminUpdateWorkspace(props.target.id, {
      supportBanner: {
        severity: bannerSeverity.value,
        message: bannerMessage.value.trim(),
      },
    });
    successMsg.value = t("admin.bannerSavedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function clearBanner() {
  if (!props.target) return;
  busy.value = true;
  try {
    await workspace.adminUpdateWorkspace(props.target.id, {
      supportBanner: null,
    });
    bannerMessage.value = "";
    successMsg.value = t("admin.bannerClearedToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function sendEmail(template: "store_alert" | "overdue_warning") {
  if (!props.target) return;
  busy.value = true;
  errorMsg.value = "";
  try {
    const recipients = [
      props.target.billing.billingEmail,
      props.target.ownerEmail,
      ...(props.target.notificationPrefs?.alertEmails ?? []),
    ].filter(Boolean);
    await workspace.adminSendStoreAlert({
      workspaceId: props.target.id,
      to: [...new Set(recipients)],
      subject: emailSubject.value.trim(),
      message: emailBody.value.trim(),
      template,
    });
    emailSubject.value = "";
    emailBody.value = "";
    successMsg.value = t("admin.emailSentToast");
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}

async function exportJson() {
  if (!props.target) return;
  busy.value = true;
  try {
    const json = await workspace.adminExportWorkspaceJson(props.target.id);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${props.target.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-snapshot.json`;
    a.click();
    URL.revokeObjectURL(url);
    successMsg.value = "Snapshot downloaded.";
  } catch (reason) {
    errorMsg.value = friendlyError(reason);
  } finally {
    busy.value = false;
  }
}
</script>
