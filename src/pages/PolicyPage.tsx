import { Link } from 'react-router-dom';
import { QuickAnswer } from '../components/seo/QuickAnswer.tsx';
import { Container } from '../components/ui/Container.tsx';
import { REFERENCE_POLICIES } from '../data/referenceContent.ts';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';

interface PolicyPageProps {
  policySlug: 'shipping-policy' | 'refund-policy' | 'privacy-policy' | 'terms-of-service';
}

export function PolicyPage({ policySlug }: PolicyPageProps) {
  const policy = REFERENCE_POLICIES[policySlug];

  useDocumentMeta({
    title: `${policy.title} | Silly Farms UK`,
    description: `${policy.title} for Silly Farms UK (sillyfarms.co.uk).`,
    canonicalPath: `/policies/${policySlug}`,
  });

  return (
    <div className="bg-black py-12 lg:py-16 text-white">
      <Container className="max-w-4xl space-y-8">
        <div className="space-y-3 border-b border-white/12 pb-6">
          <nav aria-label="Breadcrumb" className="text-xs text-white/50 space-x-2">
            <Link to="/" className="hover:text-white">
              Home
            </Link>
            <span>/</span>
            <span className="text-white">{policy.title}</span>
          </nav>

          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ffd875]">
            Silly Farms UK · Store Policies
          </p>
          <h1 className="font-anton text-4xl sm:text-5xl text-white">{policy.title}</h1>
        </div>

        {policySlug === 'shipping-policy' || policySlug === 'refund-policy' ? (
          <QuickAnswer pageKey={`/policies/${policySlug}`} includeSchema />
        ) : null}

        <div className="rounded-2xl border border-white/12 bg-[#0e0e0e] p-6 sm:p-8 space-y-4 text-sm leading-relaxed text-white/80">
          {policy.paragraphs.map((paragraph, idx) => {
            const isHeading =
              paragraph.length < 70 &&
              (paragraph === paragraph.toUpperCase() ||
                /^SECTION \d+/i.test(paragraph) ||
                /^(Processing Times|Shipping Methods|Delivery Estimates|Order Tracking|Addresses|International|Lost, Stolen|Split Shipments|Restrictions|Contact|Damages and issues|Exceptions|Exchanges|Refunds|Personal Information|How We Use|Cookies|Your Rights)/i.test(
                  paragraph
                ));
            return isHeading ? (
              <h2
                key={idx}
                className="pt-4 font-sans text-base font-bold text-[#ffd875]"
              >
                {paragraph}
              </h2>
            ) : (
              <p key={idx}>{paragraph}</p>
            );
          })}
        </div>
      </Container>
    </div>
  );
}
