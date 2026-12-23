import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export interface AccordionItem {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly content: ReactNode;
}

interface AccordionProps {
  items: readonly AccordionItem[];
  defaultOpenIds?: readonly string[];
  allowMultiple?: boolean;
  className?: string;
}

export function Accordion({
  items,
  defaultOpenIds = [],
  allowMultiple = true,
  className = '',
}: AccordionProps) {
  const baseId = useId();
  const [openIds, setOpenIds] = useState<readonly string[]>(defaultOpenIds);

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const isOpen = prev.includes(id);
      if (isOpen) {
        return prev.filter((item) => item !== id);
      }
      return allowMultiple ? [...prev, id] : [id];
    });
  };

  return (
    <div
      className={`divide-y divide-[var(--sf-border-hairline)] border-y border-[var(--sf-border-hairline)] ${className}`}
    >
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        const buttonId = `${baseId}-btn-${item.id}`;
        const panelId = `${baseId}-panel-${item.id}`;

        return (
          <div key={item.id}>
            <h3 className="m-0 font-sans">
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleItem(item.id)}
                className="flex min-h-[52px] w-full items-center justify-between gap-4 py-4 text-left transition-colors duration-150 hover:text-[var(--sf-accent-primary)] cursor-pointer"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[var(--sf-text-primary)]">
                    {item.title}
                  </span>
                  {item.subtitle ? (
                    <span className="mt-0.5 block text-xs text-[var(--sf-text-muted)]">
                      {item.subtitle}
                    </span>
                  ) : null}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[var(--sf-text-muted)] transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-[var(--sf-accent-primary)]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </h3>

            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              data-open={isOpen}
              className="sf-accordion-grid"
            >
              <div className="sf-accordion-inner">
                <div className="pb-5 text-sm leading-relaxed text-[var(--sf-text-secondary)]">
                  {item.content}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
