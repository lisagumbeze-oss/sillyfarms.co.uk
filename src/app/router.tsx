import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AgeGateModal } from '../components/layout/AgeGateModal.tsx';
import { AnnouncementBar } from '../components/layout/AnnouncementBar.tsx';
import { ContactIconSprite } from '../components/contact/ContactIconSprite.tsx';
import { ContactPageProvider } from '../components/contact/ContactPageContext.tsx';
import { FloatingContactDock } from '../components/contact/FloatingContactDock.tsx';
import { Footer } from '../components/layout/Footer.tsx';
import { Header } from '../components/layout/Header.tsx';
import { InternalLinkMesh } from '../components/seo/InternalLinkMesh.tsx';
import { CartDrawer } from '../features/cart/CartDrawer.tsx';
import { SocialProofToast } from '../features/socialProof/SocialProofToast.tsx';
import { HomePage } from '../pages/HomePage.tsx';

// Lazy-load secondary storefront pages so the initial landing bundle stays small & fast
const AboutPage = lazy(() => import('../pages/AboutPage.tsx').then((m) => ({ default: m.AboutPage })));
const BlogIndexPage = lazy(() => import('../pages/BlogIndexPage.tsx').then((m) => ({ default: m.BlogIndexPage })));
const BlogPostPage = lazy(() => import('../pages/BlogPostPage.tsx').then((m) => ({ default: m.BlogPostPage })));
const CheckoutPage = lazy(() => import('../pages/CheckoutPage.tsx').then((m) => ({ default: m.CheckoutPage })));
const CoasPage = lazy(() => import('../pages/CoasPage.tsx').then((m) => ({ default: m.CoasPage })));
const CollectionPage = lazy(() => import('../pages/CollectionPage.tsx').then((m) => ({ default: m.CollectionPage })));
const ContactPage = lazy(() => import('../pages/ContactPage.tsx').then((m) => ({ default: m.ContactPage })));
const DealsPage = lazy(() => import('../pages/DealsPage.tsx').then((m) => ({ default: m.DealsPage })));
const HowToPayCryptoPage = lazy(() => import('../pages/HowToPayCryptoPage.tsx').then((m) => ({ default: m.HowToPayCryptoPage })));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage.tsx').then((m) => ({ default: m.NotFoundPage })));
const PolicyPage = lazy(() => import('../pages/PolicyPage.tsx').then((m) => ({ default: m.PolicyPage })));
const ProductPage = lazy(() => import('../pages/ProductPage.tsx').then((m) => ({ default: m.ProductPage })));
const SearchPage = lazy(() => import('../pages/SearchPage.tsx').then((m) => ({ default: m.SearchPage })));
const WholesalePage = lazy(() => import('../pages/WholesalePage.tsx').then((m) => ({ default: m.WholesalePage })));

// Lazy-load all Admin pages so shoppers never download the Admin bundle
const AdminAuditLogsPage = lazy(() => import('../pages/admin/AdminAuditLogsPage.tsx').then((m) => ({ default: m.AdminAuditLogsPage })));
const AdminBlogPage = lazy(() => import('../pages/admin/AdminBlogPage.tsx').then((m) => ({ default: m.AdminBlogPage })));
const AdminCatalogueImportDashboardPage = lazy(() => import('../pages/admin/AdminCatalogueImportDashboardPage.tsx').then((m) => ({ default: m.AdminCatalogueImportDashboardPage })));
const AdminCollectionsPage = lazy(() => import('../pages/admin/AdminCollectionsPage.tsx').then((m) => ({ default: m.AdminCollectionsPage })));
const AdminComplianceQueuePage = lazy(() => import('../pages/admin/AdminComplianceQueuePage.tsx').then((m) => ({ default: m.AdminComplianceQueuePage })));
const AdminComplianceReviewPage = lazy(() => import('../pages/admin/AdminComplianceReviewPage.tsx').then((m) => ({ default: m.AdminComplianceReviewPage })));
const AdminDashboardPage = lazy(() => import('../pages/admin/AdminDashboardPage.tsx').then((m) => ({ default: m.AdminDashboardPage })));
const AdminDocumentsPage = lazy(() => import('../pages/admin/AdminDocumentsPage.tsx').then((m) => ({ default: m.AdminDocumentsPage })));
const AdminImportBatchesPage = lazy(() => import('../pages/admin/AdminImportBatchesPage.tsx').then((m) => ({ default: m.AdminImportBatchesPage })));
const AdminImportDuplicatesPage = lazy(() => import('../pages/admin/AdminImportDuplicatesPage.tsx').then((m) => ({ default: m.AdminImportDuplicatesPage })));
const AdminImportHistoryPage = lazy(() => import('../pages/admin/AdminImportHistoryPage.tsx').then((m) => ({ default: m.AdminImportHistoryPage })));
const AdminImportMappingPage = lazy(() => import('../pages/admin/AdminImportMappingPage.tsx').then((m) => ({ default: m.AdminImportMappingPage })));
const AdminImportReviewPage = lazy(() => import('../pages/admin/AdminImportReviewPage.tsx').then((m) => ({ default: m.AdminImportReviewPage })));
const AdminLoginPage = lazy(() => import('../pages/admin/AdminLoginPage.tsx').then((m) => ({ default: m.AdminLoginPage })));
const AdminOrdersPage = lazy(() => import('../pages/admin/AdminOrdersPage.tsx').then((m) => ({ default: m.AdminOrdersPage })));
const AdminProductCreatePage = lazy(() => import('../pages/admin/AdminProductCreatePage.tsx').then((m) => ({ default: m.AdminProductCreatePage })));
const AdminProductDetailPage = lazy(() => import('../pages/admin/AdminProductDetailPage.tsx').then((m) => ({ default: m.AdminProductDetailPage })));
const AdminProductsPage = lazy(() => import('../pages/admin/AdminProductsPage.tsx').then((m) => ({ default: m.AdminProductsPage })));
const AdminSettingsPage = lazy(() => import('../pages/admin/AdminSettingsPage.tsx').then((m) => ({ default: m.AdminSettingsPage })));
const AdminSuppliersPage = lazy(() => import('../pages/admin/AdminSuppliersPage.tsx').then((m) => ({ default: m.AdminSuppliersPage })));

function RouteFallback() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center text-xs text-white/50">
      Loading...
    </div>
  );
}

function ScrollToTopOnNavigate() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    // Always guarantee body scroll is never left locked across route changes
    document.body.style.overflow = '';
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'auto' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return null;
}

function StorefrontRoutes() {
  const { pathname } = useLocation();
  const showLinkMesh = !['/checkout', '/cart', '/search'].some((p) => pathname.startsWith(p));

  return (
    <ContactPageProvider>
      <div className="sf-storefront relative flex min-h-screen flex-col bg-[var(--sf-bg-canvas)] text-[var(--sf-text-primary)]">
        <ContactIconSprite />
        <div id="page-top-anchor" tabIndex={-1} className="sr-only outline-none" />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--sf-radius-md)] focus:bg-[var(--sf-accent-primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-black"
        >
          Skip to main content
        </a>

      <AnnouncementBar />
      <Header />

      <main id="main-content" className="flex-1">
        <Suspense fallback={<RouteFallback />}>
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
            <Route path="/blog" element={<BlogIndexPage />} />
            <Route path="/blog/:slug" element={<BlogPostPage />} />
            <Route path="/how-to-pay-with-crypto" element={<HowToPayCryptoPage />} />
            <Route path="/how-to-pay-with-moonpay" element={<HowToPayCryptoPage />} />
            <Route path="/buy-crypto" element={<HowToPayCryptoPage />} />
            <Route path="/wholesale" element={<WholesalePage />} />
            <Route path="/deals" element={<DealsPage />} />
            <Route path="/christmas-sale" element={<Navigate to="/deals" replace />} />
            <Route path="/winter-sale" element={<Navigate to="/deals" replace />} />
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
        </Suspense>
      </main>

      {showLinkMesh ? <InternalLinkMesh currentPath={pathname} /> : null}
      <Footer />
      <FloatingContactDock />
      <CartDrawer />
      <SocialProofToast />
      <AgeGateModal />
      </div>
    </ContactPageProvider>
  );
}

function SmartsuppRouteGuard() {
  const { pathname } = useLocation();
  const isAdminRoute = /^(\/[a-z]{2})?\/admin(\/|$)/i.test(pathname);

  useEffect(() => {
    const smartsupp = (window as unknown as { smartsupp?: (...args: unknown[]) => void }).smartsupp;
    if (isAdminRoute) {
      document.documentElement.setAttribute('data-hide-smartsupp', 'true');
      try {
        smartsupp?.('chat:close');
        smartsupp?.('chat:hide');
      } catch {
        // ignore if Smartsupp is still initializing
      }
    } else {
      document.documentElement.removeAttribute('data-hide-smartsupp');
      try {
        smartsupp?.('chat:show');
      } catch {
        // ignore if Smartsupp is still initializing
      }
    }
  }, [isAdminRoute]);

  return null;
}

export function AppRouter() {
  return (
    <>
      <ScrollToTopOnNavigate />
      <SmartsuppRouteGuard />
      <Suspense fallback={<div className="min-h-screen bg-[#faf9f6]" />}>
        <Routes>
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/admin/" element={<Navigate to="/admin/dashboard" replace />} />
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
          <Route path="/admin/blog" element={<AdminBlogPage />} />
          <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route path="/admin/catalogue/import" element={<AdminCatalogueImportDashboardPage />} />
          <Route path="/admin/catalogue/import/batches" element={<AdminImportBatchesPage />} />
          <Route path="/admin/catalogue/import/review" element={<AdminImportReviewPage />} />
          <Route path="/admin/catalogue/import/duplicates" element={<AdminImportDuplicatesPage />} />
          <Route path="/admin/catalogue/import/mapping" element={<AdminImportMappingPage />} />
          <Route path="/admin/catalogue/import/history" element={<AdminImportHistoryPage />} />
          <Route path="/admin/*" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/*" element={<StorefrontRoutes />} />
        </Routes>
      </Suspense>
    </>
  );
}
