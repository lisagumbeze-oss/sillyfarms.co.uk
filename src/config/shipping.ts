export type ShippingZoneId = 'UK' | 'EU' | 'INTL';

export interface ShippingOptionInfo {
  readonly zone: ShippingZoneId;
  readonly title: string;
  readonly description: string;
  readonly baseMinorUnits: number;
  readonly effectiveMinorUnits: number;
  readonly isFree: boolean;
}

export const FREE_UK_SHIPPING_THRESHOLD_MINOR = 30000; // £300.00
export const UK_SHIPPING_MINOR = 999; // £9.99
export const EU_SHIPPING_MINOR = 1999; // £19.99
export const INTERNATIONAL_SHIPPING_MINOR = 2999; // £29.99

export const EUROPEAN_COUNTRIES: readonly string[] = [
  'Austria',
  'Belgium',
  'Bulgaria',
  'Croatia',
  'Cyprus',
  'Czechia',
  'Denmark',
  'Estonia',
  'Finland',
  'France',
  'Germany',
  'Greece',
  'Hungary',
  'Ireland',
  'Italy',
  'Latvia',
  'Lithuania',
  'Luxembourg',
  'Malta',
  'Netherlands',
  'Norway',
  'Poland',
  'Portugal',
  'Romania',
  'Slovakia',
  'Slovenia',
  'Spain',
  'Sweden',
  'Switzerland',
];

export const INTERNATIONAL_COUNTRIES: readonly string[] = [
  'United States',
  'Canada',
  'Australia',
  'New Zealand',
  'Japan',
  'Singapore',
  'United Arab Emirates',
  'South Africa',
  'Rest of World',
];

export const CHECKOUT_COUNTRIES: readonly string[] = [
  'United Kingdom',
  ...EUROPEAN_COUNTRIES,
  ...INTERNATIONAL_COUNTRIES,
];

const EU_SET = new Set(EUROPEAN_COUNTRIES.map((c) => c.toLowerCase()));

export function resolveShippingOption(
  shippingCountry: string,
  afterDiscountSubtotalMinorUnits: number
): ShippingOptionInfo {
  const normalized = shippingCountry.trim().toLowerCase();
  if (!normalized || normalized === 'united kingdom' || normalized === 'uk' || normalized === 'gb') {
    const isFree = afterDiscountSubtotalMinorUnits >= FREE_UK_SHIPPING_THRESHOLD_MINOR;
    return {
      zone: 'UK',
      title: 'UK Shipping (Tracked Priority)',
      description:
        'Discreet tracked delivery across the United Kingdom (1–3 business days). Free on orders over £300.',
      baseMinorUnits: UK_SHIPPING_MINOR,
      effectiveMinorUnits: isFree ? 0 : UK_SHIPPING_MINOR,
      isFree,
    };
  }

  if (EU_SET.has(normalized)) {
    return {
      zone: 'EU',
      title: 'European Shipping (Tracked EU Delivery)',
      description: 'Discreet tracked courier delivery across Europe (3–7 business days).',
      baseMinorUnits: EU_SHIPPING_MINOR,
      effectiveMinorUnits: EU_SHIPPING_MINOR,
      isFree: false,
    };
  }

  return {
    zone: 'INTL',
    title: 'International Shipping (Worldwide Tracked)',
    description: 'Discreet worldwide tracked airmail delivery (5–12 business days).',
    baseMinorUnits: INTERNATIONAL_SHIPPING_MINOR,
    effectiveMinorUnits: INTERNATIONAL_SHIPPING_MINOR,
    isFree: false,
  };
}
