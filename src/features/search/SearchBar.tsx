import { Search, X } from 'lucide-react';
import type { FormEvent } from 'react';
import { Button } from '../../components/ui/Button.tsx';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (query: string) => void;
  onClear?: () => void;
  placeholder?: string;
  label?: string;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  onClear,
  placeholder = 'Search verified releases, categories, or SKUs...',
  label = 'Search Silly Farms UK catalogue',
}: SearchBarProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(value);
  };

  return (
    <form
      onSubmit={handleSubmit}
      role="search"
      className="flex w-full flex-col sm:flex-row gap-3"
    >
      <div className="relative flex-1">
        <label htmlFor="sf-search-input" className="sr-only">
          {label}
        </label>
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sf-text-muted)]"
          aria-hidden="true"
        />
        <input
          id="sf-search-input"
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-[46px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] pl-10 pr-10 text-sm text-[var(--sf-text-primary)] placeholder:text-[var(--sf-text-muted)] focus:border-[var(--sf-accent-primary)] focus:outline-none"
        />
        {value.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              onChange('');
              onClear?.();
            }}
            aria-label="Clear search query"
            className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[var(--sf-radius-sm)] text-[var(--sf-text-muted)] hover:bg-[var(--sf-bg-subtle)] hover:text-[var(--sf-text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <Button type="submit" variant="primary" size="md" className="min-h-[46px]">
        Search
      </Button>
    </form>
  );
}
