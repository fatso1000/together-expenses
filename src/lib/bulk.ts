import { categories, type Currency, type ExpenseDraft } from "@/lib/types";
import { parseMoney, today } from "@/lib/finance";
import { validDate } from "@/lib/purchases";

/**
 * Parses pipe- or tab-delimited expense rows into validated `ExpenseDraft` records.
 * Pass `allowedCategories` (e.g. `store.allCategories` from `BulkEntry.vue`) so
 * Business Mode and custom categories are accepted alongside Personal defaults.
 *
 * Connected to:
 * - Called by `src/components/BulkEntry.vue` and persisted via `src/stores/expenses.ts`.
 * - Validates amounts with `parseMoney`/`today` (`src/lib/finance.ts`) and dates with `validDate` (`src/lib/purchases.ts`).
 */
export function parseBulk(
  text: string,
  currency: Currency,
  allowedCategories: readonly string[] = categories,
): ExpenseDraft[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length || lines.length > 200)
    throw new Error("Paste between 1 and 200 rows.");
  return lines.map((line, index) => {
    const parts = line.split(/\t|\|/).map((part) => part.trim());
    const [date, merchant, amount, rawCategory] = parts;
    const category = rawCategory || "Other";
    if (
      parts.length < 3 ||
      parts.length > 4 ||
      !validDate(date) ||
      date > today() ||
      !merchant ||
      merchant.length > 100
    ) {
      throw new Error(
        `Row ${index + 1}: use date | shop | amount | category. Dates use YYYY-MM-DD and cannot be in the future.`,
      );
    }
    const matched = allowedCategories.find(
      (value) => value.toLowerCase() === category.toLowerCase(),
    );
    if (!matched)
      throw new Error(`Row ${index + 1}: choose a listed category.`);
    try {
      return {
        date,
        merchant,
        amount: parseMoney(amount),
        category: matched,
        currency,
        note: "",
      };
    } catch {
      throw new Error(
        `Row ${index + 1}: enter a positive amount with up to two decimal places.`,
      );
    }
  });
}
