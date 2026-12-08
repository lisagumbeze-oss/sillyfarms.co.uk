import { useState } from 'react';
import { Leaf } from 'lucide-react';

interface MediaFrameProps {
  src: string;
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

  return (
    <div
      className={`relative overflow-hidden bg-[var(--sf-bg-subtle)] ${aspectClassName} ${className}`}
    >
      {!hasError && src ? (
        <img
          src={src}
          alt={alt}
          loading={loading}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      ) : (
        <div
          role="img"
          aria-label={alt}
          className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-[#efede6] to-[#dce5dc] p-6 text-center text-[var(--sf-text-secondary)]"
        >
          <Leaf className="h-6 w-6 text-[var(--sf-accent-primary)]" aria-hidden="true" />
          <span className="max-w-xs text-xs font-medium leading-snug">{alt}</span>
        </div>
      )}
    </div>
  );
}
