import type { ReactNode } from 'react';
import { Sprout } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  kicker?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  kicker,
  icon,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-6 py-14 sm:px-10 ${className}`}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-[var(--sf-accent-primary)]">
        {icon ?? <Sprout className="h-5 w-5" aria-hidden="true" />}
      </div>
      {kicker ? <p className="sf-kicker mb-2">{kicker}</p> : null}
      <h3 className="text-lg sm:text-xl font-semibold text-[var(--sf-text-primary)]">
        {title}
      </h3>
      <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[var(--sf-text-secondary)]">
        {description}
      </p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
