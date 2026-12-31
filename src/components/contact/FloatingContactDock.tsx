import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  buildContactChannelHref,
  CONTACT_CHANNELS_CONFIG,
  encodeContactItemsParam,
  getEnabledContactChannels,
  isContactExcludedPath,
  trackContactClick,
  type ContactChannel,
  type ContactLinkParams,
} from '../../config/contactChannels.ts';
import { useCart } from '../../features/cart/CartContext.tsx';
import { useContactPageContext } from './ContactPageContext.tsx';

function getDockChannelClasses(
  channel: ContactChannel,
  iconStyle: 'brand' | 'mono' | 'themed'
): string {
  if (iconStyle === 'mono') {
    return 'bg-[#1a1a1a]/95 text-white border border-white/25 hover:bg-[#2a2a2a]';
  }
  if (iconStyle === 'themed') {
    return 'bg-[#ffd875] text-black hover:bg-[#ffe59c]';
  }
  return channel === 'whatsapp'
    ? 'bg-[#25D366] text-white hover:bg-[#1ebe5d]'
    : 'bg-[#229ED9] text-white hover:bg-[#1b8cc2]';
}

export function FloatingContactDock() {
  const { pathname } = useLocation();
  const { isOpen: isCartOpen, summary } = useCart();
  const { activeContext } = useContactPageContext();
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const excluded = isContactExcludedPath(pathname);
  const channels = getEnabledContactChannels();
  const backToTopEnabled = CONTACT_CHANNELS_CONFIG.dock.backToTop;
  const scrollThreshold = CONTACT_CHANNELS_CONFIG.dock.showAfterScrollPx || 300;
  const dockSide = CONTACT_CHANNELS_CONFIG.dock.side === 'right' ? 'right' : 'left';

  // IntersectionObserver on a top sentinel (no scroll listener)
  useEffect(() => {
    if (!backToTopEnabled || excluded) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setShowBackToTop(!entry.isIntersecting);
        }
      },
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [backToTopEnabled, excluded, pathname]);

  // Hide dock whenever any modal, drawer, or mobile menu ([aria-modal="true"]) is open
  useEffect(() => {
    const checkModals = () => {
      setModalOpen(Boolean(document.querySelector('[aria-modal="true"]')));
    };
    checkModals();
    const observer = new MutationObserver(checkModals);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal'] });
    return () => observer.disconnect();
  }, []);

  if (excluded || (channels.length === 0 && !backToTopEnabled)) {
    return null;
  }

  const isHiddenByOverlay = isCartOpen || modalOpen;

  // Build page-aware link params for the dock
  let linkParams: ContactLinkParams;
  let productName: string | undefined;
  let productId: string | undefined;
  let category: string | undefined;
  let pageType: string;

  if (activeContext) {
    linkParams = { ...activeContext.linkParams, location: 'dock' };
    productName = activeContext.productName;
    productId = activeContext.productId;
    category = activeContext.category;
    pageType = activeContext.pageType ?? 'product';
  } else if (pathname.startsWith('/checkout') && summary.items.length > 0) {
    linkParams = {
      context: 'cart',
      items: encodeContactItemsParam(
        summary.items.map((i) => ({
          productSlug: i.productSlug,
          variantId: i.variantId,
          quantity: i.quantity,
        }))
      ),
      location: 'dock',
    };
    pageType = 'checkout';
  } else if (pathname.startsWith('/wholesale')) {
    linkParams = { context: 'wholesale', path: pathname, location: 'dock' };
    pageType = 'wholesale';
  } else if (
    pathname.startsWith('/how-to-pay-with-crypto') ||
    pathname.startsWith('/how-to-pay-with-moonpay') ||
    pathname.startsWith('/buy-crypto')
  ) {
    linkParams = { context: 'crypto', path: pathname, location: 'dock' };
    pageType = 'crypto';
  } else {
    linkParams = {
      context: pathname.startsWith('/contact') || pathname.startsWith('/pages/contact') ? 'contact' : 'general',
      path: pathname,
      pageTitle: typeof document !== 'undefined' ? document.title.replace(/\s*\|\s*Silly Farms UK$/i, '') : undefined,
      location: 'dock',
    };
    pageType = pathname === '/' ? 'home' : 'page';
  }

  const handleBackToTop = () => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });

    const topTarget =
      document.getElementById('page-top-anchor') ?? document.getElementById('main-content');
    if (topTarget instanceof HTMLElement) {
      topTarget.focus({ preventScroll: true });
    }
  };

  const hasMobileBarOffset = Boolean(activeContext?.mobileBottomOffsetPx);

  return (
    <>
      {/* Top sentinel for IntersectionObserver (zero layout impact) */}
      <div
        ref={sentinelRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 w-px"
        style={{ height: `${scrollThreshold}px` }}
      />

      <aside
        aria-label="Chat with us and back to top"
        aria-hidden={isHiddenByOverlay}
        style={{
          bottom: 'calc(env(safe-area-inset-bottom, 0px) + var(--floating-bottom-offset, 16px))',
          ...(dockSide === 'left' ? { left: '16px' } : { right: '16px' }),
        }}
        className={`fixed z-[35] flex flex-col items-center gap-2.5 transition-opacity duration-150 motion-reduce:transition-none ${
          hasMobileBarOffset ? 'sf-has-mobile-bar' : ''
        } ${
          isHiddenByOverlay ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        {channels.map((channel) => {
          const href = buildContactChannelHref(channel, linkParams);
          const ariaLabel = productName
            ? channel === 'whatsapp'
              ? `Chat on WhatsApp about ${productName}`
              : `Message us on Telegram about ${productName}`
            : channel === 'whatsapp'
            ? 'Chat on WhatsApp'
            : 'Message us on Telegram';

          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              tabIndex={isHiddenByOverlay ? -1 : 0}
              aria-label={ariaLabel}
              title={ariaLabel}
              onClick={() =>
                trackContactClick({
                  channel,
                  location: 'dock',
                  productId,
                  category,
                  pageType,
                })
              }
              className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full shadow-[0_6px_20px_rgba(0,0,0,0.45)] ring-1 ring-white/15 transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd875] focus-visible:ring-offset-2 focus-visible:ring-offset-black ${getDockChannelClasses(
                channel,
                CONTACT_CHANNELS_CONFIG.iconStyle
              )}`}
            >
              <svg className="h-5 w-5 sm:h-[22px] sm:w-[22px]" aria-hidden="true">
                <use href={`#sf-icon-${channel}`} />
              </svg>
            </a>
          );
        })}

        {/* Reserved slot for Back to top so dock never jumps */}
        {backToTopEnabled ? (
          <div className="h-11 w-11 sm:h-12 sm:w-12">
            <button
              type="button"
              onClick={handleBackToTop}
              aria-label="Back to top"
              title="Back to top"
              tabIndex={showBackToTop && !isHiddenByOverlay ? 0 : -1}
              aria-hidden={!showBackToTop || isHiddenByOverlay}
              className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-white/25 bg-[#121212]/95 text-white shadow-[0_6px_20px_rgba(0,0,0,0.45)] backdrop-blur-sm transition-[opacity,transform] duration-150 hover:-translate-y-0.5 hover:border-[#ffd875] hover:text-[#ffd875] motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd875] focus-visible:ring-offset-2 focus-visible:ring-offset-black cursor-pointer ${
                showBackToTop ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
              }`}
            >
              <svg className="h-5 w-5" aria-hidden="true">
                <use href="#sf-icon-arrow-up" />
              </svg>
            </button>
          </div>
        ) : null}
      </aside>
    </>
  );
}
