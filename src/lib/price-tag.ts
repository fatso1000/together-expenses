/**
 * Parses supermarket shelf price-tag OCR text into candidate prices, size/unit,
 * and matched catalog product.
 *
 * Connected to:
 * - Called by shelf-price camera flow (`src/views/ProductsView.vue`) after `src/lib/ocr.ts`.
 * - Uses `normalizeName` from `src/lib/products.ts` and types from `src/lib/types.ts`.
 * - Covered by `tests/receipt-layouts.test.ts`.
 */
import type { Product, Unit } from "@/lib/types";
import { normalizeName } from "@/lib/products";

// Excludes per-unit comparison lines (e.g. "$1.20 / 100g", "per kg") and "Save $X" badges.
const UNIT_PRICE_OR_SAVINGS_RE =
  /\/(?:\s*\d*\s*)?(?:kg|g|l|ml|each)|per\s+(?:kg|100|litre|l\b|each|sheet)|save\s*\$/i;

// Matches standard decimal shelf prices (e.g. "$4.99", "12,50").
const DECIMAL_PRICE_RE = /\$?\s*(\d{1,4})[.,](\d{2})\b/g;

// Matches OCR-split superscript cents such as "$3 70".
const SPLIT_DOLLAR_CENTS_RE = /\$\s*(\d{1,3})\s+(\d{2})\b/;

// Matches flattened superscript cents such as "$370".
const COMPACT_DOLLAR_DIGITS_RE = /\$\s*(\d{3,4})\b/;

// Matches weight, volume, or length measurements on the tag (e.g. "500g", "1.5 L").
const TAG_MEASURE_RE = /\b(\d+(?:\.\d{1,3})?)\s*(kg|g|ml|l|lb|oz|cm|m)\b/i;

// Matches multipack counts when no weight/volume measure is present (e.g. "12 pack", "24 rolls").
const PACK_COUNT_RE = /\b(\d{1,3})\s*(?:rolls?|pack|pk|sheets?)\b/i;

// Skips promo/store header words when guessing a product title from OCR lines.
const PROMO_HEADER_RE = /special|club|price|save|each|per\s|pak.?n.?save/i;

export function parsePriceTag(text: string, products: Product[]) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const normalized = normalizeName(text);
  const matched = products
    .filter((product) =>
      [product.title, ...product.aliases].some((alias) => {
        const name = normalizeName(alias);
        return name.length > 2 && ` ${normalized} `.includes(` ${name} `);
      }),
    )
    .sort((a, b) => b.title.length - a.title.length)[0];

  const priceLines = lines.filter(
    (line) => !UNIT_PRICE_OR_SAVINGS_RE.test(line),
  );
  const priceText = priceLines.join("\n");
  // Strip weight/volume measures (e.g. "1.50 L", "2.50 kg") before scanning unprefixed
  // decimal prices so package sizes are never misread as dollar amounts.
  const priceTextWithoutMeasures = priceText.replace(
    new RegExp(TAG_MEASURE_RE.source, "gi"),
    " ",
  );

  const decimalMatches = [...priceTextWithoutMeasures.matchAll(DECIMAL_PRICE_RE)];
  const parsedAmounts = decimalMatches.map(
    (match) => Number(match[1]) * 100 + Number(match[2]),
  );
  const amounts = [...new Set(parsedAmounts)].filter((amount) => amount > 0);

  const splitPrice = priceText.match(SPLIT_DOLLAR_CENTS_RE);
  if (!amounts.length && splitPrice) {
    amounts.push(Number(splitPrice[1]) * 100 + Number(splitPrice[2]));
  }

  // OCR may flatten superscript cents into "$370". Offer both readings;
  // never silently turn a possible $370 price into $3.70.
  if (!amounts.length) {
    const compact = priceText.match(COMPACT_DOLLAR_DIGITS_RE);
    if (compact) {
      const digits = Number(compact[1]);
      amounts.push(digits, digits * 100);
    }
  }

  const measure = priceText.match(TAG_MEASURE_RE);
  let unit: Unit = "each";
  let size = 1;
  if (measure && Number(measure[1]) > 0) {
    size = Number(measure[1]);
    unit =
      measure[2].toLowerCase() === "l"
        ? "L"
        : (measure[2].toLowerCase() as Unit);
  }

  const pack = text.match(PACK_COUNT_RE);
  if (!measure && pack && Number(pack[1]) > 0) {
    size = Number(pack[1]);
  }

  const guessed =
    lines.find(
      (line) => /[a-z]{3}/i.test(line) && !PROMO_HEADER_RE.test(line),
    ) ?? "";

  const cleanedGuess = guessed
    .replace(/\$?\d+[.,]\d{2}/g, "")
    .replace(/\b\d+(?:\.\d{1,3})?\s*(kg|g|ml|l|lb|oz|cm|m)\b/gi, "")
    .trim()
    .slice(0, 100);
  const title = matched?.title ?? cleanedGuess;

  return { title, productId: matched?.id, prices: amounts, size, unit, text };
}
