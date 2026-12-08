import { Link } from 'react-router-dom';
import { MediaFrame } from '../../components/ui/MediaFrame.tsx';
import type { Product } from '../../types/product.ts';
import { formatGBP } from '../../utils/currency.ts';

interface ProductCardProps {
  product: Product;
  compactMobile?: boolean;
}

export function ProductCard({ product, compactMobile = false }: ProductCardProps) {
  const primaryImage =
    product.images.find((img) => img.isPrimary) ?? product.images[0];
  const primaryVariant = product.variants[0];
  const lowestPrice =
    product.variants.length > 0
      ? Math.min(...product.variants.map((v) => v.price))
      : 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] transition-all duration-200 hover:border-[var(--sf-border-strong)] hover:-translate-y-0.5">
      <Link
        to={`/products/${product.slug}`}
        className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sf-accent-primary)]"
      >
        <MediaFrame
          src={primaryImage?.url ?? ''}
          alt={primaryImage?.alt ?? product.name}
          aspectClassName="aspect-[4/3]"
          className="w-full border-b border-[var(--sf-border-hairline)]"
          imgClassName="transition-transform duration-300 ease-out group-hover:scale-[1.02]"
        />

        <div
          className={`flex flex-1 flex-col justify-between ${
            compactMobile ? 'p-3.5 sm:p-5' : 'p-5'
          }`}
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--sf-text-muted)] truncate">
              {product.category}
            </p>

            <h3
              className={`mt-1.5 font-semibold leading-snug text-[var(--sf-text-primary)] group-hover:text-[var(--sf-accent-primary)] transition-colors ${
                compactMobile ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
              }`}
            >
              {product.name}
            </h3>

            <p
              className={`mt-1.5 leading-relaxed text-[var(--sf-text-secondary)] line-clamp-2 ${
                compactMobile ? 'text-xs sm:text-sm' : 'text-sm'
              }`}
            >
              {product.shortSummary}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--sf-border-hairline)] pt-3">
            <span className="text-sm sm:text-[15px] font-semibold tabular-nums text-[var(--sf-text-primary)]">
              {primaryVariant ? formatGBP(lowestPrice) : 'Pricing Pending'}
            </span>
            <span className="text-[11px] font-medium text-[var(--sf-accent-primary)]">
              View Details
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
