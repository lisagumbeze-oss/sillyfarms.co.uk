export interface NavLinkItem {
  readonly label: string;
  readonly to: string;
}

export interface FooterLinkGroup {
  readonly heading: string;
  readonly links: readonly NavLinkItem[];
}

export const ANNOUNCEMENT_CONFIG = {
  id: 'preview-mode-notice-v2',
  message:
    'UK Storefront Preview — Purchasing and checkout remain locked while product compliance reviews are completed.',
  ctaLabel: 'How verification works',
  ctaTo: '/about#compliance',
} as const;

export const PRIMARY_NAV_LINKS: readonly NavLinkItem[] = [
  { label: 'Collections', to: '/collections' },
  { label: 'Our Story', to: '/about' },
  { label: 'Standards', to: '/about#compliance' },
  { label: 'Contact', to: '/contact' },
] as const;

export const FOOTER_LINK_GROUPS: readonly FooterLinkGroup[] = [
  {
    heading: 'Catalogue',
    links: [
      { label: 'Home', to: '/' },
      { label: 'All Collections', to: '/collections' },
      { label: 'Search Storefront', to: '/search' },
    ],
  },
  {
    heading: 'Company',
    links: [
      { label: 'Our Story', to: '/about' },
      { label: 'Contact & Enquiries', to: '/contact' },
    ],
  },
  {
    heading: 'Standards & Policies',
    links: [
      { label: 'Verification Pillars', to: '/about#compliance' },
      { label: 'Preview Mode Notice', to: '/about#preview-mode' },
    ],
  },
] as const;
