<template>
  <BusinessReportsView v-if="store.isBusinessMode" />
  <div v-else class="grid grid-cols-1 gap-4 sm:gap-5 min-w-0">
    <!-- Timeframe & Range Controls -->
    <Card class="min-w-0" aria-label="Report timeframe controls">
      <template #content>
        <div class="space-y-3.5 min-w-0">
          <div class="flex flex-wrap items-center gap-3">
            <SelectButton
              v-model="mode"
              :options="reportPeriodOptions"
              optionLabel="label"
              optionValue="value"
              :allowEmpty="false"
              aria-label="Report period"
              class="w-full sm:w-auto overflow-x-auto"
            />

            <Button
              type="button"
              severity="secondary"
              variant="outlined"
              size="small"
              class="inline-flex items-center gap-1.5 ml-auto"
              @click="exportCsv"
            >
              <Download :size="15" />
              <span>{{ t("reports.exportReport") }}</span>
            </Button>
          </div>

          <!-- Week Picker Controls -->
          <div
            v-if="mode === 'week'"
            class="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]"
          >
            <div class="flex flex-wrap items-center gap-2 text-xs font-medium text-muted">
              <Button
                type="button"
                variant="text"
                severity="secondary"
                size="small"
                rounded
                :aria-label="t('weeklyLimit.prevWeek')"
                :title="t('weeklyLimit.prevWeek')"
                @click="store.previousWeek()"
              >
                <ChevronLeft :size="16" />
              </Button>
              <Calendar :size="15" class="text-accent" />
              <label for="report-week-date">{{ t("reports.weekContaining") }}</label>
              <DatePicker
                v-model="selectedWeekDate"
                inputId="report-week-date"
                dateFormat="yy-mm-dd"
                showIcon
                iconDisplay="input"
              />
              <Button
                type="button"
                variant="text"
                severity="secondary"
                size="small"
                rounded
                :aria-label="t('weeklyLimit.nextWeek')"
                :title="t('weeklyLimit.nextWeek')"
                @click="store.nextWeek()"
              >
                <ChevronRight :size="16" />
              </Button>
            </div>
            <span class="text-xs text-muted tabular-nums">
              {{ store.weekStart }} – {{ store.weekEnd }} ({{ store.weekWeekdayRangeLong }})
            </span>
          </div>

          <!-- Month Picker Controls -->
          <div
            v-if="mode === 'month'"
            class="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]"
          >
            <div class="flex flex-wrap items-center gap-2 text-xs font-medium text-muted">
              <Button
                type="button"
                variant="text"
                severity="secondary"
                size="small"
                rounded
                :aria-label="t('reports.prevMonth')"
                :title="t('reports.prevMonth')"
                @click="stepMonth(-1)"
              >
                <ChevronLeft :size="16" />
              </Button>
              <Calendar :size="15" class="text-accent" />
              <label for="report-month-picker">{{ t("common.month") }}</label>
              <DatePicker
                v-model="selectedReportMonth"
                inputId="report-month-picker"
                view="month"
                dateFormat="mm/yy"
                :manualInput="false"
                showIcon
                iconDisplay="input"
              />
              <Button
                type="button"
                variant="text"
                severity="secondary"
                size="small"
                rounded
                :aria-label="t('reports.nextMonth')"
                :title="t('reports.nextMonth')"
                @click="stepMonth(1)"
              >
                <ChevronRight :size="16" />
              </Button>
            </div>

            <div class="flex items-center gap-1.5">
              <Button
                type="button"
                size="small"
                severity="secondary"
                variant="outlined"
                class="text-xs!"
                @click="setCurrentMonth"
              >
                {{ t("reports.thisMonth") }}
              </Button>
              <Button
                type="button"
                size="small"
                severity="secondary"
                variant="outlined"
                class="text-xs!"
                @click="setPreviousMonth"
              >
                {{ t("reports.lastMonth") }}
              </Button>
            </div>
          </div>

          <!-- Custom Date Range Controls -->
          <div
            v-if="mode === 'custom'"
            class="space-y-3 p-3.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border)]"
          >
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="flex flex-col gap-1 text-xs font-medium text-muted">
                <label for="report-from-date">{{ t("reports.from") }}</label>
                <DatePicker
                  v-model="selectedFromDate"
                  inputId="report-from-date"
                  dateFormat="yy-mm-dd"
                  showIcon
                  iconDisplay="input"
                  fluid
                />
              </div>
              <div class="flex flex-col gap-1 text-xs font-medium text-muted">
                <label for="report-to-date">{{ t("reports.to") }}</label>
                <DatePicker
                  v-model="selectedToDate"
                  inputId="report-to-date"
                  dateFormat="yy-mm-dd"
                  :minDate="selectedFromDate ?? undefined"
                  showIcon
                  iconDisplay="input"
                  fluid
                />
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/8">
              <div class="flex flex-wrap items-center gap-1.5">
                <Button
                  v-for="preset in customPresets"
                  :key="preset.id"
                  type="button"
                  size="small"
                  severity="secondary"
                  variant="outlined"
                  class="text-xs!"
                  @click="applyCustomPreset(preset.id)"
                >
                  {{ preset.label }}
                </Button>
              </div>
              <span class="text-xs text-muted tabular-nums">
                {{ activePeriodLabel }} · {{ t("reports.daysWindow", { count: periodSummary.daysCount }) }}
              </span>
            </div>
          </div>
        </div>
      </template>
    </Card>

    <!-- AI Money Advisor Dynamic Report Studio -->
    <Card class="min-w-0" aria-label="AI Money Advisor Report Insights">
      <template #content>
        <div class="space-y-4 min-w-0">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-start gap-3 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-[var(--success-bg)] border border-[var(--success-border)] text-accent flex items-center justify-center shrink-0">
                <AiProviderIcon :provider="providerInfo.provider" :size="20" />
              </div>
              <div class="min-w-0 space-y-0.5">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-base sm:text-lg font-bold text-text m-0 leading-snug">
                    {{ t("reports.aiAdvisorTitle") }}
                  </h2>
                  <Tag
                    v-if="aiPlan && useAiOrder"
                    :value="t('reports.aiReorderedBadge')"
                    severity="success"
                  />
                </div>
                <p class="text-xs text-muted m-0 leading-relaxed">
                  {{ t("reports.aiAdvisorDesc") }} ·
                  <span class="text-text font-medium">{{ providerInfo.providerName }} ({{ providerInfo.model }})</span>
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                v-if="aiPlan"
                type="button"
                size="small"
                severity="secondary"
                variant="outlined"
                class="inline-flex items-center gap-1.5"
                @click="useAiOrder = !useAiOrder"
              >
                <ArrowUpDown :size="14" />
                <span>{{ useAiOrder ? t("reports.showDefaultOrder") : t("reports.applyAiOrder") }}</span>
              </Button>

              <Button
                v-if="!providerInfo.ready"
                asChild
                v-slot="slotProps"
                severity="primary"
                size="small"
              >
                <RouterLink
                  to="/settings/ai"
                  :class="[slotProps.class, 'inline-flex items-center gap-1.5 text-xs! font-bold! no-underline']"
                >
                  <SlidersHorizontal :size="14" />
                  <span>{{ t("aiSettings.setupNow") }}</span>
                </RouterLink>
              </Button>

              <Button
                v-else
                type="button"
                size="small"
                severity="primary"
                :disabled="aiAnalyzing"
                class="inline-flex items-center gap-1.5"
                @click="runAiReportAnalysis"
              >
                <RefreshCw v-if="aiAnalyzing" :size="15" class="animate-spin" />
                <Sparkles v-else :size="15" />
                <span>
                  {{
                    aiAnalyzing
                      ? t("reports.aiAnalyzing")
                      : aiPlan
                        ? t("reports.refreshAiReport")
                        : t("reports.analyzeAndReorganize")
                  }}
                </span>
              </Button>
            </div>
          </div>

          <!-- Stale Period Notice -->
          <Message
            v-if="aiPlan && aiPlanKey !== currentPeriodKey"
            severity="info"
            :closable="false"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 w-full text-xs">
              <span>{{ t("reports.aiStaleNotice") }}</span>
              <Button
                type="button"
                size="small"
                severity="secondary"
                variant="text"
                class="text-xs!"
                :disabled="aiAnalyzing"
                @click="runAiReportAnalysis"
              >
                {{ t("reports.reanalyzeNow") }}
              </Button>
            </div>
          </Message>

          <!-- AI Error State -->
          <Message v-if="aiError" severity="error" :closable="false">
            <div class="flex flex-wrap items-center gap-3 w-full text-xs">
              <AlertTriangle :size="17" class="shrink-0" />
              <span class="flex-1">{{ aiError }}</span>
              <Button type="button" size="small" severity="secondary" @click="runAiReportAnalysis">
                {{ t("common.retry") || "Retry" }}
              </Button>
            </div>
          </Message>

          <!-- AI Executive Briefing, Alerts & Recommendations -->
          <div v-if="aiPlan" class="space-y-3.5 pt-1">
            <Card class="card-inner" :class="statusCardClass(aiPlan.overallStatus)">
              <template #content>
                <div class="grid gap-2">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                      <Tag
                        :value="
                          aiPlan.overallStatus === 'on_track'
                            ? t('ai.statusOnTrack')
                            : aiPlan.overallStatus === 'caution'
                              ? t('ai.statusCaution')
                              : t('ai.statusCritical')
                        "
                        :severity="
                          aiPlan.overallStatus === 'on_track'
                            ? 'success'
                            : aiPlan.overallStatus === 'caution'
                              ? 'warn'
                              : 'danger'
                        "
                      />
                      <h3 class="text-sm sm:text-base font-bold text-text m-0">
                        {{ aiPlan.headline }}
                      </h3>
                    </div>
                    <span class="text-[11px] text-muted">{{ activePeriodLabel }}</span>
                  </div>
                  <p class="text-xs sm:text-sm text-text/90 m-0 leading-relaxed">
                    {{ aiPlan.summary }}
                  </p>
                </div>
              </template>
            </Card>

            <!-- Dynamic AI Alerts Stack -->
            <div v-if="aiPlan.globalAlerts.length" class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <Card
                v-for="alert in aiPlan.globalAlerts"
                :key="alert.id"
                class="card-inner"
                :class="alertCardClass(alert.severity)"
              >
                <template #content>
                  <div class="flex flex-col justify-between gap-2 text-xs h-full">
                    <div class="space-y-1">
                      <div class="flex items-start justify-between gap-2">
                        <div class="flex items-center gap-1.5 font-bold">
                          <AlertTriangle v-if="alert.severity === 'danger' || alert.severity === 'warn'" :size="15" class="shrink-0" />
                          <CheckCircle2 v-else-if="alert.severity === 'success'" :size="15" class="shrink-0" />
                          <Info v-else :size="15" class="shrink-0" />
                          <span>{{ alert.title }}</span>
                        </div>
                        <Tag
                          v-if="alert.metric"
                          :value="alert.metric"
                          :severity="tagSeverity(alert.severity)"
                          class="shrink-0 text-[10px]!"
                        />
                      </div>
                      <p class="m-0 opacity-90 leading-relaxed">{{ alert.message }}</p>
                    </div>

                    <div v-if="alert.relatedSection" class="flex justify-end">
                      <Button
                        type="button"
                        variant="text"
                        severity="secondary"
                        size="small"
                        class="text-[11px]! py-0.5! px-2!"
                        @click="scrollToSection(alert.relatedSection)"
                      >
                        <span>{{ t("reports.jumpToSection") }}</span>
                        <ArrowDownRight :size="13" />
                      </Button>
                    </div>
                  </div>
                </template>
              </Card>
            </div>

            <!-- Actionable Recommendations -->
            <Card v-if="aiPlan.recommendations.length" class="card-inner">
              <template #content>
                <div class="space-y-2">
                  <span class="block text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {{ t("ai.recommendations") }}
                  </span>
                  <ul class="m-0 pl-4 grid gap-1.5 text-xs text-text">
                    <li v-for="(rec, idx) in aiPlan.recommendations" :key="idx">
                      {{ rec }}
                    </li>
                  </ul>
                </div>
              </template>
            </Card>
          </div>
        </div>
      </template>
    </Card>

    <!-- Dynamically Ordered Report Sections -->
    <TransitionGroup name="report-section" tag="div" class="grid grid-cols-1 gap-4 sm:gap-5 min-w-0">
      <div
        v-for="(sectionId, index) in orderedSections"
        :key="sectionId"
        :id="`report-section-${sectionId}`"
        class="min-w-0 transition-all duration-200"
      >
        <!-- SECTION 1: Executive Spending & Savings KPI Summary -->
        <Card
          v-if="sectionId === 'summary_kpis'"
          class="min-w-0"
          :class="sectionBorderClass(sectionId)"
        >
          <template #content>
            <div class="space-y-4 min-w-0">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
                    <BarChart3 :size="18" />
                  </div>
                  <div class="min-w-0">
                    <h2 class="text-base font-bold text-text m-0">
                      {{ t("reports.summaryMetrics") }} · {{ activePeriodLabel }}
                    </h2>
                    <p class="text-xs text-muted m-0">
                      {{ t("reports.daysWindow", { count: periodSummary.daysCount }) }} · {{ rows.length }} {{ t("reports.transactions") }}
                    </p>
                  </div>
                </div>
                <Tag
                  v-if="annotationFor(sectionId)?.badge"
                  :value="annotationFor(sectionId)?.badge"
                  :severity="tagSeverity(annotationFor(sectionId)?.highlight)"
                />
                <Tag
                  v-else-if="aiPlan && useAiOrder && index === 0"
                  :value="t('reports.topPriority')"
                  severity="info"
                />
              </div>

              <Message
                v-if="annotationFor(sectionId)"
                :severity="messageSeverity(annotationFor(sectionId)!.highlight)"
                :closable="false"
              >
                <div class="flex items-start gap-2.5 text-xs">
                  <Sparkles :size="15" class="shrink-0 mt-0.5" />
                  <span>{{ annotationFor(sectionId)!.message }}</span>
                </div>
              </Message>

              <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                <Card class="highlighted col-span-2 lg:col-span-1">
                  <template #subtitle>{{ t("reports.totalSpent") }}</template>
                  <template #content>
                    <div class="grid gap-1">
                      <strong class="text-2xl sm:text-3xl font-bold font-heading tabular-nums">
                        {{ store.displayMoney(periodSummary.totalSpent) }}
                      </strong>
                      <small class="text-xs opacity-85 tabular-nums">
                        {{ rows.length }} {{ t("reports.transactions") }}
                        <template v-if="periodSummary.spentDeltaPercent !== null">
                          · {{ periodSummary.spentDeltaPercent > 0 ? "+" : "" }}{{ periodSummary.spentDeltaPercent }}% {{ t("reports.vsPrevious") }}
                        </template>
                      </small>
                    </div>
                  </template>
                </Card>

                <Card class="card-inner">
                  <template #subtitle>{{ t("reports.savedInPeriod") }}</template>
                  <template #content>
                    <div class="grid gap-1">
                      <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-accent">
                        {{ store.displayMoney(periodSummary.recordedSavings) }}
                      </strong>
                      <small class="text-xs text-muted tabular-nums">
                        {{ t("reports.depositsInPeriod", { count: periodSummary.savingsCount }) }}
                        <template v-if="periodSummary.savingsDeltaPercent !== null">
                          · {{ periodSummary.savingsDeltaPercent > 0 ? "+" : "" }}{{ periodSummary.savingsDeltaPercent }}%
                        </template>
                      </small>
                    </div>
                  </template>
                </Card>

                <Card class="card-inner">
                  <template #subtitle>{{ t("reports.netPeriodPosition") }}</template>
                  <template #content>
                    <div class="grid gap-1">
                      <strong
                        class="text-xl sm:text-2xl font-bold font-heading tabular-nums"
                        :class="netDisplayValue >= 0 ? 'text-accent' : 'text-[var(--danger-colour)]'"
                      >
                        {{ netDisplayValue >= 0 ? "+" : "-" }}{{ store.displayMoney(Math.abs(netDisplayValue)) }}
                      </strong>
                      <small class="text-xs text-muted tabular-nums">
                        <template v-if="periodSummary.savingsRatePercent !== null">
                          {{ t("reports.savingsRate", { percent: periodSummary.savingsRatePercent }) }}
                        </template>
                        <template v-else>
                          {{ t("reports.dailyAvg", { amount: store.displayMoney(periodSummary.dailyAverageSpend) }) }}
                        </template>
                      </small>
                    </div>
                  </template>
                </Card>

                <Card class="card-inner">
                  <template #subtitle>{{ t("reports.largestTransaction") }}</template>
                  <template #content>
                    <div class="grid gap-1">
                      <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums">
                        {{ store.displayMoney(largest?.amount ?? 0) }}
                      </strong>
                      <small class="text-xs text-muted break-words">
                        {{ largest ? `${largest.merchant} · ${t("reports.avgShort")} ${store.displayMoney(average)}` : "-" }}
                      </small>
                    </div>
                  </template>
                </Card>
              </div>
            </div>
          </template>
        </Card>

        <!-- SECTION 2: Spending vs Savings Comparison -->
        <Card
          v-else-if="sectionId === 'spending_vs_savings'"
          class="min-w-0"
          :class="sectionBorderClass(sectionId)"
        >
          <template #content>
            <div class="space-y-4 min-w-0">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="flex items-start gap-2.5 min-w-0">
                  <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
                    <PiggyBank :size="18" />
                  </div>
                  <div class="min-w-0">
                    <h2 class="text-base font-bold text-text m-0">{{ t("reports.spendingVsSavingsTitle") }}</h2>
                    <p class="text-xs text-muted m-0">{{ t("reports.spendingVsSavingsDesc") }}</p>
                  </div>
                </div>
                <Tag
                  v-if="annotationFor(sectionId)?.badge"
                  :value="annotationFor(sectionId)?.badge"
                  :severity="tagSeverity(annotationFor(sectionId)?.highlight)"
                />
              </div>

              <Message
                v-if="annotationFor(sectionId)"
                :severity="messageSeverity(annotationFor(sectionId)!.highlight)"
                :closable="false"
              >
                <div class="flex items-start gap-2.5 text-xs">
                  <Sparkles :size="15" class="shrink-0 mt-0.5" />
                  <span>{{ annotationFor(sectionId)!.message }}</span>
                </div>
              </Message>

              <SpendingVsSavingsChart
                :expenses="rows"
                :savings-records="periodSavingsRecords"
                :summary="periodSummary"
                :range-start="activeDateRange.start"
                :range-end="activeDateRange.end"
              />
            </div>
          </template>
        </Card>

        <!-- SECTION 3: Spending Trajectory & Cumulative Trend -->
        <Card
          v-else-if="sectionId === 'spend_trajectory'"
          class="min-w-0"
          :class="sectionBorderClass(sectionId)"
        >
          <template #content>
            <div class="space-y-4 min-w-0">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="flex items-start gap-2.5 min-w-0">
                  <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
                    <LineChart :size="18" />
                  </div>
                  <div class="min-w-0">
                    <h2 class="text-base font-bold text-text m-0">{{ t("reports.spendTrajectoryTitle") }}</h2>
                    <p class="text-xs text-muted m-0">{{ t("reports.spendTrajectoryDesc") }}</p>
                  </div>
                </div>
                <Tag
                  v-if="annotationFor(sectionId)?.badge"
                  :value="annotationFor(sectionId)?.badge"
                  :severity="tagSeverity(annotationFor(sectionId)?.highlight)"
                />
              </div>

              <Message
                v-if="annotationFor(sectionId)"
                :severity="messageSeverity(annotationFor(sectionId)!.highlight)"
                :closable="false"
              >
                <div class="flex items-start gap-2.5 text-xs">
                  <Sparkles :size="15" class="shrink-0 mt-0.5" />
                  <span>{{ annotationFor(sectionId)!.message }}</span>
                </div>
              </Message>

              <SpendTrajectoryChart
                :expenses="rows"
                :savings-records="periodSavingsRecords"
                :range-start="activeDateRange.start"
                :range-end="activeDateRange.end"
              />
            </div>
          </template>
        </Card>

        <!-- SECTION 4: Category Breakdown Donut -->
        <Card
          v-else-if="sectionId === 'category_breakdown'"
          class="min-w-0"
          :class="sectionBorderClass(sectionId)"
        >
          <template #content>
            <div class="space-y-4 min-w-0">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="flex items-start gap-2.5 min-w-0">
                  <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
                    <PieChart :size="18" />
                  </div>
                  <div class="min-w-0">
                    <h2 class="text-base font-bold text-text m-0">{{ t("reports.categoryBreakdownTitle") }}</h2>
                    <p class="text-xs text-muted m-0">{{ t("reports.categoryBreakdownDesc") }}</p>
                  </div>
                </div>
                <Tag
                  v-if="annotationFor(sectionId)?.badge"
                  :value="annotationFor(sectionId)?.badge"
                  :severity="tagSeverity(annotationFor(sectionId)?.highlight)"
                />
              </div>

              <Message
                v-if="annotationFor(sectionId)"
                :severity="messageSeverity(annotationFor(sectionId)!.highlight)"
                :closable="false"
              >
                <div class="flex items-start gap-2.5 text-xs">
                  <Sparkles :size="15" class="shrink-0 mt-0.5" />
                  <span>{{ annotationFor(sectionId)!.message }}</span>
                </div>
              </Message>

              <CategoryDonutChart :expenses="rows" :currency="store.currency" />
            </div>
          </template>
        </Card>

        <!-- SECTION 5: Budget Variance -->
        <Card
          v-else-if="sectionId === 'budget_variance'"
          class="min-w-0"
          :class="sectionBorderClass(sectionId)"
        >
          <template #content>
            <div class="space-y-4 min-w-0">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="flex items-start gap-2.5 min-w-0">
                  <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
                    <Layers :size="18" />
                  </div>
                  <div class="min-w-0">
                    <h2 class="text-base font-bold text-text m-0">{{ t("reports.budgetVarianceTitle") }}</h2>
                    <p class="text-xs text-muted m-0">{{ t("reports.budgetVarianceDesc") }}</p>
                  </div>
                </div>
                <Tag
                  v-if="annotationFor(sectionId)?.badge"
                  :value="annotationFor(sectionId)?.badge"
                  :severity="tagSeverity(annotationFor(sectionId)?.highlight)"
                />
              </div>

              <Message
                v-if="annotationFor(sectionId)"
                :severity="messageSeverity(annotationFor(sectionId)!.highlight)"
                :closable="false"
              >
                <div class="flex items-start gap-2.5 text-xs">
                  <Sparkles :size="15" class="shrink-0 mt-0.5" />
                  <span>{{ annotationFor(sectionId)!.message }}</span>
                </div>
              </Message>

              <BudgetVarianceChart
                :expenses="rows"
                :multiplier="budgetMultiplier"
                :period-title="mode"
              />
            </div>
          </template>
        </Card>

        <!-- SECTION 6: Dual Account Cashflow -->
        <Card
          v-else-if="sectionId === 'account_cashflow'"
          class="min-w-0"
          :class="sectionBorderClass(sectionId)"
        >
          <template #content>
            <div class="space-y-4 min-w-0">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="flex items-start gap-2.5 min-w-0">
                  <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
                    <ArrowRightLeft :size="18" />
                  </div>
                  <div class="min-w-0">
                    <h2 class="text-base font-bold text-text m-0">{{ t("reports.cashflowTitle") }}</h2>
                    <p class="text-xs text-muted m-0">{{ t("reports.cashflowDesc") }}</p>
                  </div>
                </div>
                <Tag
                  v-if="annotationFor(sectionId)?.badge"
                  :value="annotationFor(sectionId)?.badge"
                  :severity="tagSeverity(annotationFor(sectionId)?.highlight)"
                />
              </div>

              <Message
                v-if="annotationFor(sectionId)"
                :severity="messageSeverity(annotationFor(sectionId)!.highlight)"
                :closable="false"
              >
                <div class="flex items-start gap-2.5 text-xs">
                  <Sparkles :size="15" class="shrink-0 mt-0.5" />
                  <span>{{ annotationFor(sectionId)!.message }}</span>
                </div>
              </Message>

              <AccountCashflowChart
                :expenses="rows"
                :savings-records="periodSavingsRecords"
              />
            </div>
          </template>
        </Card>

        <!-- SECTION 7: Initial Global Capital Baseline Hub -->
        <Card
          v-else-if="sectionId === 'initial_capital'"
          class="min-w-0"
          :class="sectionBorderClass(sectionId)"
        >
          <template #content>
            <div class="grid gap-4 min-w-0">
              <div class="flex flex-wrap items-start justify-between gap-2.5 min-w-0">
                <div class="flex items-start gap-2.5 min-w-0">
                  <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
                    <Wallet :size="18" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <h2 class="text-base sm:text-lg font-bold text-text m-0 leading-snug">
                      {{ t("reports.initialCapitalHub") }}
                    </h2>
                    <p class="text-xs text-muted m-0">
                      {{ t("reports.startingMoney", { amount: store.displayMoney(initialGlobalNZD) }) }}
                      <template v-if="initialGlobalUSD">
                        (${{ (initialGlobalUSD / 100).toFixed(2) }} USD)
                      </template>
                    </p>
                  </div>
                </div>
                <Tag
                  v-if="annotationFor(sectionId)?.badge"
                  :value="annotationFor(sectionId)?.badge"
                  :severity="tagSeverity(annotationFor(sectionId)?.highlight)"
                />
              </div>

              <Message
                v-if="annotationFor(sectionId)"
                :severity="messageSeverity(annotationFor(sectionId)!.highlight)"
                :closable="false"
              >
                <div class="flex items-start gap-2.5 text-xs">
                  <Sparkles :size="15" class="shrink-0 mt-0.5" />
                  <span>{{ annotationFor(sectionId)!.message }}</span>
                </div>
              </Message>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Card
                  class="card-inner"
                  :class="
                    periodBaselineComparison.isOverInitial
                      ? 'card-danger text-[var(--danger-colour)]'
                      : 'card-success text-[var(--success-colour)]'
                  "
                >
                  <template #content>
                    <div class="grid gap-2">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="text-xs font-medium">{{ t("reports.selectedVsInitial") }}</span>
                        <Tag
                          :value="t('reports.percentOfStarting', { percent: Math.round(periodBaselineComparison.spentPercent) })"
                          :severity="periodBaselineComparison.isOverInitial ? 'danger' : 'success'"
                          class="shrink-0 whitespace-nowrap"
                        />
                      </div>
                      <div class="grid gap-1">
                        <strong class="text-xl font-extrabold font-heading tabular-nums">
                          {{ t("reports.spent", { amount: store.displayMoney(sum) }) }}
                        </strong>
                        <p class="text-xs m-0">
                          <template v-if="!periodBaselineComparison.isOverInitial">
                            {{ t("reports.spentLessThanStarting", { remaining: store.displayMoney(periodBaselineComparison.remaining) }) }}
                          </template>
                          <template v-else>
                            {{ t("reports.exceededStarting", { difference: store.displayMoney(periodBaselineComparison.difference) }) }}
                          </template>
                        </p>
                      </div>
                    </div>
                  </template>
                </Card>

                <Card
                  class="card-inner"
                  :class="
                    allTimeBaselineComparison.isOverInitial
                      ? 'card-danger text-[var(--danger-colour)]'
                      : 'card-success text-[var(--success-colour)]'
                  "
                >
                  <template #content>
                    <div class="grid gap-2">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="text-xs font-medium">{{ t("reports.allTimeVsInitial") }}</span>
                        <Tag
                          :value="`${Math.round(allTimeBaselineComparison.spentPercent)}% all-time`"
                          :severity="allTimeBaselineComparison.isOverInitial ? 'danger' : 'success'"
                          class="shrink-0 whitespace-nowrap"
                        />
                      </div>
                      <div class="grid gap-1">
                        <strong class="text-xl font-extrabold font-heading tabular-nums">
                          {{ t("reports.spent", { amount: store.displayMoney(store.allTimeTotal) }) }}
                        </strong>
                        <p class="text-xs m-0">
                          <template v-if="!allTimeBaselineComparison.isOverInitial">
                            {{ t("reports.preservedCapital", { amount: store.displayMoney(allTimeBaselineComparison.remaining) }) }}
                          </template>
                          <template v-else>
                            {{ t("reports.capitalDepleted", { amount: store.displayMoney(allTimeBaselineComparison.difference) }) }}
                          </template>
                        </p>
                      </div>
                    </div>
                  </template>
                </Card>
              </div>
            </div>
          </template>
        </Card>
      </div>
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
/**
 * Reports & Analytics view (`/reports`): renders `BusinessReportsView.vue` in Business mode,
 * or the Personal analytics studio with timeframe pickers, AI-reordered sections, charts, and CSV export.
 *
 * Connected to:
 * - Reads expenses, savings credits, limits, and accounts from `src/stores/expenses.ts`.
 * - Runs AI layout/alert analysis via `analyzeReportWithAi` (`src/lib/ai-reports.ts`).
 * - Uses finance helpers (`src/lib/finance.ts`) and renders chart components under `src/components/reports/`.
 */
import BusinessReportsView from "@/components/business/BusinessReportsView.vue";
import { computed, ref, shallowRef } from "vue";
import { RouterLink } from "vue-router";
import {
  Download,
  Calendar,
  Wallet,
  PieChart,
  LineChart,
  Layers,
  ArrowRightLeft,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Info,
  PiggyBank,
  BarChart3,
  ArrowUpDown,
  ArrowDownRight,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-vue-next";
import Button from "primevue/button";
import Card from "primevue/card";
import DatePicker from "primevue/datepicker";
import Message from "primevue/message";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import { useExpenses, friendlyError } from "@/stores/expenses";
import {
  total,
  csv,
  downloadFile,
  compareSpendWithInitial,
  parseIsoDate,
  formatIsoDate,
  today,
  previousMonth,
  nextMonth,
  getMonthRange,
  getYearRange,
  getPreviousPeriodRange,
  filterByDateRange,
  calculatePeriodSavingsSummary,
  categoryTotals,
  shiftDateByDays,
} from "@/lib/finance";
import {
  analyzeReportWithAi,
  DEFAULT_REPORT_SECTION_ORDER,
  type AiAlertSeverity,
  type AiReportLayoutPlan,
  type AiSectionAnnotation,
  type ReportDigestForAi,
  type ReportSectionId,
} from "@/lib/ai-reports";
import { getActiveProviderDisplay } from "@/lib/ai-provider";
import { t } from "@/lib/i18n";
import AiProviderIcon from "@/components/icons/AiProviderIcon.vue";
import CategoryDonutChart from "@/components/reports/CategoryDonutChart.vue";
import SpendTrajectoryChart from "@/components/reports/SpendTrajectoryChart.vue";
import BudgetVarianceChart from "@/components/reports/BudgetVarianceChart.vue";
import AccountCashflowChart from "@/components/reports/AccountCashflowChart.vue";
import SpendingVsSavingsChart from "@/components/reports/SpendingVsSavingsChart.vue";

// --- Report Period & Date Pickers ---
const store = useExpenses();
const providerInfo = ref(getActiveProviderDisplay());

const mode = shallowRef<"week" | "month" | "year" | "all" | "custom">("month");
const reportPeriodOptions = computed(() =>
  (["week", "month", "year", "all", "custom"] as const).map((period) => ({
    value: period,
    label: t(`reports.periods.${period}`),
  })),
);
const from = shallowRef(`${store.month}-01`);
const to = shallowRef(today());

const selectedWeekDate = computed<Date | null>({
  get() {
    return parseIsoDate(store.weekDate);
  },
  set(val: Date | null) {
    const formatted = formatIsoDate(val);
    if (formatted) {
      store.weekDate = formatted;
    }
  },
});

const selectedReportMonth = computed<Date | null>({
  get() {
    const [year, monthNum] = store.month.split("-").map(Number);
    if (!year || !monthNum) return null;
    return new Date(year, monthNum - 1, 1);
  },
  set(val: Date | null) {
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
      store.month = `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, "0")}`;
    }
  },
});

const selectedFromDate = computed<Date | null>({
  get() {
    return parseIsoDate(from.value);
  },
  set(val: Date | null) {
    const formatted = formatIsoDate(val);
    if (formatted) {
      from.value = formatted;
      if (to.value && formatted > to.value) {
        to.value = formatted;
      }
    }
  },
});

const selectedToDate = computed<Date | null>({
  get() {
    return parseIsoDate(to.value);
  },
  set(val: Date | null) {
    const formatted = formatIsoDate(val);
    if (formatted) {
      to.value = formatted;
    }
  },
});

function stepMonth(delta: number) {
  store.month = delta < 0 ? previousMonth(store.month) : nextMonth(store.month);
}

function setCurrentMonth() {
  store.month = today().slice(0, 7);
}

function setPreviousMonth() {
  store.month = previousMonth(today().slice(0, 7));
}

const customPresets = computed(() => [
  { id: "last30" as const, label: t("reports.presetLast30") },
  { id: "last90" as const, label: t("reports.presetLast90") },
  { id: "ytd" as const, label: t("reports.presetYtd") },
]);

function applyCustomPreset(preset: "last30" | "last90" | "ytd") {
  const end = today();
  to.value = end;
  if (preset === "last30") {
    from.value = shiftDateByDays(end, -29);
  } else if (preset === "last90") {
    from.value = shiftDateByDays(end, -89);
  } else {
    from.value = `${end.slice(0, 4)}-01-01`;
  }
}

// --- Date Range & Period Summary Metrics ---
const activeDateRange = computed<{ start?: string; end?: string }>(() => {
  if (mode.value === "week") {
    return { start: store.weekStart, end: store.weekEnd };
  }
  if (mode.value === "month") {
    return getMonthRange(store.month);
  }
  if (mode.value === "year") {
    return getYearRange(store.month.slice(0, 4));
  }
  if (mode.value === "custom") {
    const start = from.value <= to.value ? from.value : to.value;
    const end = from.value <= to.value ? to.value : from.value;
    return { start, end };
  }
  return {};
});

const previousRange = computed<{ start?: string; end?: string }>(() => {
  const { start, end } = activeDateRange.value;
  if (mode.value === "all" || !start || !end) return {};
  return getPreviousPeriodRange(mode.value, start, end);
});

const rows = computed(() =>
  filterByDateRange(
    store.currencyExpenses,
    activeDateRange.value.start,
    activeDateRange.value.end,
  ),
);

const periodSavingsRecords = computed(() =>
  filterByDateRange(
    store.reportCredits,
    activeDateRange.value.start,
    activeDateRange.value.end,
  ),
);

const previousExpenses = computed(() =>
  previousRange.value.start && previousRange.value.end
    ? filterByDateRange(
        store.currencyExpenses,
        previousRange.value.start,
        previousRange.value.end,
      )
    : [],
);

const previousSavingsRecords = computed(() =>
  previousRange.value.start && previousRange.value.end
    ? filterByDateRange(
        store.reportCredits,
        previousRange.value.start,
        previousRange.value.end,
      )
    : [],
);

const periodSummary = computed(() =>
  calculatePeriodSavingsSummary({
    expenses: rows.value,
    savingsRecords: periodSavingsRecords.value,
    start: activeDateRange.value.start,
    end: activeDateRange.value.end,
    weeklySalaryNZD: store.salary.weeklyAverageNZD,
    previousExpenses: previousExpenses.value,
    previousSavingsRecords: previousSavingsRecords.value,
  }),
);

const netDisplayValue = computed(() => {
  if (periodSummary.value.recordedSavings > 0 || periodSummary.value.estimatedIncome <= 0) {
    return periodSummary.value.netCashflow;
  }
  return periodSummary.value.estimatedSurplus;
});

const sum = computed(() => total(rows.value));
const average = computed(() =>
  rows.value.length ? Math.round(sum.value / rows.value.length) : 0,
);
const largest = computed(
  () => [...rows.value].sort((a, b) => b.amount - a.amount)[0],
);

const initialGlobalNZD = computed(() => store.initialGlobalNZD);
const initialGlobalUSD = computed(() => store.initialGlobalUSD);

const periodBaselineComparison = computed(() =>
  compareSpendWithInitial(sum.value, initialGlobalNZD.value),
);

const allTimeBaselineComparison = computed(() =>
  compareSpendWithInitial(store.allTimeTotal, initialGlobalNZD.value),
);

const budgetMultiplier = computed(() => {
  if (mode.value === "week") return 1;
  if (mode.value === "month") return 4.33;
  if (mode.value === "year") return 52;
  if (mode.value === "custom") {
    return Math.max(1 / 7, periodSummary.value.daysCount / 7);
  }
  return Math.max(1, periodSummary.value.daysCount / 7);
});

const activePeriodLabel = computed(() => {
  if (mode.value === "week") {
    return `${store.weekStart} – ${store.weekEnd}`;
  }
  if (mode.value === "month") {
    const [y, m] = store.month.split("-").map(Number);
    if (y && m) {
      return new Date(y, m - 1, 1).toLocaleDateString("en", {
        month: "long",
        year: "numeric",
      });
    }
    return store.month;
  }
  if (mode.value === "year") {
    return store.month.slice(0, 4);
  }
  if (mode.value === "custom") {
    return `${activeDateRange.value.start ?? from.value} → ${activeDateRange.value.end ?? to.value}`;
  }
  return t("reports.periods.all");
});

const currentPeriodKey = computed(
  () =>
    `${mode.value}:${activeDateRange.value.start ?? "all"}:${activeDateRange.value.end ?? "all"}:${rows.value.length}:${periodSavingsRecords.value.length}`,
);

// --- AI Money Advisor Dynamic Section Ordering ---
const availableSections = computed<ReportSectionId[]>(() =>
  DEFAULT_REPORT_SECTION_ORDER.filter((id) => {
    if (id === "budget_variance") return store.categoryLimits.length > 0;
    if (id === "initial_capital") return initialGlobalNZD.value > 0;
    return true;
  }),
);

const aiPlan = ref<AiReportLayoutPlan | null>(null);
const aiPlanKey = shallowRef("");
const aiAnalyzing = shallowRef(false);
const aiError = shallowRef("");
const useAiOrder = shallowRef(true);

const orderedSections = computed<ReportSectionId[]>(() => {
  if (!aiPlan.value || !useAiOrder.value) {
    return availableSections.value;
  }
  const availableSet = new Set(availableSections.value);
  const fromAi = aiPlan.value.sectionOrder.filter((id) => availableSet.has(id));
  const missing = availableSections.value.filter((id) => !fromAi.includes(id));
  return [...fromAi, ...missing];
});

function annotationFor(sectionId: ReportSectionId): AiSectionAnnotation | null {
  if (!aiPlan.value) return null;
  return aiPlan.value.sectionAnnotations[sectionId] ?? null;
}

function sectionBorderClass(sectionId: ReportSectionId): string {
  const ann = annotationFor(sectionId);
  if (!ann || ann.highlight === "none") return "";
  if (ann.highlight === "danger") return "border-[var(--danger-border)]!";
  if (ann.highlight === "warn") return "border-[var(--warning-border)]!";
  if (ann.highlight === "success") return "border-[var(--success-border)]!";
  return "border-[var(--info-border)]!";
}

function statusCardClass(status: AiReportLayoutPlan["overallStatus"]): string {
  if (status === "critical") {
    return "card-danger";
  }
  if (status === "caution") {
    return "card-warning";
  }
  return "card-success";
}

function alertCardClass(severity: AiAlertSeverity | "none"): string {
  switch (severity) {
    case "danger":
      return "card-danger text-[var(--danger-colour)]";
    case "warn":
      return "card-warning text-[var(--warning-colour)]";
    case "success":
      return "card-success text-[var(--success-colour)]";
    case "info":
      return "border-[var(--info-border)]! bg-[var(--info-bg)]! text-[var(--info-colour)]";
    default:
      return "text-text";
  }
}

function messageSeverity(
  severity: AiAlertSeverity | "none",
): "error" | "warn" | "success" | "info" | "secondary" {
  switch (severity) {
    case "danger":
      return "error";
    case "warn":
      return "warn";
    case "success":
      return "success";
    case "info":
      return "info";
    default:
      return "secondary";
  }
}

function tagSeverity(
  severity?: AiAlertSeverity | "none",
): "danger" | "warn" | "success" | "info" | "secondary" {
  switch (severity) {
    case "danger":
      return "danger";
    case "warn":
      return "warn";
    case "success":
      return "success";
    case "info":
      return "info";
    default:
      return "secondary";
  }
}

function scrollToSection(sectionId: ReportSectionId) {
  if (typeof document === "undefined") return;
  const target = document.getElementById(`report-section-${sectionId}`);
  target?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// --- AI Digest Builder & Analysis ---
function buildReportDigest(): ReportDigestForAi {
  const catRows = categoryTotals(rows.value, store.allCategories);
  const mult = budgetMultiplier.value;
  const budgetOverruns = store.categoryLimits
    .map((lim) => {
      const limitCents = Math.round(lim.amount * mult);
      const spentCents = total(
        rows.value.filter(
          (e) => e.category.toLowerCase() === lim.category.toLowerCase(),
        ),
      );
      return {
        category: lim.category,
        spentNZD: Math.round(spentCents / 100),
        limitNZD: Math.round(limitCents / 100),
        overByNZD: Math.round((spentCents - limitCents) / 100),
      };
    })
    .filter((item) => item.overByNZD > 0);

  return {
    periodMode: mode.value,
    periodLabel: activePeriodLabel.value,
    daysCount: periodSummary.value.daysCount,
    transactionCount: rows.value.length,
    totalSpentNZD: Math.round(periodSummary.value.totalSpent / 100),
    dailyAverageSpendNZD: Math.round(periodSummary.value.dailyAverageSpend / 100),
    recordedSavingsNZD: Math.round(periodSummary.value.recordedSavings / 100),
    savingsDepositsCount: periodSummary.value.savingsCount,
    netCashflowNZD: Math.round(periodSummary.value.netCashflow / 100),
    estimatedIncomeNZD: Math.round(periodSummary.value.estimatedIncome / 100),
    savingsRatePercent: periodSummary.value.savingsRatePercent,
    spentDeltaPercentVsPrevious: periodSummary.value.spentDeltaPercent,
    savingsDeltaPercentVsPrevious: periodSummary.value.savingsDeltaPercent,
    topCategories: catRows.slice(0, 6).map((c) => ({
      category: c.category,
      amountNZD: Math.round(c.amount / 100),
      percent: Math.round(c.percent),
    })),
    budgetOverruns,
    largestTransaction: largest.value
      ? {
          merchant: largest.value.merchant,
          amountNZD: Math.round(largest.value.amount / 100),
          category: largest.value.category,
          date: largest.value.date,
        }
      : null,
    globalSpentNZD: Math.round(periodSummary.value.globalSpent / 100),
    nzSpentNZD: Math.round(periodSummary.value.nzSpent / 100),
    initialCapitalNZD: Math.round(initialGlobalNZD.value / 100),
  };
}

async function runAiReportAnalysis() {
  providerInfo.value = getActiveProviderDisplay();
  aiAnalyzing.value = true;
  aiError.value = "";
  try {
    const digest = buildReportDigest();
    aiPlan.value = await analyzeReportWithAi(digest, availableSections.value);
    aiPlanKey.value = currentPeriodKey.value;
    useAiOrder.value = true;
  } catch (err) {
    aiError.value = friendlyError(err);
  } finally {
    aiAnalyzing.value = false;
  }
}

// --- CSV Export ---
function resolveExportFilename(): string {
  if (mode.value === "week") {
    return `report-week-${store.weekStart}.csv`;
  }
  if (mode.value === "year") {
    return `report-year-${store.month.slice(0, 4)}.csv`;
  }
  if (mode.value === "all") {
    return "report-all-time.csv";
  }
  if (mode.value === "custom") {
    return `report-${from.value}-to-${to.value}.csv`;
  }
  return `report-month-${store.month}.csv`;
}

function exportCsv() {
  downloadFile(resolveExportFilename(), csv(rows.value), "text/csv;charset=utf-8");
}
</script>
