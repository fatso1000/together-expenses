/**
 * Inventory stock-ledger engine: applies and reverses `StockMovement` deltas for sales,
 * COGS restock expenses, and manual stocktakes while keeping `product.stockQuantity` exact.
 *
 * Connected to:
 * - Called by `src/stores/expenses.ts` on sale/expense CRUD and manual stock adjustments.
 * - Mutates `AppData.products` and `AppData.stockMovements` defined in `src/lib/types.ts`.
 * - Covered by `tests/personal-and-business-finance.test.ts`.
 */
import type {
  AppData,
  Expense,
  Product,
  SaleEntry,
  StockMovement,
  StockMovementReason,
} from "@/lib/types";

function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function findTrackedProduct(data: AppData, productId?: string): Product | undefined {
  if (!productId) return undefined;
  const product = data.products.find((p) => p.id === productId);
  if (!product || !product.trackStock) return undefined;
  return product;
}

/**
 * Reverses every existing StockMovement linked to a given sourceId (sale or expense),
 * restoring exact product.stockQuantity before applying an edit or deletion.
 */
export function reverseStockMovementsForSource(
  data: AppData,
  sourceId: string,
): void {
  data.stockMovements = data.stockMovements ?? [];
  const linked = data.stockMovements.filter((m) => m.sourceId === sourceId);
  if (!linked.length) return;

  for (const movement of linked) {
    const product = data.products.find((p) => p.id === movement.productId);
    // Reverse stock quantity even if `trackStock` was temporarily disabled so toggling tracking
    // back on never leaves stale inventory drift.
    if (
      product &&
      (product.trackStock || typeof product.stockQuantity === "number") &&
      Number.isFinite(movement.delta)
    ) {
      product.stockQuantity = roundQty((product.stockQuantity ?? 0) - movement.delta);
    }
  }

  data.stockMovements = data.stockMovements.filter((m) => m.sourceId !== sourceId);
}

/**
 * Applies stock deductions for an itemized sale.
 * Always reverses prior movements for sale.id first so edits never double-deduct.
 */
export function applyStockForSale(
  data: AppData,
  sale: SaleEntry,
  makeId: () => string = () => crypto.randomUUID(),
): void {
  reverseStockMovementsForSource(data, sale.id);
  if (!sale.items?.length) return;

  data.stockMovements = data.stockMovements ?? [];
  const now = Date.now();

  for (const item of sale.items) {
    const product = findTrackedProduct(data, item.productId);
    if (!product) continue;

    if (!Number.isFinite(item.quantity) || item.quantity <= 0) continue;
    const delta = roundQty(-item.quantity);
    if (delta === 0) continue;

    product.stockQuantity = roundQty((product.stockQuantity ?? 0) + delta);
    data.stockMovements.unshift({
      id: makeId(),
      productId: product.id,
      delta,
      reason: "sale",
      sourceId: sale.id,
      date: sale.date,
      note: sale.customerName ? `Sale · ${sale.customerName}` : `Sale · ${sale.category}`,
      createdAt: now,
    });
  }
}

/**
 * Applies stock restocks for an itemized business COGS expense when affectsStock is true.
 * Also updates product.defaultCost with the latest unit cost from the supplier invoice.
 */
export function applyStockForExpense(
  data: AppData,
  expense: Expense,
  makeId: () => string = () => crypto.randomUUID(),
): void {
  reverseStockMovementsForSource(data, expense.id);
  if (!expense.affectsStock || !expense.items?.length) return;

  data.stockMovements = data.stockMovements ?? [];
  const now = Date.now();

  for (const item of expense.items) {
    const product = findTrackedProduct(data, item.productId);
    if (!product) continue;

    if (!Number.isFinite(item.quantity) || item.quantity <= 0) continue;
    const delta = roundQty(item.quantity);
    if (delta === 0) continue;

    product.stockQuantity = roundQty((product.stockQuantity ?? 0) + delta);
    if (item.unitPrice > 0) {
      product.defaultCost = item.unitPrice;
    }

    data.stockMovements.unshift({
      id: makeId(),
      productId: product.id,
      delta,
      reason: "restock",
      sourceId: expense.id,
      unitCost: item.unitPrice,
      date: expense.date,
      note: `Restock · ${expense.merchant}`,
      createdAt: now,
    });
  }
}

/**
 * Records a manual stock adjustment (adjustment, waste, or stocktake).
 */
export function recordManualStockAdjustment(
  data: AppData,
  input: {
    productId: string;
    delta: number;
    reason: Extract<StockMovementReason, "adjustment" | "waste" | "stocktake" | "restock">;
    date: string;
    note?: string;
    unitCost?: number;
  },
  makeId: () => string = () => crypto.randomUUID(),
): StockMovement {
  const product = data.products.find((p) => p.id === input.productId);
  if (!product) {
    throw new Error("Product not found.");
  }
  if (!Number.isFinite(input.delta)) {
    throw new Error("Stock adjustment quantity must be a valid number.");
  }
  product.trackStock = true;
  const delta = roundQty(input.delta);
  product.stockQuantity = roundQty((product.stockQuantity ?? 0) + delta);
  if (input.unitCost !== undefined && input.unitCost > 0) {
    product.defaultCost = input.unitCost;
  }

  const movement: StockMovement = {
    id: makeId(),
    productId: product.id,
    delta,
    reason: input.reason,
    ...(input.unitCost !== undefined ? { unitCost: input.unitCost } : {}),
    date: input.date,
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    createdAt: Date.now(),
  };

  data.stockMovements = data.stockMovements ?? [];
  data.stockMovements.unshift(movement);
  return movement;
}
