import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AnnouncementBar } from '../components/layout/AnnouncementBar.tsx';
import { Footer } from '../components/layout/Footer.tsx';
import { Header } from '../components/layout/Header.tsx';
import { CartDrawer } from '../features/cart/CartDrawer.tsx';
import { AboutPage } from '../pages/AboutPage.tsx';
import { CollectionPage } from '../pages/CollectionPage.tsx';
import { ContactPage } from '../pages/ContactPage.tsx';
import { HomePage } from '../pages/HomePage.tsx';
import { NotFoundPage } from '../pages/NotFoundPage.tsx';
import { ProductPage } from '../pages/ProductPage.tsx';
import { SearchPage } from '../pages/SearchPage.tsx';
import { AdminAuditLogsPage } from '../pages/admin/AdminAuditLogsPage.tsx';
import { AdminComplianceQueuePage } from '../pages/admin/AdminComplianceQueuePage.tsx';
import { AdminComplianceReviewPage } from '../pages/admin/AdminComplianceReviewPage.tsx';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage.tsx';
import { AdminDocumentsPage } from '../pages/admin/AdminDocumentsPage.tsx';
import { AdminLoginPage } from '../pages/admin/AdminLoginPage.tsx';
import { AdminProductCreatePage } from '../pages/admin/AdminProductCreatePage.tsx';
import { AdminProductDetailPage } from '../pages/admin/AdminProductDetailPage.tsx';
import { AdminProductsPage } from '../pages/admin/AdminProductsPage.tsx';
import { AdminSettingsPage } from '../pages/admin/AdminSettingsPage.tsx';
import { AdminSuppliersPage } from '../pages/admin/AdminSuppliersPage.tsx';

function ScrollToTopOnNavigate() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}

function StorefrontRoutes() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--sf-bg-canvas)] text-[var(--sf-text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--sf-radius-md)] focus:bg-[var(--sf-accent-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <AnnouncementBar />
      <Header />

      <main id="main-content" className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/collections" element={<CollectionPage />} />
          <Route path="/collections/:slug" element={<CollectionPage />} />
          <Route path="/products/:slug" element={<ProductPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      <Footer />
      <CartDrawer />
    </div>
  );
}

export function AppRouter() {
  return (
    <>
      <ScrollToTopOnNavigate />
      <Routes>
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
        <Route path="/admin/products" element={<AdminProductsPage />} />
        <Route path="/admin/products/new" element={<AdminProductCreatePage />} />
        <Route path="/admin/products/:id" element={<AdminProductDetailPage />} />
        <Route path="/admin/suppliers" element={<AdminSuppliersPage />} />
        <Route path="/admin/compliance" element={<AdminComplianceQueuePage />} />
        <Route path="/admin/compliance/:id" element={<AdminComplianceReviewPage />} />
        <Route path="/admin/documents" element={<AdminDocumentsPage />} />
        <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
        <Route path="/admin/settings" element={<AdminSettingsPage />} />
        <Route path="/*" element={<StorefrontRoutes />} />
      </Routes>
    </>
  );
}
