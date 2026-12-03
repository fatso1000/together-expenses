/**
 * App mode isolation (`personal` vs `business`): navigation items, allowed routes,
 * terminology keys, business category definitions, and starter business presets.
 *
 * Connected to:
 * - Consumed by `src/stores/expenses.ts` (`modeConfig`), `src/router/index.ts` (route guards),
 *   `src/App.vue` (sidebar & mobile dock), and `src/composables/useOnboardingSetup.ts`.
 * - Protected by `tests/settings-navigation.test.ts` and `tests/modes-and-regions.test.ts`.
 */
import type {
  AppMode,
  BusinessType,
  CategoryDefinition,
  Product,
} from "@/lib/types";
import {
  defaultCategories,
  businessDefaultCategories,
  businessSaleCategories,
} from "@/lib/types";

export interface ModeNavItem {
  path: string;
  labelKey: string;
  iconName:
    | "LayoutDashboard"
    | "Receipt"
    | "ChartNoAxesCombined"
    | "Sparkles"
    | "Scale"
    | "Store"
    | "Target"
    | "BadgeDollarSign"
    | "Package"
    | "Truck"
    | "Wallet"
    | "Tags"
    | "CalendarClock"
    | "Bot"
    | "Database"
    | "Settings"
    | "Building2"
    | "CreditCard"
    | "Users"
    | "BookOpen"
    | "Shield";
}

export interface BusinessTypePreset {
  id: BusinessType;
  labelKey: string;
  descKey: string;
  defaultSaleCategory: string;
  starterProducts: Array<Omit<Product, "id" | "aliases">>;
}

export const businessCategoryDefinitions: CategoryDefinition[] = [
  { id: "biz-stock", name: "Stock & Inventory", icon: "Package", color: "#38e2ab", isDefault: true },
  { id: "biz-packaging", name: "Packaging", icon: "ShoppingBag", color: "#6b8caf", isDefault: true },
  { id: "biz-rent", name: "Rent & Lease", icon: "House", color: "#547d61", isDefault: true },
  { id: "biz-utilities", name: "Power & Utilities", icon: "Zap", color: "#b49c4c", isDefault: true },
  { id: "biz-staff", name: "Staff & Wages", icon: "Users", color: "#2980b9", isDefault: true },
  { id: "biz-marketing", name: "Marketing", icon: "Megaphone", color: "#e84393", isDefault: true },
  { id: "biz-fees", name: "EFTPOS & Bank Fees", icon: "CreditCard", color: "#8b7ba9", isDefault: true },
  { id: "biz-vehicle", name: "Vehicle & Delivery", icon: "Fuel", color: "#d35400", isDefault: true },
  { id: "biz-insurance", name: "ACC & Insurance", icon: "ShieldCheck", color: "#298d85", isDefault: true },
  { id: "biz-equipment", name: "Equipment & Repairs", icon: "Wrench", color: "#b18b60", isDefault: true },
  { id: "biz-software", name: "Software & Subscriptions", icon: "Tv", color: "#8e44ad", isDefault: true },
  { id: "biz-professional", name: "Professional Fees", icon: "Landmark", color: "#75974e", isDefault: true },
  { id: "biz-other", name: "Other", icon: "Ellipsis", color: "#718469", isDefault: true },
];

export const BUSINESS_TYPE_PRESETS: readonly BusinessTypePreset[] = [
  {
    id: "cafe",
    labelKey: "business.types.cafe",
    descKey: "business.types.cafeDesc",
    defaultSaleCategory: "Food & Beverage",
    starterProducts: [
      {
        title: "Flat White",
        unit: "each",
        category: "Food & Beverage",
        sellingPrice: 580,
        defaultCost: 145,
        trackStock: false,
      },
      {
        title: "Coffee Beans 1kg",
        unit: "kg",
        category: "Stock & Inventory",
        sellingPrice: 4800,
        defaultCost: 2600,
        trackStock: true,
        stockQuantity: 12,
        reorderLevel: 4,
      },
      {
        title: "Oat Milk 1L",
        unit: "L",
        category: "Stock & Inventory",
        sellingPrice: 650,
        defaultCost: 390,
        trackStock: true,
        stockQuantity: 18,
        reorderLevel: 8,
      },
    ],
  },
  {
    id: "retail",
    labelKey: "business.types.retail",
    descKey: "business.types.retailDesc",
    defaultSaleCategory: "Retail Goods",
    starterProducts: [
      {
        title: "Standard Item",
        unit: "each",
        category: "Retail Goods",
        sellingPrice: 2500,
        defaultCost: 1100,
        trackStock: true,
        stockQuantity: 20,
        reorderLevel: 5,
      },
      {
        title: "Gift Box",
        unit: "each",
        category: "Retail Goods",
        sellingPrice: 4900,
        defaultCost: 2100,
        trackStock: true,
        stockQuantity: 10,
        reorderLevel: 3,
      },
    ],
  },
  {
    id: "services",
    labelKey: "business.types.services",
    descKey: "business.types.servicesDesc",
    defaultSaleCategory: "Services",
    starterProducts: [
      {
        title: "Standard Appointment",
        unit: "each",
        category: "Services",
        sellingPrice: 8500,
        defaultCost: 1200,
        trackStock: false,
      },
      {
        title: "Retail Care Bottle",
        unit: "each",
        category: "Retail Goods",
        sellingPrice: 3800,
        defaultCost: 1800,
        trackStock: true,
        stockQuantity: 14,
        reorderLevel: 4,
      },
    ],
  },
  {
    id: "trades",
    labelKey: "business.types.trades",
    descKey: "business.types.tradesDesc",
    defaultSaleCategory: "Services",
    starterProducts: [
      {
        title: "Call-Out & Labour (hr)",
        unit: "each",
        category: "Services",
        sellingPrice: 11500,
        defaultCost: 0,
        trackStock: false,
      },
      {
        title: "Standard Parts Kit",
        unit: "each",
        category: "Stock & Inventory",
        sellingPrice: 6500,
        defaultCost: 3200,
        trackStock: true,
        stockQuantity: 8,
        reorderLevel: 3,
      },
    ],
  },
  {
    id: "custom",
    labelKey: "business.types.custom",
    descKey: "business.types.customDesc",
    defaultSaleCategory: "Counter Sales",
    starterProducts: [],
  },
] as const;

export interface ModeConfig {
  mode: AppMode;
  brandKey: string;
  primaryCtaKey: string;
  showUsdDisplayToggle: boolean;
  showWeeklyLimit: boolean;
  showShelfPriceCamera: boolean;
  defaultExpenseCategories: readonly string[];
  saleCategories: readonly string[];
  primaryNav: readonly ModeNavItem[];
  mobileDock: readonly ModeNavItem[];
  settingsNav: readonly ModeNavItem[];
  allowedRoutes: readonly string[];
  terminology: {
    merchantLabelKey: string;
    shopsNavKey: string;
    productsNavKey: string;
    frequentNavKey: string;
    accountsNavKey: string;
    reportsNavKey: string;
    aiChatNavKey: string;
  };
}

// Personal and Business modes expose disjoint navigation and route sets so personal
// budgeting views never leak into a shop workspace and vice versa.
export const MODE_CONFIG: Record<AppMode, ModeConfig> = {
  personal: {
    mode: "personal",
    brandKey: "nav.brand",
    primaryCtaKey: "common.addExpense",
    showUsdDisplayToggle: true,
    showWeeklyLimit: true,
    showShelfPriceCamera: true,
    defaultExpenseCategories: defaultCategories,
    saleCategories: [],
    primaryNav: [
      { path: "/", labelKey: "nav.overview", iconName: "LayoutDashboard" },
      { path: "/expenses", labelKey: "nav.expenses", iconName: "Receipt" },
      { path: "/plan", labelKey: "nav.moneyPlan", iconName: "Target" },
      { path: "/reports", labelKey: "nav.reports", iconName: "ChartNoAxesCombined" },
      { path: "/chat", labelKey: "nav.aiChat", iconName: "Sparkles" },
      { path: "/products", labelKey: "nav.products", iconName: "Scale" },
      { path: "/shops", labelKey: "nav.shops", iconName: "Store" },
    ],
    mobileDock: [
      { path: "/", labelKey: "nav.overview", iconName: "LayoutDashboard" },
      { path: "/expenses", labelKey: "nav.expenses", iconName: "Receipt" },
      { path: "/plan", labelKey: "nav.moneyPlan", iconName: "Target" },
      { path: "/reports", labelKey: "nav.reports", iconName: "ChartNoAxesCombined" },
      { path: "/settings", labelKey: "nav.settingsGroup", iconName: "Settings" },
    ],
    settingsNav: [
      { path: "/settings/accounts", labelKey: "nav.settingsAccounts", iconName: "Wallet" },
      { path: "/settings/categories", labelKey: "nav.settingsCategories", iconName: "Tags" },
      { path: "/settings/frequent", labelKey: "nav.settingsFrequent", iconName: "CalendarClock" },
      { path: "/settings/ai", labelKey: "nav.settingsAi", iconName: "Bot" },
      { path: "/settings/data", labelKey: "nav.settingsData", iconName: "Database" },
    ],
    allowedRoutes: [
      "/",
      "/onboarding",
      "/expenses",
      "/plan",
      "/reports",
      "/chat",
      "/products",
      "/shops",
      "/docs",
      "/settings",
      "/settings/accounts",
      "/settings/categories",
      "/settings/frequent",
      "/settings/ai",
      "/settings/data",
    ],
    terminology: {
      merchantLabelKey: "expenses.shop",
      shopsNavKey: "nav.shops",
      productsNavKey: "nav.products",
      frequentNavKey: "nav.settingsFrequent",
      accountsNavKey: "nav.settingsAccounts",
      reportsNavKey: "nav.reports",
      aiChatNavKey: "nav.aiChat",
    },
  },
  business: {
    mode: "business",
    brandKey: "business.brand",
    primaryCtaKey: "business.recordSale",
    showUsdDisplayToggle: false,
    showWeeklyLimit: false,
    showShelfPriceCamera: false,
    defaultExpenseCategories: businessDefaultCategories,
    saleCategories: businessSaleCategories,
    primaryNav: [
      { path: "/", labelKey: "business.nav.overview", iconName: "LayoutDashboard" },
      { path: "/sales", labelKey: "business.nav.sales", iconName: "BadgeDollarSign" },
      { path: "/expenses", labelKey: "business.nav.expenses", iconName: "Receipt" },
      { path: "/products", labelKey: "business.nav.inventory", iconName: "Package" },
      { path: "/shops", labelKey: "business.nav.suppliers", iconName: "Truck" },
      { path: "/reports", labelKey: "business.nav.reports", iconName: "ChartNoAxesCombined" },
      { path: "/chat", labelKey: "business.nav.advisor", iconName: "Sparkles" },
    ],
    mobileDock: [
      { path: "/", labelKey: "business.nav.overview", iconName: "LayoutDashboard" },
      { path: "/sales", labelKey: "business.nav.sales", iconName: "BadgeDollarSign" },
      { path: "/expenses", labelKey: "business.nav.expenses", iconName: "Receipt" },
      { path: "/products", labelKey: "business.nav.inventory", iconName: "Package" },
      { path: "/settings", labelKey: "nav.settingsGroup", iconName: "Settings" },
    ],
    settingsNav: [
      { path: "/settings/accounts", labelKey: "business.nav.businessSetup", iconName: "Building2" },
      { path: "/settings/categories", labelKey: "nav.settingsCategories", iconName: "Tags" },
      { path: "/settings/frequent", labelKey: "business.nav.fixedOverhead", iconName: "CalendarClock" },
      { path: "/settings/team", labelKey: "nav.settingsTeam", iconName: "Users" },
      { path: "/settings/billing", labelKey: "nav.settingsBilling", iconName: "CreditCard" },
      { path: "/settings/ai", labelKey: "nav.settingsAi", iconName: "Bot" },
      { path: "/settings/data", labelKey: "nav.settingsData", iconName: "Database" },
    ],
    allowedRoutes: [
      "/",
      "/onboarding",
      "/sales",
      "/expenses",
      "/products",
      "/shops",
      "/reports",
      "/chat",
      "/docs",
      "/settings",
      "/settings/accounts",
      "/settings/categories",
      "/settings/frequent",
      "/settings/team",
      "/settings/billing",
      "/settings/ai",
      "/settings/data",
    ],
    terminology: {
      merchantLabelKey: "business.supplier",
      shopsNavKey: "business.nav.suppliers",
      productsNavKey: "business.nav.inventory",
      frequentNavKey: "business.nav.fixedOverhead",
      accountsNavKey: "business.nav.businessSetup",
      reportsNavKey: "business.nav.reports",
      aiChatNavKey: "business.nav.advisor",
    },
  },
};

export function getModeConfig(mode: AppMode): ModeConfig {
  return MODE_CONFIG[mode] ?? MODE_CONFIG.personal;
}

export function normalizeRoutePath(path: string): string {
  if (!path) return "/";
  const trimmed = path.trim();
  if (trimmed.length > 1) {
    return trimmed.replace(/\/+$/, "") || "/";
  }
  return trimmed;
}

export function isRouteAllowedInMode(path: string, mode: AppMode): boolean {
  const config = getModeConfig(mode);
  return config.allowedRoutes.includes(normalizeRoutePath(path));
}

export function getBusinessTypePreset(type?: BusinessType): BusinessTypePreset {
  return (
    BUSINESS_TYPE_PRESETS.find((preset) => preset.id === type) ??
    BUSINESS_TYPE_PRESETS[0]
  );
}
