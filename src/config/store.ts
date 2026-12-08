export const STORE_CONFIG = {
  name: 'Silly Farms UK',
  shortName: 'Silly Farms',
  domain: 'sillyfarms.co.uk',
  baseUrl: 'https://www.sillyfarms.co.uk',
  email: 'info@sillyfarms.co.uk',
  locale: 'en-GB' as const,
  ogLocale: 'en_GB' as const,
  currency: 'GBP' as const,
  currencySymbol: '£',
  countryCode: 'GB' as const,
  previewDefaults: {
    previewMode: true,
    liveCheckoutEnabled: false,
    defaultPageSize: 9,
  },
  seoDefaults: {
    titleSuffix: 'Silly Farms UK',
    defaultDescription:
      'Silly Farms UK — an independent British botanical and pantry storefront designed around transparent product information, supplier provenance, and compliance-first retail standards.',
  },
  editorialContent: {
    hero: {
      eyebrow: 'United Kingdom · Independent Botanical & Pantry Storefront',
      headline: 'Botanical craft and everyday pantry staples, built on verified standards.',
      subheadline:
        'Silly Farms UK is preparing a considered British catalogue of botanical preparations, culinary pantry goods, and refillable glass and ceramic vessels. Every listing publishes only once provenance, ingredients, and compliance checks are confirmed.',
      primaryCtaLabel: 'Explore Collections',
      primaryCtaTo: '/collections',
      secondaryCtaLabel: 'Our Standards',
      secondaryCtaTo: '/about',
      previewFootnote:
        'Storefront Preview Mode is active. Live checkout and payment processing remain locked until product verification completes.',
    },
    collectionsSection: {
      kicker: 'Departments',
      title: 'Explore by Collection',
      description:
        'Three foundational British retail departments arranged for clear browsing, refillable formats, and full ingredient visibility.',
    },
    featuredSection: {
      kicker: 'Verified Catalogue',
      title: 'Curated Releases',
      description:
        'Only products that pass full supplier verification, labelling review, and compliance approval appear as public releases.',
      emptyTitle: 'Initial Releases Awaiting Compliance Sign-Off',
      emptyDescription:
        'No unverified or pending items are presented as live stock during Preview Mode. Approved British botanical and pantry releases will appear here once their supplier and labelling checks are finalised.',
    },
    brandIntro: {
      kicker: 'British Botanical Retail',
      title: 'Measured sourcing, plain-spoken labels, and durable vessels.',
      bodyPrimary:
        'Silly Farms UK was founded around a straightforward retail principle: customers deserve clear answers about where everyday pantry and botanical goods come from, how they are packaged, and what goes into them.',
      bodySecondary:
        'Rather than rushing unverified listings onto the shelf, our storefront enforces an explicit separation between draft preparation and public publication. When a product is published here, its origin, allergens, and supporting records have been formally reviewed.',
      ctaLabel: 'Read our story & approach',
      ctaTo: '/about',
    },
    standardsSection: {
      kicker: 'Storefront Principles',
      title: 'Four Pillars Before Publication',
      description:
        'Our product architecture organises every future release around four transparent disclosure areas—without making premature certification or laboratory claims.',
      pillars: [
        {
          index: '01',
          title: 'Product Information',
          description:
            'Structured descriptions, net weights, SKU references, and clear UK GBP (£) pricing presented without inflated comparison claims.',
        },
        {
          index: '02',
          title: 'Ingredient Transparency',
          description:
            'Dedicated schedules for full ingredient breakdowns, declared UK allergens, cross-contamination notes, and nutritional applicability.',
        },
        {
          index: '03',
          title: 'Supplier Information',
          description:
            'Explicit supplier onboarding status and country-of-origin fields tracked on every SKU before public catalogue eligibility.',
        },
        {
          index: '04',
          title: 'Supporting Documentation',
          description:
            'Structured readiness for specification sheets, food-contact declarations, and batch records once verified by compliance reviewers.',
        },
      ],
    },
    newsletter: {
      kicker: 'Opening Dispatch',
      title: 'Receive notice when verified releases open.',
      description:
        'Leave an email address to test our launch interest form. During Preview Mode no external mailing provider is connected and no automated marketing emails are dispatched.',
      consentLabel:
        'I understand this form records a local preview acknowledgement only and that no live mailing list is currently active.',
      placeholder: 'you@example.co.uk',
      submitLabel: 'Request Opening Notice',
      successMessage:
        'Preview acknowledgement recorded locally for this session. No external mailing list is active until commercial launch.',
    },
    footer: {
      blurb:
        'An independent United Kingdom botanical and pantry storefront designed with clear labelling, supplier accountability, and compliance-first publishing.',
      ukNote:
        'Operated for the United Kingdom market in GBP (£). Commercial trading, delivery tariffs, and VAT schedules remain offline in Preview Mode.',
    },
  },
} as const;
