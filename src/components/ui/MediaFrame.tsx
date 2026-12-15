import { useEffect, useState } from 'react';
import { Leaf } from 'lucide-react';

interface MediaFrameProps {
  src?: string | null;
  alt: string;
  aspectClassName?: string;
  className?: string;
  imgClassName?: string;
  loading?: 'eager' | 'lazy';
}

export function MediaFrame({
  src,
  alt,
  aspectClassName = 'aspect-[4/3]',
  className = '',
  imgClassName = '',
  loading = 'lazy',
}: MediaFrameProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  return (
    <div
      className={`relative overflow-hidden bg-[var(--sf-bg-subtle)] ${aspectClassName} ${className}`}
    >
      {!hasError && src ? (
        <img
          src={src}
          alt={alt}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      ) : (
        <div
          role="img"
          aria-label={alt}
          className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--sf-bg-subtle)] p-4 text-center text-[var(--sf-text-secondary)]"
        >
          <Leaf className="h-5 w-5 text-[var(--sf-accent-primary)] shrink-0" aria-hidden="true" />
          <span className="max-w-xs text-[11px] font-medium leading-snug line-clamp-2">{alt}</span>
        </div>
      )}
    </div>
  );
}
