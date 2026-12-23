import { useEffect, useMemo } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import rawQuestionPlan from '../../../seo/question-plan.json' with { type: 'json' };
import rawQuickAnswerManifest from '../../../seo/quick-answer-manifest.json' with { type: 'json' };
import { Container } from '../ui/Container.tsx';

export interface PlannedQuestion {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
  readonly linkLabel?: string;
  readonly linkTo?: string;
  readonly type: string;
  readonly intent: string;
  readonly answerSource: string;
}

const PLAN_PAGES = (
  rawQuestionPlan as { pages: Record<string, readonly PlannedQuestion[]> }
).pages;

const QUICK_ANSWERS = (
  rawQuickAnswerManifest as {
    entries: Record<
      string,
      { status: string; question: string; answer: string }
    >;
  }
).entries;

export interface QuestionFaqSectionProps {
  readonly pageKey: string;
  readonly fallbackKey?: string;
  readonly kicker?: string;
  readonly heading?: string;
  readonly productName?: string;
  readonly packSize?: string;
  readonly quickAnswerKey?: string;
  readonly includeSchema?: boolean;
  readonly maxItems?: number;
  readonly extraItems?: readonly {
    readonly id: string;
    readonly question: string;
    readonly answer: string;
    readonly linkLabel?: string;
    readonly linkTo?: string;
  }[];
}

function interpolate(
  text: string,
  productName?: string,
  packSize?: string
): string {
  let out = text;
  if (productName) {
    out = out.replaceAll('{product}', productName);
  }
  if (packSize) {
    out = out.replaceAll('{packSize}', packSize);
  }
  return out;
}

export function QuestionFaqSection({
  pageKey,
  fallbackKey = '/collections/all',
  kicker = 'Questions & Answers',
  heading = 'Frequently asked questions',
  productName,
  packSize,
  quickAnswerKey,
  includeSchema = true,
  maxItems,
  extraItems = [],
}: QuestionFaqSectionProps) {
  const items = useMemo(() => {
    const base = PLAN_PAGES[pageKey] ?? PLAN_PAGES[fallbackKey] ?? [];
    const resolvedBase = base.map((item) => ({
      id: item.id,
      question: interpolate(item.question, productName, packSize),
      answer: interpolate(item.answer, productName, packSize),
      linkLabel: item.linkLabel,
      linkTo: item.linkTo,
    }));
    const merged = [...extraItems, ...resolvedBase];
    return typeof maxItems === 'number' ? merged.slice(0, maxItems) : merged;
  }, [extraItems, fallbackKey, maxItems, packSize, pageKey, productName]);

  useEffect(() => {
    const scriptId = 'sf-question-faq-schema';
    const existing = document.getElementById(scriptId);
    if (existing) {
      existing.remove();
    }
    if (!includeSchema || items.length === 0) {
      return;
    }

    const qaKey = quickAnswerKey ?? (productName ? undefined : pageKey);
    const qaEntry = qaKey ? QUICK_ANSWERS[qaKey] : undefined;
    const quickEntity =
      qaEntry && qaEntry.status === 'done' && qaEntry.question && qaEntry.answer
        ? [
            {
              '@type': 'Question',
              name: qaEntry.question,
              acceptedAnswer: {
                '@type': 'Answer',
                text: qaEntry.answer,
              },
            },
          ]
        : [];

    const schema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        ...quickEntity,
        ...items.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      ],
    };

    const script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(schema);
    document.head.appendChild(script);

    return () => {
      document.getElementById(scriptId)?.remove();
    };
  }, [includeSchema, items]);

  if (items.length === 0) return null;

  return (
    <section
      data-qa-auto="1"
      aria-label={heading}
      className="border-t border-white/10 bg-[#050505] py-12 sm:py-16 text-white"
    >
      <Container>
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#ffd875]">
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{kicker}</span>
            </p>
            <h2 className="mt-1.5 font-anton text-2xl sm:text-3xl text-white">
              {heading}
            </h2>
          </div>
          <Link
            to="/pages/contact"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#ffd875] hover:underline underline-offset-4"
          >
            <span>Need more help? Contact us ↗</span>
          </Link>
        </div>

        <div className="divide-y divide-white/12 rounded-2xl border border-white/12 bg-[#0d0d0d]">
          {items.map((faq, idx) => (
            <details
              key={faq.id}
              open={idx === 0}
              className="group px-5 sm:px-6 py-4"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-1 text-left text-sm sm:text-base font-semibold text-white marker:content-none focus:outline-none focus-visible:text-[#ffd875]">
                <span>{faq.question}</span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-[#ffd875] transition-transform duration-150 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="mt-2.5 pb-1 text-sm leading-relaxed text-white/75 space-y-2">
                <p>{faq.answer}</p>
                {faq.linkTo && faq.linkLabel ? (
                  <Link
                    to={faq.linkTo}
                    className="inline-block text-xs font-semibold text-[#ffd875] hover:underline underline-offset-4"
                  >
                    {faq.linkLabel} →
                  </Link>
                ) : null}
              </div>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}
