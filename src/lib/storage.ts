/**
 * Schema v1–v5 validation, migration, and `localStorage` persistence (`daily-expenses-v1`).
 * Ensures every loaded or restored `AppData` snapshot conforms to v5 invariants.
 *
 * Connected to:
 * - Used by `src/stores/expenses.ts` (local persistence & backup import/export),
 *   `src/lib/cloud.ts` (E2EE sync validation), and `src/lib/workspace-cloud.ts` (cloud load validation).
 * - Uses region defaults from `src/lib/regions.ts` and product/purchase helpers.
 */
import {
  categories,
  businessDefaultCategories,
  type Expense,
  type AppData,
  type Shop,
  type PurchaseItem,
  type MonthlyLimit,
  type Product,
  type CategoryDefinition,
  type FinancialAccounts,
  type SalaryConfig,
  type DayOfWeek,
  type CategoryLimit,
  type FrequentPayment,
  type SavingsRecord,
  type PaymentFrequency,
  type WorkspaceProfile,
  type WorkspaceAccount,
  type AccountKind,
  type IncomeEntry,
  type IncomeSource,
  type GoalBucket,
  type AllocationPlan,
  type SaleEntry,
  type SaleItem,
  type PaymentMethod,
  type PaymentStatus,
  type StockMovement,
  type StockMovementReason,
  type DailyClose,
  type AppMode,
  type BusinessSize,
  type BusinessType,
} from "@/lib/types";
import { DEFAULT_REGION_CODE } from "@/lib/regions";
import { units, findProduct, productId } from "@/lib/products";
import { itemsTotal, validDate, validQuantity } from "@/lib/purchases";

// Keep the original key so upgrades retain existing spending records.
export const storageKey = "daily-expenses-v1";
export type Backup = AppData;

export function defaultProfile(mode: AppMode = "personal"): WorkspaceProfile {
  return {
    mode,
    name: mode === "business" ? "My Business" : "Personal Finance",
    regionCode: DEFAULT_REGION_CODE,
    baseCurrency: "NZD",
    ...(mode === "personal" ? { displayCurrency: "NZD" } : {}),
    ...(mode === "business"
      ? {
          businessType: "retail" as BusinessType,
          gstRegistered: true,
          gstRatePercent: 15,
          gstInclusive: true,
          gstFilingMonths: 2 as const,
        }
      : {}),
  };
}

export function defaultAccountsForMode(
  mode: AppMode,
  legacyAccounts?: FinancialAccounts,
): WorkspaceAccount[] {
  const now = Date.now();
  if (mode === "business") {
    return [
      {
        id: "cash-till",
        name: "Cash Till",
        kind: "cash",
        currency: "NZD",
        initialBalance: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "biz-bank",
        name: "Business Bank",
        kind: "bank",
        currency: "NZD",
        initialBalance: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "eftpos",
        name: "EFTPOS / Online",
        kind: "digital",
        currency: "NZD",
        initialBalance: 0,
        createdAt: now,
        updatedAt: now,
      },
    ];
  }
  return [
    {
      id: "global",
      name: "Everyday Account",
      kind: "spending",
      currency: "NZD",
      initialBalance: legacyAccounts?.globalInitialNZD ?? 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "nz",
      name: "Savings Account",
      kind: "savings",
      currency: "NZD",
      initialBalance: legacyAccounts?.nzInitialNZD ?? 0,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function emptyData(mode: AppMode = "personal"): AppData {
  const accounts: FinancialAccounts = {
    globalInitialNZD: 0,
    nzInitialNZD: 0,
  };
  return {
    version: 5,
    profile: defaultProfile(mode),
    accountsList: defaultAccountsForMode(mode, accounts),
    expenses: [],
    shops: [],
    limits: [],
    products: [],
    weeklyLimit: 0,
    categoryLimits: [],
    accounts,
    salary: {
      weeklyAverageNZD: 0,
      payDayOfWeek: 1,
    },
    frequentPayments: [],
    savingsRecords: [],
    incomes: [],
    goals: [],
    sales: [],
    stockMovements: [],
    dailyCloses: [],
  };
}

function text(value: unknown, max: number, empty = false): value is string {
  return (
    typeof value === "string" &&
    (empty || value.trim().length > 0) &&
    value.length <= max
  );
}

function cents(value: unknown, zero = false): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= (zero ? 0 : 1) &&
    value <= 999999999
  );
}

function signedCents(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    Math.abs(value) <= 999999999
  );
}

function finiteNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function currency(value: unknown): boolean {
  return value === "NZD" || value === "USD";
}

function unique(values: string[]) {
  return new Set(values).size === values.length;
}

function invalid(): never {
  throw new Error("The backup contains invalid or duplicate records.");
}

function parseItems(value: unknown): PurchaseItem[] {
  if (!Array.isArray(value) || value.length > 200) return invalid();
  const items = value.map((item: PurchaseItem) => {
    if (
      !item ||
      !text(item.id, 100) ||
      !text(item.title, 100) ||
      !cents(item.unitPrice, true) ||
      !validQuantity(item.quantity)
    )
      return invalid();
    const unit = item.unit ?? "each";
    const size = item.size ?? 1;
    const discount = item.discount ?? 0;
    if (
      !units.some((value) => value.value === unit) ||
      !validQuantity(size) ||
      !cents(discount, true) ||
      discount > Math.round(item.unitPrice * item.quantity) ||
      (item.productId !== undefined && !text(item.productId, 500))
    )
      return invalid();
    return {
      ...(item.productId ? { productId: item.productId } : {}),
      unit,
      size,
      discount,
      id: item.id,
      title: item.title.trim(),
      unitPrice: item.unitPrice,
      quantity: item.quantity,
    };
  });
  if (!unique(items.map((item) => item.id))) return invalid();
  return items;
}

function parseSaleItems(value: unknown): SaleItem[] {
  if (!Array.isArray(value) || value.length > 200) return invalid();
  const items = value.map((item: SaleItem) => {
    if (
      !item ||
      !text(item.id, 100) ||
      !text(item.title, 100) ||
      !cents(item.unitPrice, true) ||
      !validQuantity(item.quantity)
    )
      return invalid();
    const unit = item.unit ?? "each";
    const discount = item.discount ?? 0;
    if (
      !units.some((u) => u.value === unit) ||
      !cents(discount, true) ||
      discount > Math.round(item.unitPrice * item.quantity) ||
      (item.unitCost !== undefined && !cents(item.unitCost, true)) ||
      (item.productId !== undefined && !text(item.productId, 500))
    )
      return invalid();
    return {
      id: item.id,
      ...(item.productId ? { productId: item.productId } : {}),
      title: item.title.trim(),
      unit,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      ...(item.unitCost !== undefined ? { unitCost: item.unitCost } : {}),
      ...(discount ? { discount } : {}),
    };
  });
  if (!unique(items.map((item) => item.id))) return invalid();
  return items;
}

const VALID_ACCOUNT_KINDS: AccountKind[] = [
  "spending",
  "savings",
  "cash",
  "bank",
  "digital",
];
const VALID_BUSINESS_TYPES: BusinessType[] = [
  "cafe",
  "retail",
  "services",
  "trades",
  "custom",
];
const VALID_INCOME_SOURCES: IncomeSource[] = [
  "salary",
  "freelance",
  "bonus",
  "refund",
  "investment",
  "other",
];
const VALID_PAYMENT_METHODS: PaymentMethod[] = [
  "cash",
  "eftpos",
  "transfer",
  "online",
  "other",
];
const VALID_PAYMENT_STATUSES: PaymentStatus[] = ["paid", "pending"];
const VALID_STOCK_REASONS: StockMovementReason[] = [
  "sale",
  "restock",
  "adjustment",
  "waste",
  "stocktake",
  "reversal",
];

const VALID_MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const VALID_ISO_DATE_FORMAT_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates and migrates a JSON backup string across schema v1–v5 into canonical v5 `AppData`.
 * Rejects tampered, out-of-range, or duplicate IDs so corrupted payloads never reach Pinia or Firestore.
 */
export function parseBackup(source: string): AppData {
  const data = JSON.parse(source);
  if (
    !data ||
    ![1, 2, 3, 4, 5].includes(data.version) ||
    !Array.isArray(data.expenses)
  )
    return invalid();

  // Workspace profile (defaults cleanly to personal NZ/NZD for v1-v4 upgrades)
  let profile: WorkspaceProfile = defaultProfile("personal");
  if (data.profile && typeof data.profile === "object") {
    const raw = data.profile as Partial<WorkspaceProfile>;
    const mode: AppMode = raw.mode === "business" ? "business" : "personal";
    const VALID_BUSINESS_SIZES: readonly BusinessSize[] = [
      "solo",
      "small",
      "medium",
      "multi_site",
    ];
    if (
      (raw.mode !== undefined && raw.mode !== "personal" && raw.mode !== "business") ||
      (raw.name !== undefined && !text(raw.name, 100, true)) ||
      (raw.regionCode !== undefined && !text(raw.regionCode, 10)) ||
      (raw.baseCurrency !== undefined && !text(raw.baseCurrency, 10)) ||
      (raw.displayCurrency !== undefined && !text(raw.displayCurrency, 10)) ||
      (raw.businessType !== undefined && !VALID_BUSINESS_TYPES.includes(raw.businessType)) ||
      (raw.businessSize !== undefined && !VALID_BUSINESS_SIZES.includes(raw.businessSize)) ||
      (raw.gstRegistered !== undefined && typeof raw.gstRegistered !== "boolean") ||
      (raw.gstRatePercent !== undefined && !finiteNumber(raw.gstRatePercent, 0, 100)) ||
      (raw.gstInclusive !== undefined && typeof raw.gstInclusive !== "boolean") ||
      (raw.gstFilingMonths !== undefined &&
        raw.gstFilingMonths !== 2 &&
        raw.gstFilingMonths !== 6) ||
      (raw.createdAt !== undefined && !Number.isSafeInteger(raw.createdAt)) ||
      (raw.updatedAt !== undefined && !Number.isSafeInteger(raw.updatedAt))
    )
      return invalid();

    profile = {
      mode,
      name: (raw.name ?? "").trim() || defaultProfile(mode).name,
      regionCode: raw.regionCode || DEFAULT_REGION_CODE,
      baseCurrency: raw.baseCurrency || "NZD",
      ...(raw.displayCurrency ? { displayCurrency: raw.displayCurrency } : {}),
      ...(raw.businessType ? { businessType: raw.businessType } : {}),
      ...(raw.businessSize ? { businessSize: raw.businessSize } : {}),
      ...(raw.gstRegistered !== undefined ? { gstRegistered: raw.gstRegistered } : {}),
      ...(raw.gstRatePercent !== undefined ? { gstRatePercent: raw.gstRatePercent } : {}),
      ...(raw.gstInclusive !== undefined ? { gstInclusive: raw.gstInclusive } : {}),
      ...(raw.gstFilingMonths !== undefined ? { gstFilingMonths: raw.gstFilingMonths } : {}),
      ...(raw.createdAt !== undefined ? { createdAt: raw.createdAt } : {}),
      ...(raw.updatedAt !== undefined ? { updatedAt: raw.updatedAt } : {}),
    };
  }

  // Legacy financial accounts
  let accounts: FinancialAccounts = {
    globalInitialNZD: 0,
    nzInitialNZD: 0,
  };
  if (data.accounts && typeof data.accounts === "object") {
    const acc = data.accounts;
    if (
      !cents(acc.globalInitialNZD ?? 0, true) ||
      !cents(acc.nzInitialNZD ?? 0, true) ||
      (acc.globalInitialUSD !== undefined && !cents(acc.globalInitialUSD, true)) ||
      (acc.globalManualNZD !== undefined && typeof acc.globalManualNZD !== "boolean") ||
      (acc.updatedAt !== undefined && !Number.isSafeInteger(acc.updatedAt))
    )
      return invalid();
    accounts = {
      globalInitialNZD: acc.globalInitialNZD ?? 0,
      nzInitialNZD: acc.nzInitialNZD ?? 0,
      ...(acc.globalInitialUSD !== undefined ? { globalInitialUSD: acc.globalInitialUSD } : {}),
      ...(acc.globalManualNZD !== undefined ? { globalManualNZD: acc.globalManualNZD } : {}),
      ...(acc.updatedAt !== undefined ? { updatedAt: acc.updatedAt } : {}),
    };
  }

  // Generalized workspace accounts list (derived from legacy accounts if migrating v1-v4)
  let accountsList: WorkspaceAccount[] = [];
  if (Array.isArray(data.accountsList)) {
    for (const acc of data.accountsList) {
      if (
        !acc ||
        !text(acc.id, 100) ||
        !text(acc.name, 100) ||
        !VALID_ACCOUNT_KINDS.includes(acc.kind) ||
        !text(acc.currency, 10) ||
        !signedCents(acc.initialBalance) ||
        (acc.archived !== undefined && typeof acc.archived !== "boolean") ||
        !Number.isSafeInteger(acc.createdAt) ||
        !Number.isSafeInteger(acc.updatedAt)
      )
        return invalid();
      accountsList.push({
        id: acc.id,
        name: acc.name.trim(),
        kind: acc.kind,
        currency: acc.currency,
        initialBalance: acc.initialBalance,
        ...(acc.archived ? { archived: true } : {}),
        createdAt: acc.createdAt,
        updatedAt: acc.updatedAt,
      });
    }
    if (!unique(accountsList.map((a) => a.id))) return invalid();
  }
  if (accountsList.length === 0) {
    accountsList = defaultAccountsForMode(profile.mode, accounts);
  }

  const validAccountIds = new Set<string>([
    "global",
    "nz",
    ...accountsList.map((a) => a.id),
  ]);

  const customCategories: CategoryDefinition[] = [];
  const rawCustomCategories = Array.isArray(data.customCategories)
    ? data.customCategories
    : [];
  for (const cat of rawCustomCategories) {
    if (
      !cat ||
      !text(cat.id, 100) ||
      !text(cat.name, 100) ||
      !text(cat.icon, 100) ||
      !text(cat.color, 50)
    )
      return invalid();
    customCategories.push({
      id: cat.id,
      name: cat.name.trim(),
      icon: cat.icon.trim(),
      color: cat.color.trim(),
      ...(cat.isDefault ? { isDefault: true } : {}),
    });
  }
  if (
    !unique(customCategories.map((c) => c.id)) ||
    !unique(customCategories.map((c) => c.name.toLowerCase()))
  )
    return invalid();

  const allowedCategoryNames = new Set([
    ...(categories as readonly string[]).map((name) => name.toLowerCase()),
    ...(businessDefaultCategories as readonly string[]).map((name) => name.toLowerCase()),
    ...customCategories.map((c) => c.name.toLowerCase()),
  ]);

  const defaultAccountId = accountsList[0]?.id ?? "global";

  const expenses: Expense[] = data.expenses.map((item: Expense) => {
    const categoryMatches =
      typeof item?.category === "string" &&
      (allowedCategoryNames.has(item.category.trim().toLowerCase()) ||
        (customCategories.length > 0 && text(item.category, 100)));
    const accountValid =
      item.accountId === undefined ||
      (typeof item.accountId === "string" && validAccountIds.has(item.accountId));
    if (
      !item ||
      !text(item.id, 100) ||
      !cents(item.amount) ||
      !currency(item.currency) ||
      !categoryMatches ||
      !accountValid ||
      !text(item.merchant, 100) ||
      !text(item.note, 500, true) ||
      !validDate(item.date) ||
      !Number.isSafeInteger(item.createdAt) ||
      !Number.isSafeInteger(item.updatedAt) ||
      (item.expenseType !== undefined &&
        item.expenseType !== "cogs" &&
        item.expenseType !== "operating") ||
      (item.gstAmount !== undefined && !cents(item.gstAmount, true)) ||
      (item.gstIncluded !== undefined && typeof item.gstIncluded !== "boolean") ||
      (item.status !== undefined && !VALID_PAYMENT_STATUSES.includes(item.status)) ||
      (item.affectsStock !== undefined && typeof item.affectsStock !== "boolean")
    )
      return invalid();
    const items = parseItems(item.items ?? []);
    const adjustment = item.adjustment ?? 0;
    if (!Number.isSafeInteger(adjustment) || Math.abs(adjustment) > 999999999)
      return invalid();
    if (items.length && itemsTotal(items) + adjustment !== item.amount)
      return invalid();
    if (!items.length && adjustment !== 0) return invalid();
    return {
      id: item.id,
      amount: item.amount,
      currency: item.currency,
      category: item.category,
      merchant: item.merchant.trim(),
      note: item.note,
      date: item.date,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      accountId: item.accountId ?? (profile.mode === "business" ? defaultAccountId : "global"),
      ...(item.originalUSD ? { originalUSD: item.originalUSD } : {}),
      ...(item.expenseType ? { expenseType: item.expenseType } : {}),
      ...(item.gstAmount !== undefined ? { gstAmount: item.gstAmount } : {}),
      ...(item.gstIncluded !== undefined ? { gstIncluded: item.gstIncluded } : {}),
      ...(item.status ? { status: item.status } : {}),
      ...(item.affectsStock !== undefined ? { affectsStock: item.affectsStock } : {}),
      ...(items.length ? { items, adjustment } : {}),
    };
  });
  if (!unique(expenses.map((item) => item.id))) return invalid();

  // v1 backups stored only expenses; v2 added shops and monthly limits.
  const rawShops = data.version === 1 ? [] : data.shops;
  const rawLimits = data.version === 1 ? [] : data.limits;
  if (!Array.isArray(rawShops) || !Array.isArray(rawLimits)) return invalid();
  const shops: Shop[] = rawShops.map((shop: Shop) => {
    if (
      !shop ||
      !text(shop.id, 100) ||
      !text(shop.name, 100) ||
      !Array.isArray(shop.items) ||
      (shop.phone !== undefined && !text(shop.phone, 60, true)) ||
      (shop.email !== undefined && !text(shop.email, 120, true)) ||
      (shop.notes !== undefined && !text(shop.notes, 500, true))
    )
      return invalid();
    const items = shop.items.map((item) => {
      if (
        !item ||
        !text(item.id, 100) ||
        !text(item.title, 100) ||
        !cents(item.unitPrice, true) ||
        !currency(item.currency)
      )
        return invalid();
      return {
        id: item.id,
        title: item.title.trim(),
        unitPrice: item.unitPrice,
        currency: item.currency,
      };
    });
    if (
      !unique(items.map((item) => item.id)) ||
      !unique(
        items.map(
          (item) => `${item.currency}:${item.title.toLocaleLowerCase()}`,
        ),
      )
    )
      return invalid();
    return {
      id: shop.id,
      name: shop.name.trim(),
      items,
      ...(shop.phone !== undefined ? { phone: shop.phone.trim() } : {}),
      ...(shop.email !== undefined ? { email: shop.email.trim() } : {}),
      ...(shop.notes !== undefined ? { notes: shop.notes } : {}),
    };
  });
  if (
    !unique(shops.map((shop) => shop.id)) ||
    !unique(shops.map((shop) => shop.name.toLocaleLowerCase()))
  )
    return invalid();

  const limits: MonthlyLimit[] = rawLimits.map((limit: MonthlyLimit) => {
    if (
      !limit ||
      !VALID_MONTH_RE.test(limit.month) ||
      !currency(limit.currency) ||
      !cents(limit.amount)
    )
      return invalid();
    return {
      month: limit.month,
      currency: limit.currency,
      amount: limit.amount,
    };
  });
  if (!unique(limits.map((limit) => `${limit.month}:${limit.currency}`)))
    return invalid();

  const products: Product[] = [];
  // v1–v2 backups had no top-level products catalog; synthesize products from line items below.
  const rawProducts = data.version >= 3 ? data.products : [];
  if (!Array.isArray(rawProducts)) return invalid();
  for (const product of rawProducts) {
    if (
      !product ||
      !text(product.id, 500) ||
      !text(product.title, 100) ||
      !Array.isArray(product.aliases) ||
      product.aliases.length > 200 ||
      !product.aliases.every((alias: unknown) => text(alias, 100)) ||
      !units.some((unit) => unit.value === product.unit) ||
      (product.sku !== undefined && !text(product.sku, 60, true)) ||
      (product.category !== undefined && !text(product.category, 100, true)) ||
      (product.sellingPrice !== undefined && !cents(product.sellingPrice, true)) ||
      (product.defaultCost !== undefined && !cents(product.defaultCost, true)) ||
      (product.trackStock !== undefined && typeof product.trackStock !== "boolean") ||
      (product.stockQuantity !== undefined &&
        !finiteNumber(product.stockQuantity, -1_000_000, 1_000_000)) ||
      (product.reorderLevel !== undefined &&
        !finiteNumber(product.reorderLevel, 0, 1_000_000)) ||
      (product.preferredSupplierId !== undefined &&
        !text(product.preferredSupplierId, 100, true))
    )
      return invalid();
    products.push({
      id: product.id,
      title: product.title.trim(),
      aliases: product.aliases,
      unit: product.unit,
      ...(product.sku !== undefined ? { sku: product.sku.trim() } : {}),
      ...(product.category !== undefined ? { category: product.category.trim() } : {}),
      ...(product.sellingPrice !== undefined ? { sellingPrice: product.sellingPrice } : {}),
      ...(product.defaultCost !== undefined ? { defaultCost: product.defaultCost } : {}),
      ...(product.trackStock !== undefined ? { trackStock: product.trackStock } : {}),
      ...(product.stockQuantity !== undefined ? { stockQuantity: product.stockQuantity } : {}),
      ...(product.reorderLevel !== undefined ? { reorderLevel: product.reorderLevel } : {}),
      ...(product.preferredSupplierId
        ? { preferredSupplierId: product.preferredSupplierId }
        : {}),
    });
  }
  if (data.version < 3) {
    const legacyItems = [
      ...shops.flatMap((shop) => shop.items),
      ...expenses.flatMap((expense) => expense.items ?? []),
    ];
    for (const item of legacyItems) {
      if (!findProduct(products, item.title))
        products.push({
          id: productId(item.title),
          title: item.title,
          aliases: [],
          unit: "each",
        });
    }
    for (const expense of expenses) {
      for (const item of expense.items ?? [])
        item.productId = findProduct(products, item.title)?.id;
    }
  }
  if (
    !unique(products.map((product) => product.id)) ||
    !unique(products.map((product) => product.title.trim().toLowerCase()))
  )
    return invalid();

  const weeklyLimit = data.version >= 3 ? data.weeklyLimit : 0;
  if (!cents(weeklyLimit, true)) return invalid();

  // Category limits
  const categoryLimits: CategoryLimit[] = [];
  if (Array.isArray(data.categoryLimits)) {
    for (const lim of data.categoryLimits) {
      if (!lim || !text(lim.category, 100) || !cents(lim.amount, true))
        return invalid();
      categoryLimits.push({
        category: lim.category.trim(),
        amount: lim.amount,
      });
    }
    if (!unique(categoryLimits.map((c) => c.category.toLowerCase())))
      return invalid();
  }

  // Salary
  let salary: SalaryConfig = {
    weeklyAverageNZD: 0,
    payDayOfWeek: 1,
  };
  if (data.salary && typeof data.salary === "object") {
    const sal = data.salary;
    const hasValidPayDay =
      sal.payDayOfWeek === undefined ||
      (Number.isInteger(sal.payDayOfWeek) && sal.payDayOfWeek >= 0 && sal.payDayOfWeek <= 6);
    const hasValidPayDate =
      sal.payDate === undefined ||
      (typeof sal.payDate === "string" && VALID_ISO_DATE_FORMAT_RE.test(sal.payDate));

    if (
      !cents(sal.weeklyAverageNZD ?? 0, true) ||
      (sal.updatedAt !== undefined && !Number.isSafeInteger(sal.updatedAt)) ||
      !hasValidPayDay ||
      !hasValidPayDate
    )
      return invalid();
    salary = {
      weeklyAverageNZD: sal.weeklyAverageNZD ?? 0,
      payDayOfWeek: (sal.payDayOfWeek ?? 1) as DayOfWeek,
      ...(sal.payDate ? { payDate: sal.payDate } : {}),
      ...(sal.updatedAt !== undefined ? { updatedAt: sal.updatedAt } : {}),
    };
  }

  // Frequent Payments / Fixed Overhead
  const frequentPayments: FrequentPayment[] = [];
  if (Array.isArray(data.frequentPayments)) {
    const validFrequencies: PaymentFrequency[] = [
      "weekly",
      "fortnightly",
      "monthly",
      "yearly",
    ];
    for (const fp of data.frequentPayments) {
      const categoryMatches =
        typeof fp?.category === "string" &&
        (allowedCategoryNames.has(fp.category.trim().toLowerCase()) ||
          (customCategories.length > 0 && text(fp.category, 100)));
      if (
        !fp ||
        !text(fp.id, 100) ||
        !text(fp.name, 100) ||
        !cents(fp.amount) ||
        !validFrequencies.includes(fp.frequency) ||
        !categoryMatches ||
        typeof fp.accountId !== "string" ||
        !validAccountIds.has(fp.accountId) ||
        (fp.nextDueDate !== undefined && !validDate(fp.nextDueDate)) ||
        (fp.lastLoggedDate !== undefined && !validDate(fp.lastLoggedDate)) ||
        (fp.lastSkippedDate !== undefined && !validDate(fp.lastSkippedDate)) ||
        (fp.note !== undefined && !text(fp.note, 500, true)) ||
        typeof fp.active !== "boolean" ||
        !Number.isSafeInteger(fp.createdAt) ||
        !Number.isSafeInteger(fp.updatedAt)
      )
        return invalid();
      frequentPayments.push({
        id: fp.id,
        name: fp.name.trim(),
        amount: fp.amount,
        frequency: fp.frequency,
        category: fp.category,
        accountId: fp.accountId,
        ...(fp.nextDueDate ? { nextDueDate: fp.nextDueDate } : {}),
        ...(fp.lastLoggedDate ? { lastLoggedDate: fp.lastLoggedDate } : {}),
        ...(fp.lastSkippedDate ? { lastSkippedDate: fp.lastSkippedDate } : {}),
        ...(fp.note !== undefined ? { note: fp.note } : {}),
        active: fp.active,
        createdAt: fp.createdAt,
        updatedAt: fp.updatedAt,
      });
    }
    if (!unique(frequentPayments.map((p) => p.id))) return invalid();
  }

  // Savings Records
  const savingsRecords: SavingsRecord[] = [];
  if (Array.isArray(data.savingsRecords)) {
    for (const sr of data.savingsRecords) {
      if (
        !sr ||
        !text(sr.id, 100) ||
        !cents(sr.amount) ||
        !validDate(sr.date) ||
        (sr.note !== undefined && !text(sr.note, 500, true)) ||
        !Number.isSafeInteger(sr.createdAt)
      )
        return invalid();
      savingsRecords.push({
        id: sr.id,
        amount: sr.amount,
        date: sr.date,
        ...(sr.note !== undefined ? { note: sr.note } : {}),
        createdAt: sr.createdAt,
      });
    }
    if (!unique(savingsRecords.map((s) => s.id))) return invalid();
  }

  // Personal Income Entries (v5)
  const incomes: IncomeEntry[] = [];
  if (Array.isArray(data.incomes)) {
    for (const inc of data.incomes) {
      if (
        !inc ||
        !text(inc.id, 100) ||
        !cents(inc.amount) ||
        !currency(inc.currency) ||
        !VALID_INCOME_SOURCES.includes(inc.source) ||
        typeof inc.accountId !== "string" ||
        !validAccountIds.has(inc.accountId) ||
        !validDate(inc.date) ||
        !text(inc.note ?? "", 500, true) ||
        !Number.isSafeInteger(inc.createdAt) ||
        !Number.isSafeInteger(inc.updatedAt)
      )
        return invalid();
      incomes.push({
        id: inc.id,
        amount: inc.amount,
        currency: inc.currency,
        source: inc.source,
        accountId: inc.accountId,
        date: inc.date,
        note: inc.note ?? "",
        createdAt: inc.createdAt,
        updatedAt: inc.updatedAt,
      });
    }
    if (!unique(incomes.map((i) => i.id))) return invalid();
  }

  // Personal Goal Buckets (v5)
  const goals: GoalBucket[] = [];
  if (Array.isArray(data.goals)) {
    for (const g of data.goals) {
      if (
        !g ||
        !text(g.id, 100) ||
        !text(g.name, 100) ||
        !cents(g.targetAmount) ||
        !cents(g.currentAmount, true) ||
        (g.allocationPercent !== undefined && !finiteNumber(g.allocationPercent, 0, 100)) ||
        (g.targetDate !== undefined && !validDate(g.targetDate)) ||
        !text(g.color, 50) ||
        !text(g.icon, 100) ||
        (g.archived !== undefined && typeof g.archived !== "boolean") ||
        !Number.isSafeInteger(g.createdAt) ||
        !Number.isSafeInteger(g.updatedAt)
      )
        return invalid();
      goals.push({
        id: g.id,
        name: g.name.trim(),
        targetAmount: g.targetAmount,
        currentAmount: g.currentAmount,
        ...(g.allocationPercent !== undefined
          ? { allocationPercent: g.allocationPercent }
          : {}),
        ...(g.targetDate ? { targetDate: g.targetDate } : {}),
        color: g.color,
        icon: g.icon,
        ...(g.archived ? { archived: true } : {}),
        createdAt: g.createdAt,
        updatedAt: g.updatedAt,
      });
    }
    if (!unique(goals.map((g) => g.id))) return invalid();
  }

  // Personal Payday Allocation Plan (v5)
  let allocationPlan: AllocationPlan | undefined;
  if (data.allocationPlan && typeof data.allocationPlan === "object") {
    const plan = data.allocationPlan as Partial<AllocationPlan>;
    if (
      !finiteNumber(plan.billsPercent, 0, 100) ||
      !finiteNumber(plan.spendingPercent, 0, 100) ||
      !finiteNumber(plan.savingsPercent, 0, 100) ||
      !finiteNumber(plan.investPercent, 0, 100) ||
      (plan.updatedAt !== undefined && !Number.isSafeInteger(plan.updatedAt))
    )
      return invalid();
    allocationPlan = {
      billsPercent: plan.billsPercent,
      spendingPercent: plan.spendingPercent,
      savingsPercent: plan.savingsPercent,
      investPercent: plan.investPercent,
      ...(plan.updatedAt !== undefined ? { updatedAt: plan.updatedAt } : {}),
    };
  }

  // Business Sales (v5)
  const sales: SaleEntry[] = [];
  if (Array.isArray(data.sales)) {
    for (const sale of data.sales) {
      if (
        !sale ||
        !text(sale.id, 100) ||
        !cents(sale.amount) ||
        !currency(sale.currency) ||
        !VALID_PAYMENT_METHODS.includes(sale.paymentMethod) ||
        typeof sale.accountId !== "string" ||
        !validAccountIds.has(sale.accountId) ||
        !VALID_PAYMENT_STATUSES.includes(sale.status) ||
        (sale.customerName !== undefined && !text(sale.customerName, 120, true)) ||
        (sale.dueDate !== undefined && !validDate(sale.dueDate)) ||
        (sale.costTotal !== undefined && !cents(sale.costTotal, true)) ||
        (sale.gstAmount !== undefined && !cents(sale.gstAmount, true)) ||
        (sale.gstIncluded !== undefined && typeof sale.gstIncluded !== "boolean") ||
        !text(sale.category, 100) ||
        !validDate(sale.date) ||
        !text(sale.note ?? "", 500, true) ||
        !Number.isSafeInteger(sale.createdAt) ||
        !Number.isSafeInteger(sale.updatedAt)
      )
        return invalid();
      const items = sale.items ? parseSaleItems(sale.items) : undefined;
      sales.push({
        id: sale.id,
        amount: sale.amount,
        currency: sale.currency,
        paymentMethod: sale.paymentMethod,
        accountId: sale.accountId,
        status: sale.status,
        ...(sale.customerName ? { customerName: sale.customerName.trim() } : {}),
        ...(sale.dueDate ? { dueDate: sale.dueDate } : {}),
        ...(items && items.length ? { items } : {}),
        ...(sale.costTotal !== undefined ? { costTotal: sale.costTotal } : {}),
        ...(sale.gstAmount !== undefined ? { gstAmount: sale.gstAmount } : {}),
        ...(sale.gstIncluded !== undefined ? { gstIncluded: sale.gstIncluded } : {}),
        category: sale.category.trim(),
        date: sale.date,
        note: sale.note ?? "",
        createdAt: sale.createdAt,
        updatedAt: sale.updatedAt,
      });
    }
    if (!unique(sales.map((s) => s.id))) return invalid();
  }

  // Business Stock Movements (v5)
  const stockMovements: StockMovement[] = [];
  if (Array.isArray(data.stockMovements)) {
    for (const mv of data.stockMovements) {
      if (
        !mv ||
        !text(mv.id, 100) ||
        !text(mv.productId, 500) ||
        !finiteNumber(mv.delta, -1_000_000, 1_000_000) ||
        !VALID_STOCK_REASONS.includes(mv.reason) ||
        (mv.sourceId !== undefined && !text(mv.sourceId, 100)) ||
        (mv.unitCost !== undefined && !cents(mv.unitCost, true)) ||
        !validDate(mv.date) ||
        (mv.note !== undefined && !text(mv.note, 500, true)) ||
        !Number.isSafeInteger(mv.createdAt)
      )
        return invalid();
      stockMovements.push({
        id: mv.id,
        productId: mv.productId,
        delta: mv.delta,
        reason: mv.reason,
        ...(mv.sourceId ? { sourceId: mv.sourceId } : {}),
        ...(mv.unitCost !== undefined ? { unitCost: mv.unitCost } : {}),
        date: mv.date,
        ...(mv.note !== undefined ? { note: mv.note } : {}),
        createdAt: mv.createdAt,
      });
    }
    if (!unique(stockMovements.map((m) => m.id))) return invalid();
  }

  // Business Daily Till Closes (v5)
  const dailyCloses: DailyClose[] = [];
  if (Array.isArray(data.dailyCloses)) {
    for (const close of data.dailyCloses) {
      if (
        !close ||
        !text(close.id, 100) ||
        !validDate(close.date) ||
        !cents(close.openingFloat, true) ||
        !cents(close.cashSales, true) ||
        !cents(close.cashExpenses, true) ||
        !signedCents(close.expectedCash) ||
        !cents(close.countedCash, true) ||
        !signedCents(close.variance) ||
        (close.note !== undefined && !text(close.note, 500, true)) ||
        !Number.isSafeInteger(close.createdAt)
      )
        return invalid();
      dailyCloses.push({
        id: close.id,
        date: close.date,
        openingFloat: close.openingFloat,
        cashSales: close.cashSales,
        cashExpenses: close.cashExpenses,
        expectedCash: close.expectedCash,
        countedCash: close.countedCash,
        variance: close.variance,
        ...(close.note !== undefined ? { note: close.note } : {}),
        createdAt: close.createdAt,
      });
    }
    if (!unique(dailyCloses.map((d) => d.id))) return invalid();
  }

  return {
    version: 5,
    profile,
    accountsList,
    expenses,
    shops,
    limits,
    products,
    weeklyLimit,
    categoryLimits,
    accounts,
    salary,
    frequentPayments,
    savingsRecords,
    incomes,
    goals,
    ...(allocationPlan ? { allocationPlan } : {}),
    sales,
    stockMovements,
    dailyCloses,
    ...(data.customCategories !== undefined ? { customCategories } : {}),
  };
}

export function readData(storage: Pick<Storage, "getItem">): AppData {
  const saved = storage.getItem(storageKey);
  return saved ? parseBackup(saved) : emptyData();
}

export function writeData(
  storage: Pick<Storage, "setItem">,
  data: AppData,
): void {
  const validated = parseBackup(JSON.stringify(data));
  storage.setItem(storageKey, JSON.stringify(validated));
}

// Kept for existing data tests and imports; writes always preserve the new schema.
export function readExpenses(storage: Pick<Storage, "getItem">): Expense[] {
  return readData(storage).expenses;
}

export function writeExpenses(
  storage: Pick<Storage, "setItem">,
  expenses: Expense[],
): void {
  writeData(storage, { ...emptyData(), expenses });
}
