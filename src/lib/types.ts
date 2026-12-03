/**
 * Core domain types, default category lists, and `AppData` v5 schema definitions
 * shared across Personal Money & Goals and Local NZ Business Operations.
 *
 * Connected to:
 * - Validated and persisted by `src/lib/storage.ts`, `src/lib/cloud.ts`, and `src/lib/workspace-cloud.ts`.
 * - Consumed by Pinia stores (`src/stores/expenses.ts`) and calculation helpers in `src/lib/`.
 */
import type { RegionCode } from "@/lib/regions";

export const defaultCategories = [
  "Groceries",
  "Petrol",
  "Shopping",
  "Rent",
  "Bills",
  "Taxes",
  "Eating out",
  "Health",
  "Travel",
  "Entertainment",
  "Education",
  "Subscriptions",
  "Personal Care",
  "Other",
] as const;

export const businessDefaultCategories = [
  "Stock & Inventory",
  "Packaging",
  "Rent & Lease",
  "Power & Utilities",
  "Staff & Wages",
  "Marketing",
  "EFTPOS & Bank Fees",
  "Vehicle & Delivery",
  "ACC & Insurance",
  "Equipment & Repairs",
  "Software & Subscriptions",
  "Professional Fees",
  "Other",
] as const;

export const businessSaleCategories = [
  "Counter Sales",
  "Food & Beverage",
  "Retail Goods",
  "Services",
  "Wholesale",
  "Online Orders",
  "Other",
] as const;

export const categories = defaultCategories;
export type DefaultCategory = (typeof defaultCategories)[number];
export type BusinessDefaultCategory = (typeof businessDefaultCategories)[number];
export type Category = DefaultCategory | BusinessDefaultCategory | (string & {});

export interface CategoryDefinition {
  id: string;
  name: string;
  icon: string;
  color: string;
  isDefault?: boolean;
}

export type AppMode = "personal" | "business";
export type BusinessType = "cafe" | "retail" | "services" | "trades" | "custom";
export type BusinessSize = "solo" | "small" | "medium" | "multi_site";
export type Currency = "NZD" | "USD";
export type CurrencyCode = Currency | (string & {});
export type AccountId = "global" | "nz" | (string & {});

export type AccountKind = "spending" | "savings" | "cash" | "bank" | "digital";

export interface WorkspaceProfile {
  mode: AppMode;
  name: string;
  regionCode: RegionCode;
  baseCurrency: CurrencyCode;
  displayCurrency?: CurrencyCode;
  businessType?: BusinessType;
  businessSize?: BusinessSize;
  gstRegistered?: boolean;
  gstRatePercent?: number;
  gstInclusive?: boolean;
  gstFilingMonths?: 2 | 6;
  createdAt?: number;
  updatedAt?: number;
}

export interface WorkspaceAccount {
  id: AccountId;
  name: string;
  kind: AccountKind;
  currency: CurrencyCode;
  initialBalance: number; // integer cents
  archived?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AccountDefinition {
  id: AccountId;
  name: string;
  currency: Currency;
  type: "spending" | "savings";
  description: string;
}

export interface FinancialAccounts {
  globalInitialUSD?: number;
  globalInitialNZD: number;
  globalManualNZD?: boolean;
  nzInitialNZD: number;
  updatedAt?: number;
}

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface SalaryConfig {
  weeklyAverageNZD: number;
  payDayOfWeek?: DayOfWeek;
  payDate?: string;
  updatedAt?: number;
}

export interface CategoryLimit {
  category: string;
  amount: number;
}

export type PaymentFrequency = "weekly" | "fortnightly" | "monthly" | "yearly";

export interface FrequentPayment {
  id: string;
  name: string;
  amount: number;
  frequency: PaymentFrequency;
  category: Category;
  accountId: AccountId;
  nextDueDate?: string;
  lastLoggedDate?: string;
  lastSkippedDate?: string;
  note?: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SavingsRecord {
  id: string;
  amount: number;
  date: string;
  note?: string;
  createdAt: number;
}

export type IncomeSource =
  | "salary"
  | "freelance"
  | "bonus"
  | "refund"
  | "investment"
  | "other";

export interface IncomeEntry {
  id: string;
  amount: number; // integer cents
  currency: Currency;
  source: IncomeSource;
  accountId: AccountId;
  date: string;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface GoalBucket {
  id: string;
  name: string;
  targetAmount: number; // integer cents
  currentAmount: number; // integer cents
  allocationPercent?: number;
  targetDate?: string;
  color: string;
  icon: string;
  archived?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AllocationPlan {
  billsPercent: number;
  spendingPercent: number;
  savingsPercent: number;
  investPercent: number;
  updatedAt?: number;
}

export type PaymentMethod = "cash" | "eftpos" | "transfer" | "online" | "other";
export type PaymentStatus = "paid" | "pending";
export type ExpenseType = "cogs" | "operating";

export interface SaleItem {
  id: string;
  productId?: string;
  title: string;
  unit?: Unit;
  quantity: number;
  unitPrice: number; // integer cents
  unitCost?: number; // integer cents snapshot for COGS
  discount?: number; // integer cents
}

export interface SaleDraft {
  amount: number; // integer cents
  currency: Currency;
  paymentMethod: PaymentMethod;
  accountId: AccountId;
  status: PaymentStatus;
  customerName?: string;
  dueDate?: string;
  items?: SaleItem[];
  costTotal?: number; // integer cents
  gstAmount?: number; // integer cents
  gstIncluded?: boolean;
  category: string;
  date: string;
  note: string;
}

export interface SaleEntry extends SaleDraft {
  id: string;
  createdAt: number;
  updatedAt: number;
}

export type StockMovementReason =
  | "sale"
  | "restock"
  | "adjustment"
  | "waste"
  | "stocktake"
  | "reversal";

export interface StockMovement {
  id: string;
  productId: string;
  delta: number; // positive adds stock, negative deducts stock
  reason: StockMovementReason;
  sourceId?: string; // links to SaleEntry.id or Expense.id
  unitCost?: number; // integer cents
  date: string;
  note?: string;
  createdAt: number;
}

export interface DailyClose {
  id: string;
  date: string;
  openingFloat: number; // integer cents
  cashSales: number; // integer cents
  cashExpenses: number; // integer cents
  expectedCash: number; // integer cents
  countedCash: number; // integer cents
  variance: number; // countedCash - expectedCash (integer cents)
  note?: string;
  createdAt: number;
}

export interface ExpenseDraft {
  items?: PurchaseItem[];
  adjustment?: number;
  amount: number;
  currency: Currency;
  category: Category;
  merchant: string;
  note: string;
  date: string;
  accountId?: AccountId;
  expenseType?: ExpenseType;
  gstAmount?: number;
  gstIncluded?: boolean;
  status?: PaymentStatus;
  affectsStock?: boolean;
}

export interface Expense extends ExpenseDraft {
  id: string;
  createdAt: number;
  updatedAt: number;
  originalUSD?: { amount: number; rate: number; date: string };
}

export type Unit = "each" | "kg" | "g" | "lb" | "oz" | "L" | "ml" | "m" | "cm";

export interface Product {
  id: string;
  title: string;
  aliases: string[];
  unit: Unit;
  sku?: string;
  category?: string;
  sellingPrice?: number; // integer cents
  defaultCost?: number; // integer cents
  trackStock?: boolean;
  stockQuantity?: number;
  reorderLevel?: number;
  preferredSupplierId?: string;
}

export interface PurchaseItem {
  productId?: string;
  unit?: Unit;
  size?: number;
  discount?: number;
  id: string;
  title: string;
  unitPrice: number;
  quantity: number;
}

export interface SavedItem {
  id: string;
  title: string;
  unitPrice: number;
  currency: Currency;
}

export interface Shop {
  id: string;
  name: string;
  items: SavedItem[];
  phone?: string;
  email?: string;
  notes?: string;
}

export interface MonthlyLimit {
  month: string;
  currency: Currency;
  amount: number;
}

export interface AppData {
  version: 5;
  profile?: WorkspaceProfile;
  accountsList?: WorkspaceAccount[];
  products: Product[];
  weeklyLimit: number;
  categoryLimits?: CategoryLimit[];
  expenses: Expense[];
  shops: Shop[];
  limits: MonthlyLimit[];
  customCategories?: CategoryDefinition[];
  accounts?: FinancialAccounts;
  salary?: SalaryConfig;
  frequentPayments?: FrequentPayment[];
  savingsRecords?: SavingsRecord[];
  incomes?: IncomeEntry[];
  goals?: GoalBucket[];
  allocationPlan?: AllocationPlan;
  sales?: SaleEntry[];
  stockMovements?: StockMovement[];
  dailyCloses?: DailyClose[];
}

export interface ItemInput {
  productId?: string;
  unit?: Unit;
  size?: string;
  discount?: string;
  id: string;
  title: string;
  price: string;
  quantity: string;
}
