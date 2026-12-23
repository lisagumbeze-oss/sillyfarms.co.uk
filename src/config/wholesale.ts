export interface WholesaleTier {
  readonly id: string;
  readonly label: string;
  readonly minQty: number;
  readonly maxQty: number | null;
  readonly discountPercent: number;
  readonly badge?: string;
}

export interface WholesaleConfig {
  readonly enabled: boolean;
  readonly moq: number;
  readonly tierCountingMode: 'perProduct' | 'perCategory' | 'wholeCart';
  readonly stackWithSaleOrBundles: boolean;
  readonly freeShippingMinUnits: number;
  readonly tiers: readonly WholesaleTier[];
  readonly excludedCategories: readonly string[];
  readonly excludedSlugs: readonly string[];
  readonly invoice: {
    readonly enabled: boolean;
    readonly prefix: string;
    readonly validDays: number;
    readonly paperSize: 'A4' | 'Letter';
    readonly sellerName: string;
    readonly sellerEmail: string;
    readonly sellerWebsite: string;
    readonly whatsappUrl: string;
    readonly terms: string;
  };
}

export const DEFAULT_WHOLESALE_CONFIG: WholesaleConfig = {
  enabled: true,
  moq: 6,
  tierCountingMode: 'wholeCart',
  stackWithSaleOrBundles: false,
  freeShippingMinUnits: 25,
  tiers: [
    { id: 'retail', label: 'Retail', minQty: 1, maxQty: 5, discountPercent: 0 },
    { id: 'bulk-1', label: 'Bulk 1', minQty: 6, maxQty: 11, discountPercent: 10 },
    { id: 'bulk-2', label: 'Bulk 2', minQty: 12, maxQty: 24, discountPercent: 15 },
    { id: 'bulk-3', label: 'Bulk 3', minQty: 25, maxQty: 49, discountPercent: 20, badge: 'Most popular' },
    { id: 'bulk-4', label: 'Bulk 4', minQty: 50, maxQty: 99, discountPercent: 25 },
    { id: 'bulk-5', label: 'Bulk 5', minQty: 100, maxQty: null, discountPercent: 30, badge: 'Best value' },
  ],
  excludedCategories: [],
  excludedSlugs: [],
  invoice: {
    enabled: true,
    prefix: 'PI',
    validDays: 7,
    paperSize: 'A4',
    sellerName: 'Silly Farms UK',
    sellerEmail: 'info@sillyfarms.co.uk',
    sellerWebsite: 'https://sillyfarms.co.uk',
    whatsappUrl: 'https://wa.me/447456046099',
    terms:
      'Proforma invoice valid for 7 days. Stock is subject to availability at checkout. This is a price quote and not a receipt or tax invoice.',
  },
};

export interface WholesaleProductRef {
  readonly slug?: string;
  readonly category?: string;
}

export function isWholesaleEligible(
  product?: WholesaleProductRef,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): boolean {
  if (!config.enabled) return false;
  if (!product) return true;
  if (product.slug && config.excludedSlugs.includes(product.slug)) return false;
  if (
    product.category &&
    config.excludedCategories.some(
      (c) => c.trim().toLowerCase() === product.category!.trim().toLowerCase()
    )
  ) {
    return false;
  }
  return true;
}

export function getTiers(
  product?: WholesaleProductRef,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): readonly WholesaleTier[] {
  if (!isWholesaleEligible(product, config)) {
    return [config.tiers[0]];
  }
  return config.tiers;
}

export function getActiveTierForQuantity(
  totalQty: number,
  product?: WholesaleProductRef,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): WholesaleTier {
  const tiers = getTiers(product, config);
  const safeQty = Math.max(0, Math.floor(totalQty));
  let matched = tiers[0];
  for (const tier of tiers) {
    if (safeQty >= tier.minQty && (tier.maxQty === null || safeQty <= tier.maxQty)) {
      matched = tier;
      break;
    }
  }
  return matched;
}

export function getUnitPriceMinorUnits(
  basePriceMinorUnits: number,
  totalQty: number,
  product?: WholesaleProductRef,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): number {
  const base = Math.max(0, Math.round(basePriceMinorUnits));
  if (base === 0) return 0;
  const tier = getActiveTierForQuantity(totalQty, product, config);
  if (tier.discountPercent <= 0) return base;
  return Math.max(1, Math.round((base * (100 - tier.discountPercent)) / 100));
}

export function getNextTier(
  totalQty: number,
  product?: WholesaleProductRef,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): {
  readonly nextTier: WholesaleTier;
  readonly unitsNeeded: number;
  readonly additionalDiscountPercent: number;
} | null {
  const tiers = getTiers(product, config);
  const safeQty = Math.max(0, Math.floor(totalQty));
  const current = getActiveTierForQuantity(safeQty, product, config);
  const next = tiers.find((t) => t.minQty > safeQty);
  if (!next) return null;
  return {
    nextTier: next,
    unitsNeeded: next.minQty - safeQty,
    additionalDiscountPercent: next.discountPercent - current.discountPercent,
  };
}

export function getLineTotalMinorUnits(
  basePriceMinorUnits: number,
  lineQty: number,
  totalQtyForTier: number,
  product?: WholesaleProductRef,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): number {
  const unit = getUnitPriceMinorUnits(basePriceMinorUnits, totalQtyForTier, product, config);
  return unit * Math.max(0, Math.floor(lineQty));
}

export interface WholesaleBasketLineInput {
  readonly productId: string;
  readonly productSlug: string;
  readonly productName: string;
  readonly category: string;
  readonly variantId: string;
  readonly variantTitle: string;
  readonly sku: string;
  readonly basePriceMinorUnits: number;
  readonly quantity: number;
}

export interface WholesaleBasketLineResult extends WholesaleBasketLineInput {
  readonly tier: WholesaleTier;
  readonly unitPriceMinorUnits: number;
  readonly lineRetailMinorUnits: number;
  readonly lineTotalMinorUnits: number;
  readonly lineSavingsMinorUnits: number;
}

export interface WholesaleBasketSummary {
  readonly lines: readonly WholesaleBasketLineResult[];
  readonly totalUnits: number;
  readonly eligibleUnits: number;
  readonly meetsMoq: boolean;
  readonly activeTier: WholesaleTier;
  readonly nextTierNudge: ReturnType<typeof getNextTier>;
  readonly retailSubtotalMinorUnits: number;
  readonly wholesaleSubtotalMinorUnits: number;
  readonly totalSavingsMinorUnits: number;
  readonly topDiscountPercent: number;
}

export function calculateWholesaleBasketSummary(
  inputs: readonly WholesaleBasketLineInput[],
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): WholesaleBasketSummary {
  const validInputs = inputs.filter((i) => i.quantity > 0 && i.basePriceMinorUnits > 0);
  const totalUnits = validInputs.reduce((acc, i) => acc + Math.floor(i.quantity), 0);

  const eligibleUnits = validInputs
    .filter((i) => isWholesaleEligible({ slug: i.productSlug, category: i.category }, config))
    .reduce((acc, i) => acc + Math.floor(i.quantity), 0);

  const categoryCounts = new Map<string, number>();
  for (const item of validInputs) {
    const key = item.category.trim().toLowerCase();
    categoryCounts.set(key, (categoryCounts.get(key) ?? 0) + Math.floor(item.quantity));
  }

  const lines: WholesaleBasketLineResult[] = validInputs.map((item) => {
    const ref: WholesaleProductRef = { slug: item.productSlug, category: item.category };
    const qtyForTier =
      config.tierCountingMode === 'perProduct'
        ? item.quantity
        : config.tierCountingMode === 'perCategory'
        ? categoryCounts.get(item.category.trim().toLowerCase()) ?? item.quantity
        : eligibleUnits;

    const tier = getActiveTierForQuantity(qtyForTier, ref, config);
    const unitPriceMinorUnits = getUnitPriceMinorUnits(
      item.basePriceMinorUnits,
      qtyForTier,
      ref,
      config
    );
    const qty = Math.floor(item.quantity);
    const lineRetailMinorUnits = item.basePriceMinorUnits * qty;
    const lineTotalMinorUnits = unitPriceMinorUnits * qty;
    const lineSavingsMinorUnits = Math.max(0, lineRetailMinorUnits - lineTotalMinorUnits);

    return {
      ...item,
      quantity: qty,
      tier,
      unitPriceMinorUnits,
      lineRetailMinorUnits,
      lineTotalMinorUnits,
      lineSavingsMinorUnits,
    };
  });

  const retailSubtotalMinorUnits = lines.reduce((s, l) => s + l.lineRetailMinorUnits, 0);
  const wholesaleSubtotalMinorUnits = lines.reduce((s, l) => s + l.lineTotalMinorUnits, 0);
  const totalSavingsMinorUnits = Math.max(0, retailSubtotalMinorUnits - wholesaleSubtotalMinorUnits);
  const activeTier = getActiveTierForQuantity(eligibleUnits, undefined, config);
  const nextTierNudge = getNextTier(eligibleUnits, undefined, config);
  const topDiscountPercent = Math.max(...config.tiers.map((t) => t.discountPercent));

  return {
    lines,
    totalUnits,
    eligibleUnits,
    meetsMoq: eligibleUnits >= config.moq,
    activeTier,
    nextTierNudge,
    retailSubtotalMinorUnits,
    wholesaleSubtotalMinorUnits,
    totalSavingsMinorUnits,
    topDiscountPercent,
  };
}
