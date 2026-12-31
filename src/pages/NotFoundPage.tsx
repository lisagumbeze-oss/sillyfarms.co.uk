import { Link } from 'react-router-dom';
import { ContactChannelButtons } from '../components/contact/ContactChannelButtons.tsx';
import { Container } from '../components/ui/Container.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';

export function NotFoundPage() {
  useDocumentMeta({
    title: 'Page Not Found | Silly Farms UK',
    description: 'The requested Silly Farms UK page could not be found.',
    canonicalPath: '/404',
  });

  return (
    <Container className="py-20">
      <EmptyState
        kicker="404"
        title="Page Not Found"
        description="The page you requested does not exist or has moved within the Silly Farms UK storefront."
        action={
          <div className="flex flex-col items-center gap-4">
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-5 text-sm font-medium text-[var(--sf-btn-primary-text)] hover:bg-[var(--sf-accent-primary-hover)] transition-colors"
              >
                Return Home
              </Link>
              <Link
                to="/collections"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-5 text-sm font-medium text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] transition-colors"
              >
                Browse Collections
              </Link>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <span className="text-xs text-[var(--sf-text-muted)]">Need help finding a product?</span>
              <ContactChannelButtons
                variant="card"
                location="not_found"
                pageType="404"
                linkParams={{ context: '404', path: '/404', pageTitle: 'Page Not Found' }}
              />
            </div>
          </div>
        }
      />
    </Container>
  );
}
