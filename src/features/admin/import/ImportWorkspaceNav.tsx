import { NavLink } from 'react-router-dom';

const IMPORT_TABS = [
  { label: 'Overview & Source', to: '/admin/catalogue/import', end: true },
  { label: 'Batches & Reports', to: '/admin/catalogue/import/batches', end: false },
  { label: 'Item & Legal Review', to: '/admin/catalogue/import/review', end: false },
  { label: 'Duplicates & Variants', to: '/admin/catalogue/import/duplicates', end: false },
  { label: 'Field Mapping', to: '/admin/catalogue/import/mapping', end: false },
  { label: 'Import History', to: '/admin/catalogue/import/history', end: false },
] as const;

export function ImportWorkspaceNav() {
  return (
    <nav
      aria-label="Catalogue import workspace"
      className="flex flex-wrap items-center gap-1 border-b border-[var(--sf-border-hairline)] pb-3"
    >
      {IMPORT_TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            [
              'inline-flex min-h-[38px] items-center rounded-[var(--sf-radius-md)] px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
              isActive
                ? 'bg-[var(--sf-accent-primary)] text-white'
                : 'text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] hover:text-[var(--sf-text-primary)]',
            ].join(' ')
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
