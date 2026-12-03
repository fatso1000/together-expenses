/**
 * Starter templates for recurring personal bills, business fixed overhead, and business
 * accounts, plus mode-aware account dropdown/label resolvers.
 *
 * Connected to:
 * - Used by `SettingsFrequentView.vue`, `SettingsAccountsView.vue`, `ExpenseForm.vue`,
 *   and `OnboardingView.vue` / `useOnboardingSetup.ts`.
 */
import type {
  AccountId,
  AccountKind,
  Category,
  PaymentFrequency,
  WorkspaceAccount,
} from "@/lib/types";

export interface FrequentTemplatePreset {
  id: string;
  nameKey: string;
  defaultName: string;
  frequency: PaymentFrequency;
  category: Category;
}

export interface BusinessAccountPreset {
  id: string;
  nameKey: string;
  defaultName: string;
  kind: AccountKind;
}

export const PERSONAL_FREQUENT_TEMPLATES: readonly FrequentTemplatePreset[] = [
  { id: "rent", nameKey: "frequent.presets.personal.rent", defaultName: "Rent", frequency: "weekly", category: "Rent" },
  { id: "electricity", nameKey: "frequent.presets.personal.electricity", defaultName: "Electricity", frequency: "monthly", category: "Bills" },
  { id: "internet", nameKey: "frequent.presets.personal.internet", defaultName: "Internet", frequency: "monthly", category: "Bills" },
  { id: "mobile", nameKey: "frequent.presets.personal.mobile", defaultName: "Mobile Plan", frequency: "monthly", category: "Bills" },
  { id: "insurance", nameKey: "frequent.presets.personal.insurance", defaultName: "Insurance", frequency: "monthly", category: "Bills" },
];

export const BUSINESS_OVERHEAD_TEMPLATES: readonly FrequentTemplatePreset[] = [
  { id: "lease", nameKey: "frequent.presets.business.lease", defaultName: "Commercial Lease / Rent", frequency: "monthly", category: "Rent & Lease" },
  { id: "power", nameKey: "frequent.presets.business.power", defaultName: "Power & Gas Utilities", frequency: "monthly", category: "Power & Utilities" },
  { id: "payroll", nameKey: "frequent.presets.business.payroll", defaultName: "Staff Wages & Payroll", frequency: "fortnightly", category: "Staff & Wages" },
  { id: "eftpos", nameKey: "frequent.presets.business.eftpos", defaultName: "EFTPOS & Terminal Rental", frequency: "monthly", category: "EFTPOS & Bank Fees" },
  { id: "insurance", nameKey: "frequent.presets.business.insurance", defaultName: "Business Insurance & ACC", frequency: "monthly", category: "ACC & Insurance" },
  { id: "accounting", nameKey: "frequent.presets.business.accounting", defaultName: "Accounting & Bookkeeping", frequency: "monthly", category: "Professional Fees" },
  { id: "software", nameKey: "frequent.presets.business.software", defaultName: "POS & Software Subscriptions", frequency: "monthly", category: "Software & Subscriptions" },
  { id: "supplier", nameKey: "frequent.presets.business.supplier", defaultName: "Supplier Retainer / Standing Order", frequency: "weekly", category: "Stock & Inventory" },
];

export const BUSINESS_ACCOUNT_PRESETS: readonly BusinessAccountPreset[] = [
  { id: "biz-operating", nameKey: "business.accounts.presets.operatingBank", defaultName: "Business Operating Bank", kind: "bank" },
  { id: "cash-register", nameKey: "business.accounts.presets.cashRegister", defaultName: "Cash Till / Register", kind: "cash" },
  { id: "merchant-settlement", nameKey: "business.accounts.presets.merchantSettlement", defaultName: "EFTPOS / Merchant Settlement", kind: "digital" },
  { id: "biz-card", nameKey: "business.accounts.presets.businessCard", defaultName: "Business Credit Card", kind: "digital" },
  { id: "petty-cash", nameKey: "business.accounts.presets.pettyCash", defaultName: "Petty Cash Box", kind: "cash" },
  { id: "tax-reserve", nameKey: "business.accounts.presets.gstReserve", defaultName: "GST & Tax Reserve Account", kind: "bank" },
];

export interface AccountSelectOption {
  value: AccountId;
  label: string;
  kind?: AccountKind;
}

export function resolveAccountOptionsForMode(
  isBusinessMode: boolean,
  activeAccounts: readonly WorkspaceAccount[],
  translate: (key: string) => string,
): AccountSelectOption[] {
  if (isBusinessMode) {
    if (activeAccounts.length > 0) {
      return activeAccounts.map((acc) => ({
        value: acc.id,
        label: acc.name,
        kind: acc.kind,
      }));
    }
    return [
      { value: "biz-bank", label: translate("business.accounts.businessBank"), kind: "bank" },
      { value: "cash-till", label: translate("business.accounts.cashTill"), kind: "cash" },
      { value: "eftpos", label: translate("business.accounts.eftposOnline"), kind: "digital" },
    ];
  }
  return [
    { value: "global", label: translate("accounts.globalEveryday"), kind: "spending" },
    { value: "nz", label: translate("accounts.nzSavings"), kind: "savings" },
  ];
}

export function defaultAccountIdForMode(
  isBusinessMode: boolean,
  activeAccounts: readonly WorkspaceAccount[],
): AccountId {
  if (!isBusinessMode) return "global";
  const bank = activeAccounts.find((acc) => acc.kind === "bank");
  return bank?.id ?? activeAccounts[0]?.id ?? "biz-bank";
}

export function resolveAccountLabel(
  accountId: AccountId | undefined,
  isBusinessMode: boolean,
  accountsList: readonly WorkspaceAccount[],
  translate: (key: string) => string,
): string {
  if (isBusinessMode) {
    const match = accountsList.find((acc) => acc.id === accountId);
    if (match) return match.name;
    if (accountId === "cash-till") return translate("business.accounts.cashTill");
    if (accountId === "eftpos") return translate("business.accounts.eftposOnline");
    return translate("business.accounts.businessBank");
  }
  return accountId === "nz"
    ? translate("accounts.nzShort")
    : translate("accounts.globalShort");
}
