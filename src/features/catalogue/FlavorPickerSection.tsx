import { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, FlaskConical, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { REFERENCE_FLAVOR_META } from '../../data/referenceContent.ts';
import type { Product } from '../../types/product.ts';
import { formatMinorGBP } from '../../utils/currency.ts';
import { useCart } from '../cart/CartContext.tsx';

interface FlavorPickerSectionProps {
  id: string;
  eyebrow: string;
  shelfHeading: string;
  collectionSlug: string;
  collectionCtaLabel: string;
  products: readonly Product[];
}

export function FlavorPickerSection({
  id,
  eyebrow,
  shelfHeading,
  collectionSlug,
  collectionCtaLabel,
  products,
}: FlavorPickerSectionProps) {
  const { addItem } = useCart();
  const [activeIndex, setActiveIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [ingredientsOpen, setIngredientsOpen] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
    setQuantity(1);
    setIngredientsOpen(false);
  }, [products.length]);

  if (products.length === 0) {
    return null;
  }

  const safeIndex = activeIndex < products.length ? activeIndex : 0;
  const activeProduct = products[safeIndex];
  const activeVariant = activeProduct.variants[0];
  const meta = REFERENCE_FLAVOR_META[activeProduct.slug];
  const chipColor = meta?.chipColor ?? '#ffd875';
  const primaryImg =
    activeProduct.images.find((i) => i.isPrimary) ?? activeProduct.images[0];
  const unitPriceMinor = activeVariant?.priceMinorUnits ?? 2339;

  const handleSelectFlavor = (idx: number) => {
    setActiveIndex(idx);
    setQuantity(1);
    setIngredientsOpen(false);
  };

  const handleCycle = (delta: number) => {
    const next = (safeIndex + delta + products.length) % products.length;
    handleSelectFlavor(next);
  };

  return (
    <section
      id={id}
      className="relative overflow-x-clip border-b border-white/12 bg-black py-14 lg:py-20"
    >
      {/* Dynamic flavor glow (zero-blur radial gradient for smooth 60fps scroll) */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-20 transition-colors duration-300"
        style={{
          background: `radial-gradient(circle, ${chipColor} 0%, transparent 70%)`,
        }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Top Flavor Rail */}
        <div data-animate="fade-up" className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/50">
              {eyebrow}
            </p>
            <h2 className="mt-1 font-anton text-2xl sm:text-3xl text-white">
              {shelfHeading}
            </h2>
          </div>

          <Link
            to={`/collections/${collectionSlug}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#ffd875] hover:underline underline-offset-4 whitespace-nowrap"
          >
            <span>{collectionCtaLabel}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Scrollable Flavor Pill Selector */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
          {products.map((prod, idx) => {
            const pMeta = REFERENCE_FLAVOR_META[prod.slug];
            const pColor = pMeta?.chipColor ?? '#ffd875';
            const pImg = prod.images.find((i) => i.isPrimary) ?? prod.images[0];
            const isActive = idx === safeIndex;
            return (
              <button
                key={prod.id}
                type="button"
                onClick={() => handleSelectFlavor(idx)}
                aria-pressed={isActive}
                className={`sf-btn-press group flex shrink-0 items-center gap-2.5 rounded-full border px-3.5 py-2 text-xs font-medium cursor-pointer ${
                  isActive
                    ? 'border-white bg-white text-black shadow-lg'
                    : 'border-white/15 bg-[#121212] text-white/80 hover:border-white/40 hover:text-white'
                }`}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-black/15"
                  style={{ backgroundColor: pColor }}
                >
                  {pImg ? (
                    <img
                      src={pImg.url}
                      alt=""
                      className="h-6 w-6 object-contain"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : null}
                </span>
                <span className="whitespace-nowrap">{prod.name}</span>
              </button>
            );
          })}
        </div>

        {/* Spotlight Poster Card */}
        <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#0b0b0b] p-6 sm:p-10 lg:p-12">
          {/* Background Etching */}
          <img
            src="/images/brand/farm-etching.webp"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 w-full opacity-20 object-cover select-none"
          />

          <div key={activeProduct.slug} className="sf-flavor-swap relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy & Purchase */}
            <div className="lg:col-span-6 space-y-5">
              <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-white/65">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-black"
                  style={{ backgroundColor: chipColor }}
                >
                  {eyebrow}
                </span>
                <span className="font-mono tabular-nums text-white/55">
                  {String(safeIndex + 1).padStart(2, '0')} / {String(products.length).padStart(2, '0')}
                </span>
                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCycle(-1)}
                    aria-label="Previous flavor"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white hover:border-white/50 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCycle(1)}
                    aria-label="Next flavor"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white hover:border-white/50 cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <h3 className="font-anton text-4xl sm:text-5xl lg:text-6xl uppercase tracking-wide text-white">
                <Link to={`/products/${activeProduct.slug}`} className="hover:text-[#ffd875] transition-colors">
                  {activeProduct.name}
                </Link>
              </h3>

              <p className="max-w-lg text-base sm:text-lg leading-relaxed text-white/80">
                {activeProduct.shortSummary}
              </p>

              {/* Price & Pack Fact Row */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-white/12 py-3.5 text-sm">
                <span className="text-lg font-bold tabular-nums text-white">
                  {formatMinorGBP(unitPriceMinor)}
                </span>
                <span className="text-white/60">
                  · {meta?.packageUnit ?? activeVariant?.optionLabel ?? 'Single Pack'}
                </span>
                <button
                  type="button"
                  onClick={() => setIngredientsOpen((prev) => !prev)}
                  className="ml-auto text-xs font-semibold text-[#ffd875] underline underline-offset-4 hover:text-white cursor-pointer"
                >
                  {ingredientsOpen ? 'Hide Ingredients' : 'Ingredients & Allergens'}
                </button>
              </div>

              {ingredientsOpen && meta ? (
                <div className="rounded-2xl border border-white/15 bg-black/85 p-5 text-xs leading-relaxed text-white/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold uppercase tracking-wider text-[#ffd875]">
                      {activeProduct.name} · Label Details
                    </h4>
                    <button
                      type="button"
                      onClick={() => setIngredientsOpen(false)}
                      aria-label="Close ingredients"
                      className="text-white/60 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p>{meta.ingredientsText}</p>
                  {meta.containsAllergens.length > 0 ? (
                    <p>
                      <strong className="text-white">Contains:</strong>{' '}
                      {meta.containsAllergens.join(', ')}
                    </p>
                  ) : null}
                  {meta.facilityAllergensText ? (
                    <p className="text-white/60">
                      <strong className="text-white/85">Allergen Information:</strong>{' '}
                      {meta.facilityAllergensText}
                    </p>
                  ) : null}
                  <p className="text-white/55">{meta.warningsText}</p>
                </div>
              ) : (
                <p className="text-xs text-white/50">
                  <strong className="text-white/75">18+ only.</strong> Read the label before use. Do not drive or operate machinery after use.
                </p>
              )}

              {/* Quantity + Add to Cart */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="inline-flex h-12 items-center rounded-full border border-white/20 bg-black/80 px-1">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 hover:text-white disabled:opacity-35 cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums text-white">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    aria-label="Increase quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 hover:text-white cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {activeVariant ? (
                  <button
                    type="button"
                    onClick={() => addItem(activeProduct, activeVariant, quantity)}
                    className="sf-btn-press inline-flex h-12 flex-1 sm:flex-none items-center justify-center gap-2.5 rounded-full bg-[#ffd875] px-7 text-sm font-semibold text-black hover:bg-[#ffe59c] cursor-pointer"
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    <span>
                      Add to cart · {formatMinorGBP(unitPriceMinor * quantity)}
                    </span>
                  </button>
                ) : null}

                <Link
                  to={`/products/${activeProduct.slug}`}
                  className="inline-flex h-12 items-center justify-center rounded-full border border-white/20 px-5 text-sm font-medium text-white hover:border-white/50 hover:bg-white/5 transition-colors"
                >
                  View product
                </Link>
              </div>

              {meta?.coaPdfUrl ? (
                <div className="pt-1">
                  <a
                    href={meta.coaPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white/65 hover:text-[#ffd875] transition-colors"
                  >
                    <FlaskConical className="h-3.5 w-3.5 text-[#ffd875]" aria-hidden="true" />
                    <span>View {activeProduct.name} Lab Report (COA PDF) ↗</span>
                  </a>
                </div>
              ) : null}
            </div>

            {/* Right Product Visual */}
            <div className="lg:col-span-6 flex items-center justify-center">
              <Link
                to={`/products/${activeProduct.slug}`}
                className="relative flex aspect-square w-full max-w-[420px] items-center justify-center rounded-3xl p-6 transition-transform duration-300 hover:scale-[1.03]"
              >
                <div
                  className="absolute inset-4 rounded-full opacity-30 transition-colors duration-300"
                  style={{
                    background: `radial-gradient(circle, ${chipColor} 0%, transparent 68%)`,
                  }}
                  aria-hidden="true"
                />
                {primaryImg ? (
                  <img
                    src={primaryImg.url}
                    alt={activeProduct.name}
                    className="relative z-10 max-h-[360px] w-auto object-contain"
                    loading="lazy"
                    decoding="async"
                  />
                ) : null}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
