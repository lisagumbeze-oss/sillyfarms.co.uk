import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import rawManifest from '../../../seo/quick-answer-manifest.json' with { type: 'json' };

interface ManifestEntry {
  readonly url: string;
  readonly status: 'done' | 'excluded';
  readonly question: string;
  readonly answer: string;
  readonly linkLabel?: string;
  readonly linkTo?: string;
}

const MANIFEST_ENTRIES = (
  rawManifest as { entries: Record<string, ManifestEntry> }
).entries;

export interface QuickAnswerProps {
  readonly pageKey: string;
  readonly fallbackKey?: string;
  readonly includeSchema?: boolean;
  readonly className?: string;
}

export function QuickAnswer({
  pageKey,
  fallbackKey = '/collections',
  includeSchema = false,
  className = '',
}: QuickAnswerProps) {
  const entry = MANIFEST_ENTRIES[pageKey] ?? MANIFEST_ENTRIES[fallbackKey];
  const isRenderable = Boolean(entry && entry.status === 'done' && entry.question && entry.answer);

  useEffect(() => {
    const scriptId = 'sf-quick-answer-schema';
    document.getElementById(scriptId)?.remove();

    if (!includeSchema || !isRenderable || !entry) {
      return;
    }

    const schema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: entry.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: entry.answer,
          },
        },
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
  }, [entry, includeSchema, isRenderable]);

  if (!isRenderable || !entry) return null;

  const safeId = pageKey.replace(/[^a-z0-9]+/gi, '-').replace(/(^-|-$)/g, '') || 'home';

  return (
    <section
      data-qa-auto="1"
      aria-labelledby={`qa-${safeId}`}
      className={`quick-answer rounded-2xl border border-white/12 border-l-4 border-l-[#ffd875] bg-[#0d0d0d] px-5 py-4 sm:px-6 sm:py-5 text-white ${className}`}
    >
      <h2
        id={`qa-${safeId}`}
        className="qa-question text-sm sm:text-base font-semibold text-white"
      >
        <span className="text-[#ffd875]">Quick answer:</span> {entry.question}
      </h2>
      <p className="qa-answer mt-1.5 text-sm sm:text-[15px] leading-relaxed text-white/80">
        {entry.answer}{' '}
        {entry.linkTo && entry.linkLabel ? (
          <Link
            to={entry.linkTo}
            className="font-semibold text-[#ffd875] hover:underline underline-offset-4"
          >
            {entry.linkLabel} →
          </Link>
        ) : null}
      </p>
    </section>
  );
}
