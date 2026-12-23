import { ExternalLink, Link2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import rawLinkPlan from '../../../seo/link-plan.json' with { type: 'json' };
import { Container } from '../ui/Container.tsx';

interface LinkPlanPage {
  readonly path: string;
  readonly internalLinks: readonly { target: string; anchor: string; type: string }[];
  readonly outboundLinks: readonly { url: string; label: string; rel: string }[];
}

const PLAN_PAGES = (rawLinkPlan as { pages: Record<string, LinkPlanPage> }).pages;

interface InternalLinkMeshProps {
  readonly currentPath: string;
  readonly fallbackPath?: string;
}

export function InternalLinkMesh({
  currentPath,
  fallbackPath = '/collections/all',
}: InternalLinkMeshProps) {
  const entry = PLAN_PAGES[currentPath] ?? PLAN_PAGES[fallbackPath] ?? PLAN_PAGES['/'];
  if (!entry) return null;

  return (
    <aside
      aria-label="Related Silly Farms UK guides and references"
      className="border-t border-white/10 bg-[#070707] py-8 text-white"
    >
      <Container className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-white/60">
          <Link2 className="h-3.5 w-3.5 text-[#ffd875]" aria-hidden="true" />
          <span className="font-semibold uppercase tracking-wider text-white/80">
            Explore Silly Farms UK:
          </span>
          {entry.internalLinks.map((link, idx) => (
            <span key={link.target} className="inline-flex items-center gap-2">
              {idx > 0 ? <span aria-hidden="true">·</span> : null}
              <Link
                to={link.target}
                data-autolink="1"
                className="text-[#ffd875] hover:underline underline-offset-4"
              >
                {link.anchor}
              </Link>
            </span>
          ))}
        </div>

        {entry.outboundLinks.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-white/50">
            <span className="uppercase tracking-wider text-white/60">References:</span>
            {entry.outboundLinks.map((out) => (
              <a
                key={out.url}
                href={out.url}
                target="_blank"
                rel={out.rel}
                className="inline-flex items-center gap-1 hover:text-white/85 underline underline-offset-2"
              >
                <span>{out.label}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ))}
          </div>
        ) : null}
      </Container>
    </aside>
  );
}
