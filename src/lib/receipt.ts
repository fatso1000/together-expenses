/**
 * Heuristic parser for supermarket, fuel, and retail receipt OCR text.
 * Extracts merchant name, date, currency, final total, and itemized `PurchaseItem` rows.
 *
 * Connected to:
 * - Called by `src/lib/ocr.ts` (multi-layout scoring) and `src/components/ReceiptScanner.vue`.
 * - Uses `validDate`/`itemsTotal` from `src/lib/purchases.ts` and `normalizeUnit` from `src/lib/products.ts`.
 * - Covered by `tests/receipt-layouts.test.ts`.
 */
import type { PurchaseItem, Currency, Unit, Category } from "@/lib/types";
import { validDate, itemsTotal } from "@/lib/purchases";
import { normalizeUnit } from "@/lib/products";

export interface ReceiptSuggestion {
  merchant: string;
  date: string;
  currency?: Currency;
  category?: Category;
  amount: number | null;
  items: PurchaseItem[];
  text: string;
}

// Matches ISO calendar dates on receipts (e.g. "2026-11-30" or "2026/11/30").
const ISO_DATE_RE = /\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/;

// Matches NZ/AU numeric dates (e.g. "30/11/2026" or "30-11-26").
const NUMERIC_DATE_RE = /\b(\d{1,2})[/.\-](\d{1,2})[/.\-](20\d{2}|\d{2})\b/;

// Matches named-month dates (e.g. "30 Nov 2026" or "30 November 26").
const NAMED_DATE_RE =
  /\b(\d{1,2})\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*(20\d{2}|\d{2})\b/i;

// Joins OCR-split decimal prices such as "12 . 50" back into "12.50".
const OCR_SPLIT_DECIMAL_RE = /(\d)\s*\.\s*(\d{2})\b/g;

// Matches non-item administrative/payment/footer lines that should not become purchases.
const ADMINISTRATIVE_LINE_RE =
  /^(?:sub\s*total|total\s+gst|gst|tax|cash|change|eftpos|visa|mastercard|mcard|balance|savings|rounding|tender|payment|paid|auth|terminal|tran(?:saction)?\b|card|contactless|purchase\b|time\b|date\b|receipt|voucher\s+id|served|issued|accrued|store\b|tel\b|ph\b|www\.|thank|for more|call or text|kia kaha|item\s+qty|r[uv]rd)/i;

// Matches trailing line totals (with optional negative sign, currency prefix, or tax flag).
const LINE_END_PRICE_RE =
  /(-?\s*(?:NZ\$|NZD\s*|US\$|\$)?\s*[\d,]+\.\d{2})\s*[A-Z*]?$/i;

// Matches final receipt total labels like "Grand Total", "Total inc. GST", or "Amount Due".
const RECEIPT_TOTAL_LABEL_RE =
  /^(?:grand\s+total|total(?:\s+(?:in[gc]\.?\s*gst|due|amount|nzd|usd))?|amount\s+due|balance\s+due)$/i;

// Matches measured weight/volume continuation lines such as "1.250 kg @ $4.99/kg".
const MEASURED_CONTINUATION_RE =
  /^(\d+(?:\.\d{1,3})?)\s*(kg|ka|ky|g|ml|ltr|litres?|l|lb|oz)\s*[@©]\s*\$?([\d.]+)\s*\//i;

// Detects lines ending with a per-unit rate ("/kg", "/L") rather than the charged line price.
const PER_UNIT_RATE_SUFFIX_RE = /\/\s*(?:kg|g|l|ltr)\s*$/i;

// Matches multi-quantity continuation lines such as "3 x $2.50" or "2 @ $4.00".
const MULTI_QTY_CONTINUATION_RE =
  /^(\d+(?:\.\d{1,3})?)\s*[@©x×]?\s*\$?([\d,]+\.\d{2})/i;

// Matches negative discount/promo lines so they reduce the preceding item's price.
const DISCOUNT_LABEL_RE = /discount|voucher|saving|^pf[_\s]|^of\s|promo/i;

// Matches horizontal separator lines made of dashes, underscores, dots, or asterisks.
const DIVIDER_LINE_RE = /^(?:[-_* .]+)$/;

// Matches tabular receipt rows like "Coffee Beans 2 18.00" before the trailing line total.
const TABLE_ITEM_LINE_RE = /^(.*?)\s+(\d+(?:\.\d+)?)\s+\$?([\d,]+\.\d{2})$/;

// Matches quantity-prefixed item labels such as "2 x Oat Milk".
const QTY_PREFIX_LINE_RE = /^(\d+(?:\.\d{1,3})?)\s*[x×]\s+(.+)$/i;

// Extracts an embedded pack measurement (e.g. "500g", "2L") from an item title.
const INLINE_MEASURE_RE = /\b(\d+(?:\.\d{1,3})?)\s*(kg|g|ml|l|lb|oz|cm|m)\b/i;

function cents(value: string): number {
  return Math.round(Number(value.replace(/,/g, "")) * 100);
}

function receiptDate(text: string): string {
  for (const iso of text.matchAll(new RegExp(ISO_DATE_RE.source, "g"))) {
    const candidate = `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
    if (validDate(candidate)) return candidate;
  }
  for (const numeric of text.matchAll(new RegExp(NUMERIC_DATE_RE.source, "g"))) {
    const century = numeric[3].length === 2 ? "20" : "";
    const candidate = `${century}${numeric[3]}-${numeric[2].padStart(2, "0")}-${numeric[1].padStart(2, "0")}`;
    if (validDate(candidate)) return candidate;
  }
  const months = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ];
  for (const named of text.matchAll(new RegExp(NAMED_DATE_RE.source, "gi"))) {
    const month = months.indexOf(named[2].toLowerCase()) + 1;
    const century = named[3].length === 2 ? "20" : "";
    const candidate = `${century}${named[3]}-${String(month).padStart(2, "0")}-${named[1].padStart(2, "0")}`;
    if (validDate(candidate)) return candidate;
  }
  return "";
}

function measureUnit(value: string): Unit {
  const unit = value.toLowerCase();
  if (["l", "ltr", "litre", "litres"].includes(unit)) return "L";
  // Common OCR misreads of "kg" on thermal grocery receipts.
  if (["ka", "ky"].includes(unit)) return "kg";
  return normalizeUnit(unit);
}

function merchantName(lines: string[]): string {
  const store = lines.find((line) => /^store\s*:/i.test(line));
  if (store) return store.replace(/^store\s*:\s*/i, "").slice(0, 100);
  const header = lines.slice(0, 14);
  const pak = header.find((line) => /pak\s*['’nN ]*\s*save/i.test(line));
  if (pak) {
    const fuel = header.some((line) => /fuel/i.test(line));
    if (fuel) return "PAK'nSAVE Fuel";
    const branch = header.find(
      (line) => /pak.*save\s+[a-z]{3}/i.test(line) && !/fuel/i.test(line),
    );
    return (branch ?? pak).replace(/[*_]/g, "").trim().slice(0, 100);
  }
  return (
    header
      .find(
        (line) =>
          /[a-z]{3}/i.test(line) &&
          !ADMINISTRATIVE_LINE_RE.test(line) &&
          !/invoice|\d{3}|tax/i.test(line),
      )
      ?.replace(/[*_]/g, "")
      .trim()
      .slice(0, 100) ?? ""
  );
}

function detectReceiptCurrency(text: string): Currency | undefined {
  if (/\bUSD\b|US\$/.test(text)) return "USD";
  if (/\bNZD\b|NZ\$/.test(text)) return "NZD";
  return undefined;
}

export function parseReceipt(text: string): ReceiptSuggestion {
  const normalizedText = text.replace(OCR_SPLIT_DECIMAL_RE, "$1.$2");
  const lines = normalizedText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const items: PurchaseItem[] = [];
  let amount: number | null = null;
  let pendingTitle = "";
  let paymentSection = false;
  let tableItem: PurchaseItem | undefined;

  for (const line of lines) {
    const money = line.match(LINE_END_PRICE_RE);
    const rawPrice = money
      ? cents(money[1].replace(/NZD|NZ|US|\$|\s/gi, ""))
      : null;
    const price = rawPrice !== null && Number.isFinite(rawPrice) ? rawPrice : null;
    const label = money ? line.slice(0, money.index).trim() : line;
    const totalLabel = label
      .replace(/^["\s]*\d+\s+/, "")
      .replace(/[:$]/g, "")
      .trim();

    if (price !== null && RECEIPT_TOTAL_LABEL_RE.test(totalLabel)) {
      if (amount === null || /balance\s+due/i.test(totalLabel)) {
        amount = price;
      }
      paymentSection = true;
      pendingTitle = "";
      continue;
    }
    if (paymentSection) continue;

    // A measured continuation may follow the title alone or an already priced row.
    const measured = line.match(MEASURED_CONTINUATION_RE);
    if (measured) {
      let item = pendingTitle ? undefined : items.at(-1);
      if (!item && pendingTitle) {
        item = {
          id: `scan-${items.length}`,
          title: pendingTitle,
          unitPrice:
            price ??
            Math.round(Number(measured[1]) * Number(measured[3]) * 100),
          quantity: 1,
        };
        items.push(item);
      }
      if (item) {
        // Store the charged line total and measured size. Fuel rates can have
        // fractions of a cent, which must not be rounded before multiplication.
        const measuredSize = Number(measured[1]);
        if (Number.isFinite(measuredSize) && measuredSize > 0) {
          item.size = measuredSize;
          item.unit = measureUnit(measured[2]);
        }
        item.quantity = 1;
        if (price !== null && !PER_UNIT_RATE_SUFFIX_RE.test(line)) {
          item.unitPrice = price;
        }
      }
      pendingTitle = "";
      continue;
    }

    const multiple = line.match(MULTI_QTY_CONTINUATION_RE);
    if (multiple && pendingTitle && price !== null) {
      const quantity = Number(multiple[1]);
      const unitPrice = cents(multiple[2]);
      if (quantity > 0 && quantity <= 10000) {
        items.push(makeItem(pendingTitle, unitPrice, quantity, items.length));
      }
      pendingTitle = "";
      continue;
    }

    if (price !== null && price < 0) {
      const previous = items.at(-1);
      if (previous && DISCOUNT_LABEL_RE.test(label)) {
        const discount = (previous.discount ?? 0) + Math.abs(price);
        if (discount <= Math.round(previous.unitPrice * previous.quantity)) {
          previous.discount = discount;
        }
      }
      pendingTitle = "";
      continue;
    }

    if (ADMINISTRATIVE_LINE_RE.test(line) || DIVIDER_LINE_RE.test(line)) {
      pendingTitle = "";
      tableItem = undefined;
      continue;
    }

    if (
      price !== null &&
      price > 0 &&
      /[a-z]/i.test(label) &&
      label.length <= 140
    ) {
      const table = label.match(TABLE_ITEM_LINE_RE);
      const prefix = label.match(QTY_PREFIX_LINE_RE);

      let title = label;
      let quantity = 1;
      if (table) {
        title = table[1];
        quantity = Number(table[2]);
      } else if (prefix) {
        title = prefix[2];
        quantity = Number(prefix[1]);
      }

      if (quantity <= 0 || quantity > 10000 || items.length >= 200) continue;
      const unitPrice = table ? cents(table[3]) : Math.round(price / quantity);
      const item = makeItem(title, unitPrice, quantity, items.length);
      items.push(item);
      tableItem = table ? item : undefined;
      pendingTitle = "";
      continue;
    }

    if (!money && /[a-z]{3}/i.test(line) && line.length <= 100) {
      if (tableItem && /\d.*\//.test(tableItem.title)) {
        tableItem.title = line;
        tableItem = undefined;
      } else {
        pendingTitle = line;
      }
    }
  }

  return {
    merchant: merchantName(lines),
    date: receiptDate(text),
    currency: detectReceiptCurrency(text),
    amount,
    items,
    text,
  };
}

function makeItem(
  title: string,
  unitPrice: number,
  quantity: number,
  index: number,
): PurchaseItem {
  const measure = title.match(INLINE_MEASURE_RE);
  const parsedSize = measure ? Number(measure[1]) : 1;
  const hasValidMeasure = Boolean(measure && Number.isFinite(parsedSize) && parsedSize > 0);
  return {
    id: `scan-${index}`,
    title: hasValidMeasure && measure
      ? title.replace(measure[0], "").replace(/\s+/g, " ").trim()
      : title,
    unitPrice,
    quantity,
    size: hasValidMeasure ? parsedSize : 1,
    unit: hasValidMeasure && measure ? measureUnit(measure[2]) : "each",
  };
}

export function receiptDifference(
  suggestion: ReceiptSuggestion,
): number | null {
  return suggestion.amount === null
    ? null
    : suggestion.amount - itemsTotal(suggestion.items);
}
