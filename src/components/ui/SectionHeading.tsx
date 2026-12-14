import type { ReactNode } from 'react';

interface SectionHeadingProps {
  kicker?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  align?: 'left' | 'center';
}

export function SectionHeading({
  kicker,
  title,
  description,
  action,
  align = 'left',
}: SectionHeadingProps) {
  const isCentered = align === 'center';

  return (
    <div
      className={`flex flex-col gap-4 ${
        isCentered
          ? 'items-center text-center max-w-2xl mx-auto'
          : 'md:flex-row md:items-end md:justify-between'
      }`}
    >
      <div className={isCentered ? 'space-y-2.5' : 'space-y-2.5 max-w-2xl'}>
        {kicker ? <p className="sf-kicker">{kicker}</p> : null}
        <h2 className="text-2xl sm:text-3xl lg:text-[2.125rem] font-semibold tracking-tight leading-[1.15] text-[var(--sf-text-primary)]">
          {title}
        </h2>
        {description ? (
          <p className="text-sm sm:text-base leading-relaxed text-[var(--sf-text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
