export const STORE_CONFIG = {
  name: 'Silly Farms UK',
  shortName: 'Silly Farms',
  domain: 'sillyfarms.co.uk',
  baseUrl: 'https://sillyfarms.co.uk',
  email: 'info@sillyfarms.co.uk',
  whatsappUrl: 'https://wa.me/447456046099',
  locale: 'en-GB' as const,
  ogLocale: 'en_GB' as const,
  currency: 'GBP' as const,
  currencySymbol: '£',
  countryCode: 'GB' as const,
  previewDefaults: {
    previewMode: true,
    liveCheckoutEnabled: false,
    defaultPageSize: 12,
  },
  seoDefaults: {
    titleSuffix: 'Silly Farms UK',
    defaultDescription:
      'Elevate your day with Silly Farms UK premium, lab-tested mushroom chocolate bars, gummies, Silly Tabs, and apparel.',
  },
  editorialContent: {
    hero: {
      eyebrow: 'Buy 4, get 1 free · Buy 7, get 3 free',
      headline: 'Mushroom chocolate, gummies & Silly Tabs',
      subheadline: 'Mix and match your favorites across chocolate bars, fruit gummies, and Silly Tabs.',
      primaryCtaLabel: 'Build your bundle',
      primaryCtaTo: '/#mix-bundle',
      secondaryCtaLabel: 'Shop singles',
      secondaryCtaTo: '/collections/all',
      previewFootnote:
        'Lab-tested formulations · Free UK shipping on £300+ · Adults 18+ only.',
    },
    collectionsSection: {
      kicker: 'Shop by category',
      title: 'Explore Silly Farms Collections',
      description:
        'Signature mushroom chocolate bars, bold fruit gummies, fast-dissolving Silly Tabs, and official heavyweight tees.',
    },
    featuredSection: {
      kicker: 'Customer Favorites',
      title: 'Best Sellers',
      description:
        'Our most popular bars, gummies, and Silly Tabs—crafted with transparent ingredients and published lab reports.',
      emptyTitle: 'Catalogue Loading',
      emptyDescription: 'Our collections are currently updating. Please refresh in a moment.',
    },
    brandIntro: {
      kicker: 'Taste the Difference',
      title: 'Bold flavors, clean nootropic blends, and published lab reports.',
      bodyPrimary:
        'Every Silly Farms bar, gummy bag, and Silly Tabs pack pairs signature confectionary craft with our proprietary Lion’s Mane, Reishi, Cordyceps, Chaga, and Rhodiola Rosea blend.',
      bodySecondary:
        'Browse full ingredient lists, allergen declarations, and independent Certificates of Analysis across all 25 consumable flavors right from our storefront.',
      ctaLabel: 'View Lab Reports (COAs)',
      ctaTo: '/pages/coas',
    },
    standardsSection: {
      kicker: 'How Bundles & Quality Work',
      title: 'Four Pillars of Silly Farms UK',
      description:
        'Every product on Silly Farms UK includes transparent pricing in GBP (£), ingredient disclosures, and batch lab reports.',
      pillars: [
        {
          index: '01',
          title: 'Mix & Match Bundles',
          description:
            'Buy 4 items in the same category and get 1 free, or buy 7 and get 3 free across chocolate, gummies, or Silly Tabs.',
        },
        {
          index: '02',
          title: 'Full Ingredient Labels',
          description:
            'Clear pack counts, ingredient lists, and UK allergen disclosures visible on every product card and page.',
        },
        {
          index: '03',
          title: 'Published Lab Reports',
          description:
            'Independent Certificates of Analysis (COAs) available for every chocolate bar, gummy flavor, and Silly Tabs pack.',
        },
        {
          index: '04',
          title: 'UK Pricing & Delivery',
          description:
            'Clear GBP (£) retail pricing with free UK shipping on orders over £300 and fast 1–3 business day processing.',
        },
      ],
    },
    newsletter: {
      kicker: 'Stay Updated',
      title: 'New drops, seasonal flavors & bundle alerts.',
      description:
        'Join the Silly Farms UK dispatch list for restocks, limited apparel drops, and new flavor launches.',
      consentLabel:
        'I confirm I am 18+ and would like to receive Silly Farms UK product announcements.',
      placeholder: 'you@example.co.uk',
      submitLabel: 'Join List',
      successMessage:
        'Thank you — your email has been noted for upcoming Silly Farms UK product dispatches.',
    },
    footer: {
      blurb:
        'TASTE THE DIFFERENCE — Premium mushroom chocolate bars, gummies, Silly Tabs, and apparel for the United Kingdom.',
      ukNote:
        'UK shipping available · Free delivery on £300+ · Adults 18+ only. The statements made regarding these products have not been evaluated by UK or international medical authorities.',
    },
  },
} as const;
