import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AgeGateModal } from '../components/layout/AgeGateModal.tsx';
import { AnnouncementBar } from '../components/layout/AnnouncementBar.tsx';
import { Footer } from '../components/layout/Footer.tsx';
import { Header } from '../components/layout/Header.tsx';
import { CartDrawer } from '../features/cart/CartDrawer.tsx';
import { AboutPage } from '../pages/AboutPage.tsx';
import { CheckoutPage } from '../pages/CheckoutPage.tsx';
import { CoasPage } from '../pages/CoasPage.tsx';
import { CollectionPage } from '../pages/CollectionPage.tsx';
import { ContactPage } from '../pages/ContactPage.tsx';
import { HomePage } from '../pages/HomePage.tsx';
import { NotFoundPage } from '../pages/NotFoundPage.tsx';
import { PolicyPage } from '../pages/PolicyPage.tsx';
import { ProductPage } from '../pages/ProductPage.tsx';
import { SearchPage } from '../pages/SearchPage.tsx';
import { AdminAuditLogsPage } from '../pages/admin/AdminAuditLogsPage.tsx';
import { AdminCatalogueImportDashboardPage } from '../pages/admin/AdminCatalogueImportDashboardPage.tsx';
import { AdminCollectionsPage } from '../pages/admin/AdminCollectionsPage.tsx';
import { AdminComplianceQueuePage } from '../pages/admin/AdminComplianceQueuePage.tsx';
import { AdminComplianceReviewPage } from '../pages/admin/AdminComplianceReviewPage.tsx';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage.tsx';
import { AdminDocumentsPage } from '../pages/admin/AdminDocumentsPage.tsx';
import { AdminImportBatchesPage } from '../pages/admin/AdminImportBatchesPage.tsx';
import { AdminImportDuplicatesPage } from '../pages/admin/AdminImportDuplicatesPage.tsx';
import { AdminImportHistoryPage } from '../pages/admin/AdminImportHistoryPage.tsx';
import { AdminImportMappingPage } from '../pages/admin/AdminImportMappingPage.tsx';
import { AdminImportReviewPage } from '../pages/admin/AdminImportReviewPage.tsx';
import { AdminLoginPage } from '../pages/admin/AdminLoginPage.tsx';
import { AdminOrdersPage } from '../pages/admin/AdminOrdersPage.tsx';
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
    <div className="sf-storefront flex min-h-screen flex-col bg-[var(--sf-bg-canvas)] text-[var(--sf-text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--sf-radius-md)] focus:bg-[var(--sf-accent-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-black"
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
          <Route path="/pages/coas" element={<CoasPage />} />
          <Route path="/pages/getsilly" element={<CoasPage />} />
          <Route path="/coas" element={<CoasPage />} />
          <Route path="/pages/contact" element={<ContactPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route
            path="/policies/shipping-policy"
            element={<PolicyPage policySlug="shipping-policy" />}
          />
          <Route
            path="/policies/refund-policy"
            element={<PolicyPage policySlug="refund-policy" />}
          />
          <Route
            path="/policies/privacy-policy"
            element={<PolicyPage policySlug="privacy-policy" />}
          />
          <Route
            path="/policies/terms-of-service"
            element={<PolicyPage policySlug="terms-of-service" />}
          />
          <Route path="/account" element={<Navigate to="/" replace />} />
          <Route path="/account/*" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      <Footer />
      <CartDrawer />
      <AgeGateModal />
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
        <Route path="/admin/orders" element={<AdminOrdersPage />} />
        <Route path="/admin/products" element={<AdminProductsPage />} />
        <Route path="/admin/products/new" element={<AdminProductCreatePage />} />
        <Route path="/admin/products/:id" element={<AdminProductDetailPage />} />
        <Route path="/admin/collections" element={<AdminCollectionsPage />} />
        <Route path="/admin/suppliers" element={<AdminSuppliersPage />} />
        <Route path="/admin/compliance" element={<AdminComplianceQueuePage />} />
        <Route path="/admin/compliance/:id" element={<AdminComplianceReviewPage />} />
        <Route path="/admin/documents" element={<AdminDocumentsPage />} />
        <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
        <Route path="/admin/settings" element={<AdminSettingsPage />} />
        <Route path="/admin/catalogue/import" element={<AdminCatalogueImportDashboardPage />} />
        <Route path="/admin/catalogue/import/batches" element={<AdminImportBatchesPage />} />
        <Route path="/admin/catalogue/import/review" element={<AdminImportReviewPage />} />
        <Route path="/admin/catalogue/import/duplicates" element={<AdminImportDuplicatesPage />} />
        <Route path="/admin/catalogue/import/mapping" element={<AdminImportMappingPage />} />
        <Route path="/admin/catalogue/import/history" element={<AdminImportHistoryPage />} />
        <Route path="/*" element={<StorefrontRoutes />} />
      </Routes>
    </>
  );
}
