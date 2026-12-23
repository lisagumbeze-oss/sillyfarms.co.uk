import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Activity,
  BookOpen,
  Building2,
  FileCheck2,
  FileInput,
  FolderKanban,
  FolderLock,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  X,
} from 'lucide-react';
import { Link, Navigate, NavLink } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { STORE_CONFIG } from '../../config/store.ts';
import { useAdminAuth } from './AdminAuthContext.tsx';

interface AdminLayoutProps {
  breadcrumb: string;
  children: ReactNode;
}

const ADMIN_NAV_ITEMS = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard, perm: 'dashboard:read' },
  { label: 'Orders', to: '/admin/orders', icon: ShoppingBag, perm: 'products:read' },
  { label: 'Products', to: '/admin/products', icon: Package, perm: 'products:read' },
  { label: 'Collections', to: '/admin/collections', icon: FolderKanban, perm: 'products:read' },
  { label: 'Catalogue Import', to: '/admin/catalogue/import', icon: FileInput, perm: 'products:read' },
  { label: 'Suppliers', to: '/admin/suppliers', icon: Building2, perm: 'suppliers:read' },
  { label: 'Compliance', to: '/admin/compliance', icon: ShieldCheck, perm: 'compliance:read' },
  { label: 'Documents', to: '/admin/documents', icon: FolderLock, perm: 'documents:read' },
  { label: 'Audit Logs', to: '/admin/audit-logs', icon: Activity, perm: 'audit:read' },
  { label: 'Auto Blog', to: '/admin/blog', icon: BookOpen, perm: 'dashboard:read' },
  { label: 'Settings', to: '/admin/settings', icon: Settings, perm: 'settings:read' },
] as const;

export function AdminLayout({ breadcrumb, children }: AdminLayoutProps) {
  const { user, loading, logout, hasPermission } = useAdminAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--sf-bg-canvas)] text-sm text-[var(--sf-text-secondary)]">
        Verifying administrator session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" replace />;
  }

  const visibleNav = ADMIN_NAV_ITEMS.filter((item) => hasPermission(item.perm));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--sf-bg-surface)] border-r border-[var(--sf-border-hairline)]">
      <div className="flex h-16 items-center justify-between border-b border-[var(--sf-border-hairline)] px-5">
        <Link
          to="/admin/dashboard"
          className="inline-flex items-center gap-2.5 font-[var(--font-display)] text-base font-semibold text-[var(--sf-text-primary)] whitespace-nowrap"
        >
          <img
            src="/icons/silly-farms-mark.svg"
            alt=""
            aria-hidden="true"
            className="h-6 w-6 rounded-[var(--sf-radius-sm)]"
          />
          <span>{STORE_CONFIG.shortName} Admin</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close admin sidebar"
          className="p-2 text-[var(--sf-text-secondary)] lg:hidden cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 px-3 py-5 space-y-1">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                [
                  'flex min-h-[42px] items-center gap-3 rounded-[var(--sf-radius-md)] px-3.5 text-sm font-medium transition-colors whitespace-nowrap',
                  isActive
                    ? 'bg-[var(--sf-accent-sage)] text-[var(--sf-accent-primary)]'
                    : 'text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] hover:text-[var(--sf-text-primary)]',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-[var(--sf-border-hairline)] p-4 space-y-3 text-xs">
        <div className="space-y-0.5">
          <p className="font-semibold text-[var(--sf-text-primary)] truncate">
            {user.fullName}
          </p>
          <p className="font-mono text-[11px] text-[var(--sf-text-muted)]">
            {user.role}
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--sf-accent-primary)] hover:underline"
        >
          <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>View Storefront Preview</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--sf-bg-canvas)] text-[var(--sf-text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#16211b]/45"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[85vw]">{sidebarContent}</div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin sidebar"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--sf-radius-sm)] text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="truncate text-sm font-medium text-[var(--sf-text-secondary)]">
              <span className="text-[var(--sf-text-muted)]">Admin / </span>
              <span className="text-[var(--sf-text-primary)]">{breadcrumb}</span>
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-[var(--sf-text-muted)]">
              {user.email} · {user.role}
            </span>
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 px-4 py-8 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
