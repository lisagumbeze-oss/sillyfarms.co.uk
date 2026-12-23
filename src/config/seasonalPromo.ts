export interface SeasonalPromoTier {
  readonly minSpendMinorUnits: number;
  readonly discountMinorUnits: number;
  readonly label: string;
}

export interface SeasonalPromoConfig {
  readonly enabled: boolean;
  readonly id: string;
  readonly slug: string;
  readonly occasion: string;
  readonly title: string;
  readonly badgeText: string;
  readonly headline: string;
  readonly subheadline: string;
  readonly announcementText: string;
  readonly ctaLabel: string;
  readonly startIso: string;
  readonly endIso: string;
  readonly tiers: readonly SeasonalPromoTier[];
  readonly stackingRule: 'best_of_non_stacking';
  readonly terms: readonly string[];
}

export const DEFAULT_SEASONAL_PROMO: SeasonalPromoConfig = {
  enabled: true,
  id: 'winter-new-year-2026',
  slug: '/deals',
  occasion: 'Winter & New Year',
  title: 'Winter & New Year Spend & Save',
  badgeText: 'Winter Offer',
  headline: 'Save up to £35 on Winter & New Year Orders',
  subheadline:
    'Automatic savings across all mushroom chocolate bars, gummies, Silly Tabs & apparel — no code needed.',
  announcementText: 'Winter & New Year Sale: Save £15 on £150+ · Save £35 on £250+',
  ctaLabel: 'Shop Winter Deals',
  startIso: '2026-12-23T00:00:00Z',
  endIso: '2027-01-03T23:59:59Z',
  tiers: [
    { minSpendMinorUnits: 15000, discountMinorUnits: 1500, label: 'Spend £150+, Save £15' },
    { minSpendMinorUnits: 25000, discountMinorUnits: 3500, label: 'Spend £250+, Save £35' },
  ],
  stackingRule: 'best_of_non_stacking',
  terms: [
    'Valid 23 December 2026 – 3 January 2027 (23:59 GMT) on sillyfarms.co.uk.',
    'Spend £150+ to save £15, or spend £250+ to save £35 automatically at checkout.',
    'Uses best-of discount logic: does not stack on top of Mix & Match Bundles or Wholesale tiers.',
    'Combines with 5% instant Crypto discount and Free UK Tracked Priority Shipping on £300+.',
  ],
};

export function isSeasonalPromoActive(
  config: SeasonalPromoConfig = DEFAULT_SEASONAL_PROMO,
  now: Date = new Date()
): boolean {
  if (!config.enabled) return false;
  const startMs = Date.parse(config.startIso);
  const endMs = Date.parse(config.endIso);
  const nowMs = now.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  return nowMs >= startMs && nowMs <= endMs;
}

export function calculateSeasonalPromoDiscount(
  subtotalMinorUnits: number,
  config: SeasonalPromoConfig = DEFAULT_SEASONAL_PROMO,
  now: Date = new Date()
): {
  readonly active: boolean;
  readonly discountMinorUnits: number;
  readonly appliedTier: SeasonalPromoTier | null;
  readonly nextTier: SeasonalPromoTier | null;
  readonly shortfallToNextMinorUnits: number;
} {
  const active = isSeasonalPromoActive(config, now);
  if (!active || subtotalMinorUnits <= 0) {
    return {
      active,
      discountMinorUnits: 0,
      appliedTier: null,
      nextTier: active ? config.tiers[0] ?? null : null,
      shortfallToNextMinorUnits: active && config.tiers[0] ? Math.max(0, config.tiers[0].minSpendMinorUnits - subtotalMinorUnits) : 0,
    };
  }

  const sortedAsc = [...config.tiers].sort((a, b) => a.minSpendMinorUnits - b.minSpendMinorUnits);
  let appliedTier: SeasonalPromoTier | null = null;
  for (const tier of sortedAsc) {
    if (subtotalMinorUnits >= tier.minSpendMinorUnits) {
      appliedTier = tier;
    }
  }

  const nextTier = sortedAsc.find((t) => subtotalMinorUnits < t.minSpendMinorUnits) ?? null;
  const shortfallToNextMinorUnits = nextTier
    ? Math.max(0, nextTier.minSpendMinorUnits - subtotalMinorUnits)
    : 0;

  return {
    active: true,
    discountMinorUnits: appliedTier ? appliedTier.discountMinorUnits : 0,
    appliedTier,
    nextTier,
    shortfallToNextMinorUnits,
  };
}
