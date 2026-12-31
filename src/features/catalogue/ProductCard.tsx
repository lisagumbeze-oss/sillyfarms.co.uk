import { ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ContactChannelButtons } from '../../components/contact/ContactChannelButtons.tsx';
import { MediaFrame } from '../../components/ui/MediaFrame.tsx';
import { DEFAULT_WHOLESALE_CONFIG, isWholesaleEligible } from '../../config/wholesale.ts';
import { REFERENCE_FLAVOR_META } from '../../data/referenceContent.ts';
import { useCart } from '../cart/CartContext.tsx';
import type { Product } from '../../types/product.ts';
import { formatGBP, formatMinorGBP } from '../../utils/currency.ts';

interface ProductCardProps {
  product: Product;
  compactMobile?: boolean;
}

export function ProductCard({ product, compactMobile = false }: ProductCardProps) {
  const { addItem } = useCart();
  const primaryImage = product.images.find((img) => img.isPrimary) ?? product.images[0];
  const primaryVariant = product.variants[0];
  const meta = REFERENCE_FLAVOR_META[product.slug];
  const chipColor = meta?.chipColor ?? '#ffd875';

  const minorPrices = product.variants
    .map((v) => v.priceMinorUnits)
    .filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0);
  const decimalPrices = product.variants.map((v) => v.price).filter((p) => p > 0);

  const minMinorPrice = minorPrices.length > 0 ? Math.min(...minorPrices) : null;
  const maxMinorPrice = minorPrices.length > 0 ? Math.max(...minorPrices) : null;
  const hasPriceVariance =
    minMinorPrice !== null && maxMinorPrice !== null && maxMinorPrice > minMinorPrice;

  const lowestPriceDisplay = !primaryVariant
    ? 'Pricing Pending'
    : minMinorPrice !== null
    ? `${hasPriceVariance ? 'From ' : ''}${formatMinorGBP(minMinorPrice)}`
    : decimalPrices.length > 0
    ? formatGBP(Math.min(...decimalPrices))
    : 'Pricing Pending';

  return (
    <article className="sf-card-hover group flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#101010] hover:border-white/30">
      <Link
        to={`/products/${product.slug}`}
        className="relative block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd875]"
      >
        <div
          className="pointer-events-none absolute inset-x-4 top-2 h-36 rounded-full opacity-25 transition-opacity duration-200 group-hover:opacity-45"
          style={{
            background: `radial-gradient(circle, ${chipColor} 0%, transparent 72%)`,
          }}
          aria-hidden="true"
        />
        <MediaFrame
          src={primaryImage?.url ?? ''}
          alt={primaryImage?.alt ?? product.name}
          aspectClassName="aspect-[4/3]"
          className="w-full border-b border-white/10 bg-[#080808]"
          imgClassName="object-contain p-4 transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
      </Link>

      <div
        className={`flex flex-1 flex-col justify-between ${
          compactMobile ? 'p-3.5 sm:p-5' : 'p-5'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55 truncate">
              {product.category}
            </p>
            {meta?.packageUnit ? (
              <span className="text-[11px] text-white/45 truncate">{meta.packageUnit}</span>
            ) : null}
          </div>

          <Link to={`/products/${product.slug}`} className="block">
            <h3
              className={`mt-1.5 font-semibold leading-snug text-white group-hover:text-[#ffd875] transition-colors ${
                compactMobile ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
              }`}
            >
              {product.name}
            </h3>
          </Link>

          <p
            className={`mt-1.5 leading-relaxed text-white/65 line-clamp-2 ${
              compactMobile ? 'text-xs sm:text-sm' : 'text-sm'
            }`}
          >
            {product.shortSummary}
          </p>

          {isWholesaleEligible({ slug: product.slug, category: product.category }) ? (
            <span className="mt-2 inline-block rounded-full border border-[#ffd875]/30 bg-[#ffd875]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#ffd875]">
              Buy {DEFAULT_WHOLESALE_CONFIG.moq}+ · Save up to{' '}
              {Math.max(...DEFAULT_WHOLESALE_CONFIG.tiers.map((t) => t.discountPercent))}%
            </span>
          ) : null}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3.5">
          <span className="text-sm sm:text-base font-semibold tabular-nums text-white">
            {lowestPriceDisplay}
          </span>

          <div className="flex items-center gap-2">
            {primaryVariant ? (
              <button
                type="button"
                onClick={() => addItem(product, primaryVariant, 1)}
                className="sf-btn-press inline-flex items-center gap-1.5 rounded-full bg-[#ffd875] px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-[#ffe59c] cursor-pointer"
              >
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            ) : null}
            <Link
              to={`/products/${product.slug}`}
              className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-medium text-white/80 hover:border-white/45 hover:text-white transition-colors"
            >
              Details
            </Link>
          </div>
        </div>

        {/* Reserved compact chat enquiry icon row (always visible, 44px touch targets) */}
        <div className="mt-2 flex min-h-[44px] items-center justify-between gap-2 border-t border-white/8 pt-1.5">
          <span className="text-[11px] font-medium text-white/50">Ask about this</span>
          <ContactChannelButtons
            variant="card"
            location="shop_card"
            productId={product.id}
            productName={product.name}
            category={product.category}
            pageType="shop_card"
            linkParams={{
              productSlug: product.slug,
              variantId: primaryVariant?.id,
              quantity: 1,
            }}
          />
        </div>
      </div>
    </article>
  );
}
