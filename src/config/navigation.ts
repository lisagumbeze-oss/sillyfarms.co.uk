export interface NavLinkItem {
  readonly label: string;
  readonly to: string;
}

export interface FooterLinkGroup {
  readonly heading: string;
  readonly links: readonly NavLinkItem[];
}

export const ANNOUNCEMENT_CONFIG = {
  id: 'uk-bundle-shipping-v1',
  message: 'Free UK shipping on £300+ · Buy 4, get 1 free · Buy 7, get 3 free',
  ctaLabel: 'Build your bundle',
  ctaTo: '/#mix-bundle',
} as const;

export const PRIMARY_NAV_LINKS: readonly NavLinkItem[] = [
  { label: 'Chocolate', to: '/collections/silly-bars' },
  { label: 'Gummies', to: '/collections/gummies' },
  { label: 'Silly Tabs', to: '/collections/silly-tabs' },
  { label: 'Clothing', to: '/collections/clothing' },
  { label: 'Wholesale', to: '/wholesale' },
  { label: 'Deals', to: '/deals' },
  { label: 'Lab reports', to: '/pages/coas' },
] as const;

export const MORE_MENU_GROUPS = {
  browse: [
    { label: 'Home', to: '/' },
    { label: 'All Products', to: '/collections/all' },
    { label: 'Chocolates', to: '/collections/silly-bars' },
    { label: 'Dubai Chocolate', to: '/products/dubai-chocolate' },
    { label: 'Gummies', to: '/collections/gummies' },
    { label: 'Silly Tabs', to: '/collections/silly-tabs' },
  ],
  clothing: [
    { label: 'All Clothing', to: '/collections/clothing' },
    { label: 'Silly Lover (T-Shirt)', to: '/products/silly-shirt' },
    { label: 'Silly Smoke (T-Shirt)', to: '/products/silly-smoke' },
    { label: 'Silly Stars (T-Shirt)', to: '/products/silly-stars' },
  ],
  info: [
    { label: 'Lab reports (COAs)', to: '/pages/coas' },
    { label: 'Wholesale & Bulk', to: '/wholesale' },
    { label: 'Winter Deals', to: '/deals' },
    { label: 'Buy Crypto (5% OFF)', to: '/how-to-pay-with-crypto' },
    { label: 'Blog & Guides', to: '/blog' },
    { label: 'Our Story', to: '/about' },
    { label: 'Contact', to: '/pages/contact' },
  ],
} as const;

export const FOOTER_LINK_GROUPS: readonly FooterLinkGroup[] = [
  {
    heading: 'Shop',
    links: [
      { label: 'Shop all', to: '/collections/all' },
      { label: 'Dubai Chocolate', to: '/products/dubai-chocolate' },
      { label: 'Chocolate', to: '/collections/silly-bars' },
      { label: 'Silly Tabs', to: '/collections/silly-tabs' },
      { label: 'Gummies', to: '/collections/gummies' },
      { label: 'Clothing', to: '/collections/clothing' },
      { label: 'Wholesale & Bulk', to: '/wholesale' },
      { label: 'Winter Deals', to: '/deals' },
    ],
  },
  {
    heading: 'Help',
    links: [
      { label: 'Buy Crypto (5% OFF)', to: '/how-to-pay-with-crypto' },
      { label: 'FAQs', to: '/#farm-faq' },
      { label: 'Contact us', to: '/pages/contact' },
      { label: 'Lab reports (COAs)', to: '/pages/coas' },
      { label: 'Blog & Guides', to: '/blog' },
      { label: 'About Silly Farms UK', to: '/about' },
    ],
  },
  {
    heading: 'Policies',
    links: [
      { label: 'Shipping Policy', to: '/policies/shipping-policy' },
      { label: 'Refund Policy', to: '/policies/refund-policy' },
      { label: 'Privacy Policy', to: '/policies/privacy-policy' },
      { label: 'Terms of Service', to: '/policies/terms-of-service' },
    ],
  },
] as const;
