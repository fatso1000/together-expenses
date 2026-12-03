/**
 * Regional tax, currency, locale, and financial-year presets (NZ launch default).
 *
 * Connected to:
 * - Used by `src/lib/storage.ts` (`defaultProfile`), `src/lib/types.ts` (`RegionCode`),
 *   and onboarding/settings views for NZ 15% GST defaults.
 */
export type RegionCode = "NZ" | "AU" | "US" | "AR" | (string & {});

export interface RegionTaxConfig {
  label: string;
  defaultRatePercent: number;
  defaultInclusive: boolean;
  filingPeriodsMonths: readonly number[];
}

export interface RegionPreset {
  code: RegionCode;
  name: string;
  currency: string;
  currencySymbol: string;
  locale: string;
  secondaryDisplayCurrencies: readonly string[];
  tax: RegionTaxConfig;
  financialYearStartMonth: number; // 1-12 (4 = April for New Zealand)
  enabled: boolean;
}

export const DEFAULT_REGION_CODE: RegionCode = "NZ";

export const REGION_PRESETS: readonly RegionPreset[] = [
  {
    code: "NZ",
    name: "New Zealand",
    currency: "NZD",
    currencySymbol: "$",
    locale: "en-NZ",
    secondaryDisplayCurrencies: ["USD"],
    tax: {
      label: "GST",
      defaultRatePercent: 15,
      defaultInclusive: true,
      filingPeriodsMonths: [2, 6],
    },
    financialYearStartMonth: 4,
    enabled: true,
  },
  // Template entries reserved for future market expansion (kept disabled for NZ launch)
  {
    code: "AU",
    name: "Australia",
    currency: "AUD",
    currencySymbol: "$",
    locale: "en-AU",
    secondaryDisplayCurrencies: ["USD", "NZD"],
    tax: {
      label: "GST",
      defaultRatePercent: 10,
      defaultInclusive: true,
      filingPeriodsMonths: [3, 12],
    },
    financialYearStartMonth: 7,
    enabled: false,
  },
  {
    code: "US",
    name: "United States",
    currency: "USD",
    currencySymbol: "$",
    locale: "en-US",
    secondaryDisplayCurrencies: ["NZD"],
    tax: {
      label: "Sales Tax",
      defaultRatePercent: 0,
      defaultInclusive: false,
      filingPeriodsMonths: [3, 12],
    },
    financialYearStartMonth: 1,
    enabled: false,
  },
  {
    code: "AR",
    name: "Argentina",
    currency: "ARS",
    currencySymbol: "$",
    locale: "es-AR",
    secondaryDisplayCurrencies: ["USD"],
    tax: {
      label: "IVA",
      defaultRatePercent: 21,
      defaultInclusive: true,
      filingPeriodsMonths: [1],
    },
    financialYearStartMonth: 1,
    enabled: false,
  },
] as const;

export function getRegionPreset(code?: string): RegionPreset {
  if (code) {
    const match = REGION_PRESETS.find(
      (preset) => preset.code.toUpperCase() === code.toUpperCase() && preset.enabled,
    );
    if (match) return match;
  }
  return REGION_PRESETS[0];
}

export function getActiveRegions(): RegionPreset[] {
  return REGION_PRESETS.filter((preset) => preset.enabled);
}

export function getAllRegionTemplates(): readonly RegionPreset[] {
  return REGION_PRESETS;
}
