import { useEffect, useRef, useState } from 'react';
import type { TouchEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FlaskConical,
  Minus,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ContactChannelButtons } from '../components/contact/ContactChannelButtons.tsx';
import { useContactPageContext } from '../components/contact/ContactPageContext.tsx';
import { QuestionFaqSection } from '../components/seo/QuestionFaqSection.tsx';
import { QuickAnswer } from '../components/seo/QuickAnswer.tsx';
import { Accordion } from '../components/ui/Accordion.tsx';
import type { AccordionItem } from '../components/ui/Accordion.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Container } from '../components/ui/Container.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { MediaFrame } from '../components/ui/MediaFrame.tsx';
import { Skeleton } from '../components/ui/Skeleton.tsx';
import {
  DEFAULT_WHOLESALE_CONFIG,
  getTiers,
  getUnitPriceMinorUnits,
  isWholesaleEligible,
} from '../config/wholesale.ts';
import { REFERENCE_FLAVOR_META } from '../data/referenceContent.ts';
import { useCart } from '../features/cart/CartContext.tsx';
import { ProductCard } from '../features/catalogue/ProductCard.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { commerceProvider } from '../services/commerce/index.ts';
import type { CollectionWithCount } from '../types/collection.ts';
import type { PurchaseEligibilityResult } from '../types/order.ts';
import type { Product, StockStatus } from '../types/product.ts';
import { getComplianceLabel, getPublicationLabel } from '../utils/compliance.ts';
import { formatGBP, formatMinorGBP } from '../utils/currency.ts';

function formatStockStatusLabel(status: StockStatus): string {
  switch (status) {
    case 'IN_STOCK':
      return 'In Stock';
    case 'LOW_STOCK':
      return 'Low Stock';
    case 'PRE_ORDER':
      return 'Pre-Order';
    case 'OUT_OF_STOCK':
      return 'Out of Stock';
    case 'PREVIEW_UNAVAILABLE':
    default:
      return 'Preview Unavailable';
  }
}

function formatVariantPrice(variant: { price: number; priceMinorUnits?: number }): string {
  return typeof variant.priceMinorUnits === 'number' &&
    Number.isInteger(variant.priceMinorUnits)
    ? formatMinorGBP(variant.priceMinorUnits)
    : formatGBP(variant.price);
}

export function ProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const { addItem } = useCart();
  const { setActiveContext } = useContactPageContext();

  const [product, setProduct] = useState<Product | null>(null);
  const [collections, setCollections] = useState<readonly CollectionWithCount[]>([]);
  const [related, setRelated] = useState<readonly Product[]>([]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [eligibilityCheck, setEligibilityCheck] =
    useState<PurchaseEligibilityResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    commerceProvider.listCollections().then(setCollections).catch(() => {});
  }, []);

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);
    setLoadError(false);
    setEligibilityCheck(null);
    setSelectedImageIndex(0);
    setQuantity(1);

    commerceProvider
      .getProductBySlug(slug)
      .then(async (found) => {
        if (!mounted) return;
        setProduct(found);
        if (found) {
          setSelectedVariantId(found.variants[0]?.id ?? '');
          const relatedItems = await commerceProvider.getRelatedProducts(found, 3);
          if (mounted) {
            setRelated(relatedItems);
          }
        } else {
          setRelated([]);
        }
      })
      .catch(() => {
        if (mounted) {
          setProduct(null);
          setRelated([]);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [slug]);

  useDocumentMeta({
    title: product
      ? `${product.name}: Price & Delivery`
      : 'Listing Unavailable | Silly Farms UK',
    description:
      product?.shortSummary ??
      'Requested product is not currently published on Silly Farms UK.',
    canonicalPath: slug ? `/products/${slug}` : '/collections',
    ogType: 'product',
  });

  const selectedVariant =
    product?.variants.find((v) => v.id === selectedVariantId) ??
    product?.variants[0];

  // Keep the floating dock synced with the live product, variant, and quantity
  useEffect(() => {
    if (!product) {
      setActiveContext(null);
      return;
    }
    setActiveContext({
      linkParams: {
        productSlug: product.slug,
        variantId: selectedVariant?.id,
        quantity,
      },
      productId: product.id,
      productName: product.name,
      category: product.category,
      pageType: 'product',
      mobileBottomOffsetPx: 72,
    });
    return () => setActiveContext(null);
  }, [product, quantity, selectedVariant?.id, setActiveContext]);

  const handleRunEligibilityCheck = async () => {
    if (!product || !selectedVariant) return;
    const result = await commerceProvider.checkPurchaseEligibility(
      product.id,
      selectedVariant.id
    );
    setEligibilityCheck(result);
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.changedTouches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>, imageCount: number) => {
    if (touchStartX.current === null || imageCount <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = touchStartX.current - endX;
    if (Math.abs(delta) > 40) {
      setSelectedImageIndex((prev) =>
        delta > 0 ? (prev + 1) % imageCount : (prev - 1 + imageCount) % imageCount
      );
    }
    touchStartX.current = null;
  };

  if (loading) {
    return (
      <Container className="py-12">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <Skeleton className="aspect-[4/3] lg:col-span-7" />
          <div className="lg:col-span-5 space-y-4">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-10 w-4/5" />
            <Skeleton className="h-6 w-1/4" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      </Container>
    );
  }

  if (loadError) {
    return (
      <Container className="py-16">
        <EmptyState
          kicker="Catalogue Service Notice"
          icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
          title="Product Record Temporarily Unavailable"
          description="The storefront catalogue database is temporarily unavailable. No placeholder product record is displayed in place of live compliance data."
          action={
            <Button variant="outline" onClick={() => window.location.reload()}>
              Retry Request
            </Button>
          }
        />
      </Container>
    );
  }

  if (!product) {
    return (
      <Container className="py-16">
        <EmptyState
          kicker="Compliance & Publication Gate"
          icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
          title="Product Not Publicly Published"
          description="This listing either does not exist or has not completed compliance verification and publication approval. Unverified items are withheld from public product pages."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to="/collections"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-5 text-sm font-medium text-[var(--sf-text-inverse)] hover:bg-[var(--sf-accent-primary-hover)] transition-colors"
              >
                Browse Collections
              </Link>
              <Link
                to="/about#compliance"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-5 text-sm font-medium text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] transition-colors"
              >
                Read Verification Rules
              </Link>
            </div>
          }
        />
      </Container>
    );
  }

  const activeImage = product.images[selectedImageIndex] ?? product.images[0];
  const imageCount = product.images.length;
  const linkedCollections = product.collectionSlugs.map((colSlug) => {
    const matched = collections.find((c) => c.slug === colSlug);
    return {
      slug: colSlug,
      title:
        matched?.title ??
        colSlug
          .split('-')
          .map((part) => (part ? `${part[0].toUpperCase()}${part.slice(1)}` : ''))
          .join(' '),
    };
  });

  const hasIngredientDisclosures =
    product.ingredients.length > 0 ||
    product.allergens.declaredAllergens.length > 0 ||
    product.allergens.mayContain.length > 0;
  const hasNutritionSchedule = product.nutritionalInformation.applicable;

  const accordionItems: AccordionItem[] = [
    {
      id: 'description',
      title: 'Description & Overview',
      subtitle: 'Curated storefront product details',
      content: (
        <div className="space-y-3">
          <p className="whitespace-pre-line">{product.description}</p>
        </div>
      ),
    },
    {
      id: 'specifications',
      title: 'Verified Product Specifications',
      subtitle: 'Category, options, origin, and UK GBP listing metadata',
      content: (
        <dl className="grid grid-cols-1 gap-y-2.5 sm:grid-cols-2 text-xs">
          <div>
            <dt className="text-[var(--sf-text-muted)]">Category</dt>
            <dd className="font-medium text-[var(--sf-text-primary)]">{product.category}</dd>
          </div>
          <div>
            <dt className="text-[var(--sf-text-muted)]">Country of Origin</dt>
            <dd className="font-medium text-[var(--sf-text-primary)]">
              {product.supplier.countryOfOrigin ?? 'United Kingdom'}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--sf-text-muted)]">Available Options</dt>
            <dd className="font-medium text-[var(--sf-text-primary)]">
              {product.variants.map((v) => v.optionLabel).join(', ') || 'Standard'}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--sf-text-muted)]">Selected Reference</dt>
            <dd className="font-mono text-[var(--sf-text-primary)]">
              {selectedVariant && selectedVariant.sku && selectedVariant.sku !== 'UNASSIGNED'
                ? selectedVariant.sku
                : 'SKU unassigned'}
            </dd>
          </div>
          {linkedCollections.length > 0 ? (
            <div className="sm:col-span-2">
              <dt className="text-[var(--sf-text-muted)]">Assigned Collections</dt>
              <dd className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1 font-medium">
                {linkedCollections.map((col) => (
                  <Link
                    key={col.slug}
                    to={`/collections/${col.slug}`}
                    className="text-[var(--sf-accent-primary)] hover:underline"
                  >
                    {col.title}
                  </Link>
                ))}
              </dd>
            </div>
          ) : null}
        </dl>
      ),
    },
  ];

  if (hasIngredientDisclosures) {
    accordionItems.push({
      id: 'ingredients',
      title: 'Ingredients & Allergen Disclosures',
      subtitle: 'UK Food Information Regulations schedule',
      content: (
        <div className="space-y-3">
          {product.ingredients.length > 0 ? (
            <ul className="list-disc pl-5 space-y-1">
              {product.ingredients.map((item) => (
                <li key={item.name}>
                  <span className="font-medium text-[var(--sf-text-primary)]">
                    {item.name}
                  </span>
                  {item.percentage ? ` (${item.percentage})` : ''}
                  {item.origin ? ` — ${item.origin}` : ''}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-3 text-xs">
            <strong className="text-[var(--sf-text-primary)]">Allergens: </strong>
            <span>{product.allergens.statement}</span>
          </div>
        </div>
      ),
    });
  }

  if (hasNutritionSchedule) {
    accordionItems.push({
      id: 'nutrition',
      title: 'Nutritional Information',
      subtitle: product.nutritionalInformation.servingSize ?? 'Verified schedule',
      content: (
        <div className="space-y-2">
          <p>{product.nutritionalInformation.verificationNote}</p>
          {product.nutritionalInformation.energyKcal !== undefined ? (
            <dl className="grid grid-cols-2 gap-2 pt-2 text-xs">
              <dt className="text-[var(--sf-text-muted)]">Energy</dt>
              <dd className="font-mono text-[var(--sf-text-primary)]">
                {product.nutritionalInformation.energyKj ?? '—'} kJ /{' '}
                {product.nutritionalInformation.energyKcal} kcal
              </dd>
              <dt className="text-[var(--sf-text-muted)]">Protein</dt>
              <dd className="font-mono text-[var(--sf-text-primary)]">
                {product.nutritionalInformation.proteinGrams ?? '—'}g
              </dd>
            </dl>
          ) : null}
        </div>
      ),
    });
  }

  accordionItems.push({
    id: 'documentation',
    title: 'Verification & Provenance',
    subtitle: 'Publication review status and supporting records',
    content: (
      <div className="space-y-3 text-xs">
        <dl className="grid grid-cols-2 gap-y-2">
          <dt className="text-[var(--sf-text-muted)]">Source / Brand</dt>
          <dd className="font-medium text-[var(--sf-text-primary)]">
            {product.supplier.legalName ?? 'Silly Farms UK'}
          </dd>
          <dt className="text-[var(--sf-text-muted)]">Verification Status</dt>
          <dd className="font-medium text-[var(--sf-text-primary)]">
            {product.supplier.verificationStatus}
          </dd>
          <dt className="text-[var(--sf-text-muted)]">Publication Gate</dt>
          <dd className="font-medium text-[var(--sf-text-primary)]">
            {getComplianceLabel(product.compliance.reviewStatus)}
          </dd>
        </dl>
        {product.compliance.reviewerNotes ? (
          <p className="text-[var(--sf-text-muted)]">{product.compliance.reviewerNotes}</p>
        ) : null}
        {product.documentation.length > 0 ? (
          <ul className="space-y-1.5 border-t border-[var(--sf-border-hairline)] pt-2.5">
            {product.documentation.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between">
                <span>{doc.title}</span>
                <span className="font-mono text-[11px] text-[var(--sf-text-muted)]">
                  {doc.status}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    ),
  });

  const primaryLinkedCollection = linkedCollections[0];

  return (
    <div className="py-8 lg:py-12 pb-24 lg:pb-16">
      <Container className="space-y-14">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs text-[var(--sf-text-muted)]"
        >
          <Link to="/" className="hover:text-[var(--sf-text-primary)]">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <Link to="/collections" className="hover:text-[var(--sf-text-primary)]">
            Collections
          </Link>
          {primaryLinkedCollection ? (
            <>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <Link
                to={`/collections/${primaryLinkedCollection.slug}`}
                className="truncate hover:text-[var(--sf-text-primary)]"
              >
                {primaryLinkedCollection.title}
              </Link>
            </>
          ) : null}
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate font-medium text-[var(--sf-text-primary)]">
            {product.name}
          </span>
        </nav>

        {/* Main Gallery + Purchase Specification Grid */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Gallery (Left) */}
          <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
            <div
              onTouchStart={handleTouchStart}
              onTouchEnd={(e) => handleTouchEnd(e, imageCount)}
              className="relative overflow-hidden rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]"
            >
              <MediaFrame
                src={activeImage?.url ?? ''}
                alt={activeImage?.alt ?? product.name}
                aspectClassName="aspect-[4/3]"
                imgClassName="object-contain p-6"
                loading="eager"
              />

              {imageCount > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedImageIndex(
                        (prev) => (prev - 1 + imageCount) % imageCount
                      )
                    }
                    aria-label="Previous product image"
                    className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]/90 text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-surface)] cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedImageIndex((prev) => (prev + 1) % imageCount)
                    }
                    aria-label="Next product image"
                    className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]/90 text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-surface)] cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              ) : null}
            </div>

            {imageCount > 1 ? (
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                {product.images.map((image, idx) => (
                  <button
                    key={image.id}
                    type="button"
                    onClick={() => setSelectedImageIndex(idx)}
                    aria-label={`Select image ${idx + 1} of ${product.name}`}
                    className={`w-20 sm:w-24 shrink-0 overflow-hidden rounded-[var(--sf-radius-md)] border cursor-pointer transition-opacity ${
                      idx === selectedImageIndex
                        ? 'border-[var(--sf-accent-primary)] ring-1 ring-[var(--sf-accent-primary)] opacity-100'
                        : 'border-[var(--sf-border-hairline)] opacity-70 hover:opacity-100'
                    }`}
                  >
                    <MediaFrame
                      src={image.url}
                      alt={image.alt}
                      aspectClassName="aspect-[4/3]"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Product Details & Accordions (Right) */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 sm:p-7 space-y-6">
              <div className="space-y-2">
                <p className="sf-kicker">
                  {product.category} · {getPublicationLabel(product.publicationStatus)}
                </p>

                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--sf-text-primary)]">
                  {product.name}
                </h1>

                <div className="flex items-baseline justify-between gap-3 pt-1">
                  <span className="text-2xl font-semibold tabular-nums text-[var(--sf-text-primary)]">
                    {selectedVariant
                      ? formatVariantPrice(selectedVariant)
                      : 'Pricing Pending'}
                  </span>
                  {selectedVariant ? (
                    <span className="text-xs font-medium text-[var(--sf-text-muted)]">
                      {formatStockStatusLabel(selectedVariant.stockStatus)}
                      {selectedVariant.inventoryQuantity > 0 &&
                      (selectedVariant.stockStatus === 'IN_STOCK' ||
                        selectedVariant.stockStatus === 'LOW_STOCK')
                        ? ` · ${selectedVariant.inventoryQuantity} available`
                        : ''}
                    </span>
                  ) : null}
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[var(--sf-text-secondary)]">
                {product.shortSummary}
              </p>

              <QuickAnswer pageKey={`/products/${product.slug}`} fallbackKey="/collections" />

              {/* Variant Selection */}
              <div className="space-y-2.5 border-t border-[var(--sf-border-hairline)] pt-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--sf-text-primary)]">
                    Format / Option
                  </span>
                  {selectedVariant ? (
                    <span className="font-mono text-[var(--sf-text-muted)]">
                      {selectedVariant.sku && selectedVariant.sku !== 'UNASSIGNED'
                        ? `SKU: ${selectedVariant.sku}`
                        : 'SKU unassigned'}
                    </span>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {product.variants.map((variant) => {
                    const isActive = variant.id === selectedVariant?.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => {
                          setSelectedVariantId(variant.id);
                          setEligibilityCheck(null);
                        }}
                        className={`min-h-[44px] rounded-[var(--sf-radius-md)] border px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                          isActive
                            ? 'border-[var(--sf-accent-primary)] bg-[var(--sf-accent-sage-soft)] text-[var(--sf-text-primary)] font-semibold'
                            : 'border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-[var(--sf-text-secondary)] hover:border-[var(--sf-border-strong)]'
                        }`}
                      >
                        <span className="block truncate">{variant.optionLabel}</span>
                        <span className="mt-0.5 block font-mono tabular-nums text-[11px] text-[var(--sf-text-muted)]">
                          {formatVariantPrice(variant)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Purchase & COA Controls */}
              <div className="space-y-3 border-t border-[var(--sf-border-hairline)] pt-5">
                {product.category !== 'Clothing' ? (
                  <p className="rounded-xl border border-[#ffd875]/30 bg-[#ffd875]/10 px-3.5 py-2.5 text-xs font-medium text-[#ffd875]">
                    Bundle Offer: Buy 4, get 1 free · Buy 7, get 3 free within {product.category}.
                  </p>
                ) : null}

                {selectedVariant &&
                isWholesaleEligible({ slug: product.slug, category: product.category }) ? (
                  <div className="rounded-xl border border-white/12 bg-black/50 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">Wholesale Tier Pricing</span>
                      <Link
                        to="/wholesale"
                        className="font-semibold text-[#ffd875] hover:underline"
                      >
                        Bulk Builder →
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] sm:grid-cols-3">
                      {getTiers({ slug: product.slug, category: product.category }, DEFAULT_WHOLESALE_CONFIG)
                        .filter((t) => t.discountPercent > 0)
                        .map((tier) => {
                          const baseMinor =
                            typeof selectedVariant.priceMinorUnits === 'number' &&
                            Number.isInteger(selectedVariant.priceMinorUnits)
                              ? selectedVariant.priceMinorUnits
                              : Math.round(selectedVariant.price * 100);
                          const tierUnit = getUnitPriceMinorUnits(baseMinor, tier.minQty);
                          return (
                            <div
                              key={tier.id}
                              className="rounded-lg border border-white/10 bg-[#0d0d0d] px-2.5 py-1.5"
                            >
                              <p className="font-mono text-[10px] text-white/60">
                                {tier.maxQty === null ? `${tier.minQty}+` : `${tier.minQty}–${tier.maxQty}`} units
                              </p>
                              <p className="font-semibold text-[#ffd875] tabular-nums">
                                {formatMinorGBP(tierUnit)} ({tier.discountPercent}% off)
                              </p>
                            </div>
                          );
                        })}
                    </div>
                    <Link
                      to="/wholesale#wholesale-inquiry"
                      className="inline-block text-[11px] text-white/60 underline hover:text-[#ffd875]"
                    >
                      Request custom quote for 500+ units →
                    </Link>
                  </div>
                ) : null}

                <div className="flex items-center gap-3">
                  <div className="inline-flex min-h-[46px] items-center rounded-full border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)]">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="flex h-11 w-10 items-center justify-center text-[var(--sf-text-secondary)] hover:text-[var(--sf-text-primary)] cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span
                      aria-live="polite"
                      className="w-8 text-center text-sm font-semibold tabular-nums text-[var(--sf-text-primary)]"
                    >
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                      aria-label="Increase quantity"
                      className="flex h-11 w-10 items-center justify-center text-[var(--sf-text-secondary)] hover:text-[var(--sf-text-primary)] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    disabled={!selectedVariant}
                    onClick={() => selectedVariant && addItem(product, selectedVariant, quantity)}
                    className="flex-1 rounded-full font-semibold"
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    <span>
                      Add to Bag{selectedVariant ? ` · ${formatVariantPrice(selectedVariant)}` : ''}
                    </span>
                  </Button>
                </div>

                {/* Product-aware WhatsApp & Telegram enquiry icons */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)]/70 px-4 py-2.5">
                  <span className="text-xs font-medium text-[var(--sf-text-secondary)]">
                    Ask about this product
                  </span>
                  <ContactChannelButtons
                    variant="product"
                    location="product_page"
                    productId={product.id}
                    productName={product.name}
                    category={product.category}
                    pageType="product"
                    linkParams={{
                      productSlug: product.slug,
                      variantId: selectedVariant?.id,
                      quantity,
                    }}
                  />
                </div>

                {REFERENCE_FLAVOR_META[product.slug]?.coaPdfUrl ? (
                  <a
                    href={REFERENCE_FLAVOR_META[product.slug].coaPdfUrl ?? '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-4 text-xs font-semibold text-[var(--sf-accent-primary)] hover:border-[var(--sf-accent-primary)] transition-colors"
                  >
                    <FlaskConical className="h-4 w-4" aria-hidden="true" />
                    <span>View Lab Report (COA PDF)</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRunEligibilityCheck}
                  className="w-full"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Check Checkout Availability
                </Button>

                {eligibilityCheck ? (
                  <div
                    role="status"
                    className="rounded-[var(--sf-radius-md)] border border-[var(--sf-status-blocked)]/25 bg-[var(--sf-status-blocked-bg)] p-3.5 text-xs leading-relaxed text-[var(--sf-status-blocked)]"
                  >
                    <p className="font-semibold">
                      Guard Result: {eligibilityCheck.purchasable ? 'ELIGIBLE' : 'REJECTED'} (
                      {eligibilityCheck.reasons.join(', ')})
                    </p>
                    <p className="mt-1">{eligibilityCheck.humanReadableReason}</p>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Product Information Accordions */}
            <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-6 py-2">
              <Accordion
                items={accordionItems}
                defaultOpenIds={['description']}
                className="border-y-0"
              />
            </div>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 ? (
          <section aria-labelledby="related-products-heading" className="space-y-6">
            <h2
              id="related-products-heading"
              className="text-2xl font-semibold text-[var(--sf-text-primary)]"
            >
              Related Releases
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} compactMobile />
              ))}
            </div>
          </section>
        ) : null}
      </Container>

      {(() => {
        const flavorMeta = REFERENCE_FLAVOR_META[product.slug];
        const catLower = product.category.toLowerCase();
        const productKey = catLower.includes('gumm')
          ? 'product:gummies'
          : catLower.includes('tab')
          ? 'product:silly-tabs'
          : catLower.includes('cloth') || catLower.includes('apparel')
          ? 'product:clothing'
          : 'product:silly-bars';
        const extraItems: {
          id: string;
          question: string;
          answer: string;
          linkLabel?: string;
          linkTo?: string;
        }[] = [];
        if (flavorMeta?.ingredientsText) {
          const allergenNote =
            flavorMeta.containsAllergens.length > 0
              ? ` Allergens: contains ${flavorMeta.containsAllergens.join(', ')}.`
              : '';
          extraItems.push({
            id: `${product.slug}-ingredients`,
            question: `What are the ingredients and allergens in ${product.name}?`,
            answer: `${product.name} (${flavorMeta.packageUnit}) ingredients: ${flavorMeta.ingredientsText}.${allergenNote}`,
          });
        }
        if (flavorMeta?.coaPdfUrl) {
          extraItems.push({
            id: `${product.slug}-coa`,
            question: `Where can I see the lab report (COA) for ${product.name}?`,
            answer: `An independent batch Certificate of Analysis (COA) is published for ${product.name}. You can open the PDF from the Lab Report section above or browse all 25 flavor reports on our COAs page.`,
            linkLabel: 'View All Lab Reports (COAs)',
            linkTo: '/pages/coas',
          });
        }
        return (
          <div className="mt-14">
            <QuestionFaqSection
              pageKey={productKey}
              quickAnswerKey={`/products/${product.slug}`}
              productName={product.name}
              packSize={flavorMeta?.packageUnit ?? 'standard pack'}
              heading={`Questions & answers about ${product.name}`}
              extraItems={extraItems}
              maxItems={8}
            />
          </div>
        );
      })()}

      {/* Mobile Bottom Bar (<=56px, well within 15% cap) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]/95 px-4 py-2 backdrop-blur-sm lg:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[var(--sf-text-primary)]">
              {product.name}
            </p>
            <p className="text-xs tabular-nums text-[var(--sf-text-muted)]">
              {selectedVariant ? formatVariantPrice(selectedVariant) : 'Pending'}
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!selectedVariant}
            onClick={() => selectedVariant && addItem(product, selectedVariant, 1)}
            className="rounded-full font-semibold"
          >
            Add to Bag
          </Button>
        </div>
      </div>
    </div>
  );
}
