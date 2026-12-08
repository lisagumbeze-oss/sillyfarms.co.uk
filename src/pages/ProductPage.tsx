import { useEffect, useRef, useState } from 'react';
import type { TouchEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Accordion } from '../components/ui/Accordion.tsx';
import type { AccordionItem } from '../components/ui/Accordion.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Container } from '../components/ui/Container.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { MediaFrame } from '../components/ui/MediaFrame.tsx';
import { Skeleton } from '../components/ui/Skeleton.tsx';
import { ProductCard } from '../features/catalogue/ProductCard.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { useStoreConfig } from '../hooks/useStoreConfig.tsx';
import { commerceProvider } from '../services/commerce/index.ts';
import type { PurchaseEligibilityResult } from '../types/order.ts';
import type { Product } from '../types/product.ts';
import { getComplianceLabel, getPublicationLabel } from '../utils/compliance.ts';
import { formatGBP } from '../utils/currency.ts';

export function ProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const { previewMode } = useStoreConfig();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<readonly Product[]>([]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [eligibilityCheck, setEligibilityCheck] =
    useState<PurchaseEligibilityResult | null>(null);
  const [loading, setLoading] = useState(true);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);
    setEligibilityCheck(null);
    setSelectedImageIndex(0);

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
      ? `${product.name} | Silly Farms UK`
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

  const accordionItems: AccordionItem[] = [
    {
      id: 'description',
      title: 'Description & Provenance',
      subtitle: 'Verified overview and category context',
      content: (
        <div className="space-y-3">
          <p>{product.description}</p>
          {product.supplier.countryOfOrigin ? (
            <p className="text-xs text-[var(--sf-text-muted)]">
              Origin: {product.supplier.countryOfOrigin}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      id: 'ingredients',
      title: 'Ingredients & Allergen Disclosures',
      subtitle: 'UK Food Information Regulations schedule',
      content: (
        <div className="space-y-3">
          {product.ingredients.length === 0 ? (
            <p>No culinary ingredients listed for this product format.</p>
          ) : (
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
          )}
          <div className="rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-3 text-xs">
            <strong className="text-[var(--sf-text-primary)]">Allergens: </strong>
            <span>{product.allergens.statement}</span>
          </div>
        </div>
      ),
    },
    {
      id: 'nutrition',
      title: 'Nutritional Information',
      subtitle: product.nutritionalInformation.applicable
        ? product.nutritionalInformation.servingSize ?? 'Verified schedule'
        : 'Not applicable to this product category',
      content: (
        <div className="space-y-2">
          <p>{product.nutritionalInformation.verificationNote}</p>
          {product.nutritionalInformation.applicable &&
          product.nutritionalInformation.energyKcal !== undefined ? (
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
    },
    {
      id: 'documentation',
      title: 'Supplier & Public Documentation',
      subtitle: 'Supporting specifications & batch verification',
      content: (
        <div className="space-y-3 text-xs">
          <dl className="grid grid-cols-2 gap-y-2">
            <dt className="text-[var(--sf-text-muted)]">Supplier Status</dt>
            <dd className="font-medium text-[var(--sf-text-primary)]">
              {product.supplier.verificationStatus}
            </dd>
            <dt className="text-[var(--sf-text-muted)]">Compliance Status</dt>
            <dd className="font-medium text-[var(--sf-text-primary)]">
              {getComplianceLabel(product.compliance.reviewStatus)}
            </dd>
          </dl>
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
    },
  ];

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
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link to="/collections" className="hover:text-[var(--sf-text-primary)]">
            Collections
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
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

                <div className="flex items-baseline gap-3 pt-1">
                  <span className="text-2xl font-semibold tabular-nums text-[var(--sf-text-primary)]">
                    {selectedVariant
                      ? formatGBP(selectedVariant.price)
                      : 'Pricing Pending'}
                  </span>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[var(--sf-text-secondary)]">
                {product.shortSummary}
              </p>

              {/* Variant Selection */}
              <div className="space-y-2.5 border-t border-[var(--sf-border-hairline)] pt-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--sf-text-primary)]">
                    Format / Option
                  </span>
                  {selectedVariant ? (
                    <span className="font-mono text-[var(--sf-text-muted)]">
                      SKU: {selectedVariant.sku}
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
                          {formatGBP(variant.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Guarded Purchase Controls */}
              <div className="space-y-3 border-t border-[var(--sf-border-hairline)] pt-5">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={previewMode}
                  className="w-full"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  {previewMode
                    ? 'Purchasing Locked in Preview Mode'
                    : 'Add to Bag'}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRunEligibilityCheck}
                  className="w-full"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Verify Launch Eligibility Guard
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

      {/* Mobile Bottom Bar (<=56px, well within 15% cap) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]/95 px-4 py-2 backdrop-blur-sm lg:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[var(--sf-text-primary)]">
              {product.name}
            </p>
            <p className="text-xs tabular-nums text-[var(--sf-text-muted)]">
              {selectedVariant ? formatGBP(selectedVariant.price) : 'Pending'}
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" disabled={previewMode}>
            {previewMode ? 'Preview Locked' : 'Add to Bag'}
          </Button>
        </div>
      </div>
    </div>
  );
}
