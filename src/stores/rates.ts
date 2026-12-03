/**
 * Live NZD -> USD exchange rate store with offline caching and concurrent-request deduplication.
 *
 * Persistence: `localStorage` only (`nzd-usd-rate`), used as an offline fallback.
 * Connected to:
 * - Consumed by `src/stores/expenses.ts` (USD display conversion & `migrateUSD()`) and `src/composables/useOnboardingSetup.ts`.
 * - Validates API dates with `validDate` (`src/lib/purchases.ts`) and fetches from Frankfurter FX (`api.frankfurter.dev`).
 */
import { defineStore } from "pinia";
import { shallowRef } from "vue";
import { validDate } from "@/lib/purchases";

export const useRates = defineStore("rates", () => {
  const rate = shallowRef<number | null>(null);
  const date = shallowRef("");
  const status = shallowRef("Loading exchange rate…");
  // Deduplicates concurrent `refresh()` calls triggered by startup, `online`, and `focus`.
  let pending: Promise<void> | null = null;

  // --- Cached Rate Hydration (localStorage) ---
  try {
    const saved =
      typeof localStorage !== "undefined"
        ? JSON.parse(localStorage.getItem("nzd-usd-rate") ?? "null")
        : null;
    if (
      saved &&
      Number.isFinite(saved.rate) &&
      saved.rate > 0 &&
      validDate(saved.date)
    ) {
      rate.value = saved.rate;
      date.value = saved.date;
    }
  } catch {
    /* A missing cache does not block NZD entry. */
  }

  // --- Network Refresh & Deduplication ---
  async function refresh() {
    if (pending) return pending;
    pending = (async () => {
      const controller = new AbortController();
      // Abort slow network calls after 12s so offline/flaky connections fall back cleanly.
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(
          "https://api.frankfurter.dev/v2/rate/NZD/USD",
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("Rate unavailable");
        const value = await response.json();
        if (
          !Number.isFinite(value.rate) ||
          value.rate <= 0 ||
          !validDate(value.date)
        ) {
          throw new Error("Invalid rate");
        }
        rate.value = value.rate;
        date.value = value.date;
        status.value = "Latest available";
        try {
          localStorage.setItem("nzd-usd-rate", JSON.stringify(value));
        } catch {
          /* Conversion still works without caching. */
        }
      } catch {
        status.value = rate.value
          ? "Cached rate · refresh unavailable"
          : "USD unavailable · retry when online";
      } finally {
        clearTimeout(timeout);
        pending = null;
      }
    })();
    return pending;
  }

  // --- Startup & Connectivity Listeners ---
  void refresh();
  if (typeof window !== "undefined") {
    window.addEventListener("online", () => void refresh());
    window.addEventListener("focus", () => void refresh());
  }

  return { rate, date, status, refresh };
});
