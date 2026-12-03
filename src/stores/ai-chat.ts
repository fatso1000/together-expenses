/**
 * Local AI financial advisor chat store: manages message history, token budget mode,
 * spending-scope guardrails, and mode-aware prompt context for Personal & Business queries.
 *
 * Persistence: `localStorage` only (`expenses-ai-chat-history` capped at 20 messages,
 * `expenses-ai-chat-mode`); never synced to Firestore.
 * Connected to: `AiSpendingChat.vue`, `src/stores/expenses.ts`, `src/lib/spending-knowledge.ts`, and `src/lib/ai-chat.ts`.
 */
import { defineStore } from "pinia";
import { ref, shallowRef, watch } from "vue";
import { useExpenses } from "@/stores/expenses";
import { useAuth } from "@/stores/auth";
import { useWorkspace } from "@/stores/workspace";
import {
  type AiChatBudgetMode,
  type AiChatStructuredOutput,
  type ChatHistoryEntry,
  queryLocalFinancialChat,
  createGenericOutOfScopeResponse,
} from "@/lib/ai-chat";
import {
  isSpendingRelatedQuery,
  indexRegularPurchases,
  findRelevantPurchases,
  buildCompactFinancialSummary,
  formatKnowledgeForPrompt,
  formatBusinessKnowledgeForPrompt,
} from "@/lib/spending-knowledge";
import { categoryTotals, today } from "@/lib/finance";

export interface StoredChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  structured?: AiChatStructuredOutput;
  mode?: AiChatBudgetMode;
}

const STORAGE_CHAT_KEY = "expenses-ai-chat-history";
const STORAGE_MODE_KEY = "expenses-ai-chat-mode";

export const useAiChat = defineStore("ai-chat", () => {
  const expensesStore = useExpenses();
  const auth = useAuth();
  const workspace = useWorkspace();

  // Scope persisted chat history per Cloud Workspace so Store A / User A transcripts
  // never appear when switching stores or signing into a different account.
  function chatStorageKey(): string {
    const wsId = workspace.activeWorkspace?.id;
    return auth.isAuthenticated && wsId
      ? `${STORAGE_CHAT_KEY}:${wsId}`
      : STORAGE_CHAT_KEY;
  }

  // --- Persistence & Initial Hydration (localStorage) ---
  const savedMode =
    typeof localStorage !== "undefined"
      ? localStorage.getItem(STORAGE_MODE_KEY)
      : "medium";

  const validModes: AiChatBudgetMode[] = ["low", "medium", "high"];
  const initialMode: AiChatBudgetMode =
    savedMode && validModes.includes(savedMode as AiChatBudgetMode)
      ? (savedMode as AiChatBudgetMode)
      : "medium";
  const budgetMode = ref<AiChatBudgetMode>(initialMode);

  const messages = ref<StoredChatMessage[]>([]);
  const loading = shallowRef(false);
  const error = shallowRef("");
  let activeRequestSeq = 0;
  let activeAbortController: AbortController | null = null;

  function loadHistoryForCurrentScope(): void {
    messages.value = [];
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(chatStorageKey());
        if (raw) {
          const parsed = JSON.parse(raw);
          messages.value = Array.isArray(parsed) ? parsed : [];
        }
      }
    } catch {
      // Fall back to empty history if localStorage is corrupted or unavailable
    }
  }

  loadHistoryForCurrentScope();

  function persist(): void {
    try {
      if (typeof localStorage !== "undefined") {
        // Keep only recent 20 messages to control storage usage
        const recentMessages = messages.value.slice(-20);
        localStorage.setItem(chatStorageKey(), JSON.stringify(recentMessages));
        localStorage.setItem(STORAGE_MODE_KEY, budgetMode.value);
      }
    } catch {
      // Gracefully handle storage quota or access issues
    }
  }

  function cancelInFlightRequest(): void {
    activeRequestSeq += 1;
    activeAbortController?.abort();
    activeAbortController = null;
    loading.value = false;
  }

  watch(
    () => [auth.isAuthenticated, auth.user.uid, workspace.activeWorkspace?.id ?? null] as const,
    () => {
      cancelInFlightRequest();
      error.value = "";
      loadHistoryForCurrentScope();
    },
  );

  // --- Actions & Prompt Context Assembly ---
  function setBudgetMode(mode: AiChatBudgetMode): void {
    budgetMode.value = mode;
    persist();
  }

  function clearMessages(): void {
    cancelInFlightRequest();
    messages.value = [];
    error.value = "";
    persist();
  }

  async function sendMessage(text: string): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed || loading.value) {
      return;
    }

    error.value = "";
    const userMessageId = crypto.randomUUID();
    messages.value.push({
      id: userMessageId,
      role: "user",
      text: trimmed,
      timestamp: Date.now(),
      mode: budgetMode.value,
    });
    persist();

    // Fast-path guardrail: reject non-spending questions immediately with zero token waste
    const scopeCheck = isSpendingRelatedQuery(trimmed);
    if (!scopeCheck.isAllowed) {
      const refusal = createGenericOutOfScopeResponse();
      messages.value.push({
        id: crypto.randomUUID(),
        role: "assistant",
        text: refusal.reply,
        timestamp: Date.now(),
        structured: refusal,
        mode: budgetMode.value,
      });
      persist();
      return;
    }

    const requestSeq = ++activeRequestSeq;
    const controller = new AbortController();
    activeAbortController = controller;
    loading.value = true;
    try {
      let formattedContext = "";

      if (expensesStore.isBusinessMode) {
        // Business Mode: pass real shop P&L, NZ GST, cash accounts, break-even, and low stock
        // instead of Personal weekly limits or $0 salary fields.
        const monthExpenseCategories = categoryTotals(
          expensesStore.monthExpenses,
          expensesStore.allCategories,
        );
        const pnl = expensesStore.monthBusinessPnL;
        formattedContext = formatBusinessKnowledgeForPrompt({
          shopName: expensesStore.profile.name || "NZ Business",
          monthLabel: expensesStore.month,
          todaySalesCents: expensesStore.todaySalesTotal,
          grossRevenueCents: pnl.grossRevenueCents,
          cogsCents: pnl.cogsCents,
          grossProfitCents: pnl.grossProfitCents,
          operatingExpensesCents: pnl.operatingExpensesCents,
          netProfitCents: pnl.netProfitCents,
          netGstPayableCents: pnl.netGstPayableCents,
          unpaidReceivablesCents: pnl.unpaidReceivablesCents,
          dailyRevenueTargetCents: expensesStore.dailyBreakEven.dailyRevenueTargetCents,
          totalCashCents: expensesStore.businessTotalCash,
          accountSummaries: expensesStore.businessAccountBalances.map((entry) => ({
            name: entry.account.name,
            balanceCents: entry.currentBalanceCents,
          })),
          topExpenseCategories: monthExpenseCategories.slice(0, 5).map((cat) => ({
            category: cat.category,
            amountCents: cat.amount,
          })),
          lowStockItems: expensesStore.lowStockProducts.map((product) => ({
            title: product.title,
            stockQuantity: product.stockQuantity ?? 0,
            reorderLevel: product.reorderLevel ?? 0,
          })),
        });
      } else {
        // Personal Mode: synthesize weekly pacing, salary, accounts, and frequent purchase prices.
        const regularIndex = indexRegularPurchases(expensesStore.expenses);
        const relevantItems = findRelevantPurchases(regularIndex, trimmed, 6);

        // Anchor both dates at local noon so DST shifts never skew remaining-day math.
        const now = new Date(`${today()}T12:00:00`).getTime();
        const end = new Date(`${expensesStore.weekEnd}T12:00:00`).getTime();
        const diffDays = Math.max(
          1,
          Math.min(7, Math.round((end - now) / (1000 * 60 * 60 * 24)) + 1),
        );

        const catTotals = categoryTotals(
          expensesStore.weekExpenses,
          expensesStore.allCategories,
        );

        const salaryWeeklyCents = expensesStore.salary?.weeklyAverageNZD ?? 0;
        const globalCapitalCents =
          expensesStore.globalBalance ?? expensesStore.accounts?.globalInitialNZD ?? 0;
        const nzSavingsCents =
          expensesStore.nzBalance ?? expensesStore.accounts?.nzInitialNZD ?? 0;

        const summary = buildCompactFinancialSummary({
          weekTotalCents: expensesStore.weekTotal,
          weeklyLimitCents: expensesStore.weeklyLimit,
          daysRemaining: diffDays,
          monthTotalCents: expensesStore.monthTotal,
          salaryWeeklyCents,
          frequentWeeklyCommitmentCents: expensesStore.frequentWeeklyCommitment,
          topCategories: catTotals.slice(0, 4).map((c) => ({
            category: c.category,
            amountCents: c.amount,
          })),
          globalCapitalCents,
          nzSavingsCents,
          globalInitialCents: expensesStore.accounts?.globalInitialNZD,
          nzInitialCents: expensesStore.accounts?.nzInitialNZD,
          globalSpentCents: expensesStore.balances?.globalSpent,
          nzSpentCents: expensesStore.balances?.nzSpent,
        });

        formattedContext = formatKnowledgeForPrompt(summary, relevantItems);
      }

      // Slice up to the 5 prior turns (`-6` to `-1`), excluding the user message just pushed above.
      const historyEntries: ChatHistoryEntry[] = messages.value
        .slice(-6, -1)
        .map((m) => ({
          role: m.role,
          content: m.text,
        }));

      const structured = await queryLocalFinancialChat({
        userMessage: trimmed,
        mode: budgetMode.value,
        financialContext: formattedContext,
        history: historyEntries,
        signal: controller.signal,
      });

      // Discard stale replies if the user cleared chat or switched workspaces mid-request.
      if (requestSeq !== activeRequestSeq) return;

      messages.value.push({
        id: crypto.randomUUID(),
        role: "assistant",
        text: structured.reply,
        timestamp: Date.now(),
        structured,
        mode: budgetMode.value,
      });
      persist();
    } catch (err) {
      if (requestSeq !== activeRequestSeq) return;
      error.value = err instanceof Error ? err.message : "Failed to query local LLM.";
    } finally {
      if (requestSeq === activeRequestSeq) {
        loading.value = false;
        activeAbortController = null;
      }
    }
  }

  return {
    messages,
    budgetMode,
    loading,
    error,
    setBudgetMode,
    clearMessages,
    sendMessage,
  };
});
