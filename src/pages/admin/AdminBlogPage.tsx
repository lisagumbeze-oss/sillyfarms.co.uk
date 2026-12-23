import { Calendar, CheckCircle2, FileText, ShieldAlert, Zap } from 'lucide-react';
import rawBlogConfig from '../../../seo/blog.config.json' with { type: 'json' };
import rawBlogPosts from '../../../seo/blog-posts.json' with { type: 'json' };
import rawCalendar from '../../../seo/content-calendar.json' with { type: 'json' };
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface CalendarEntry {
  readonly week: number;
  readonly publishAt: string;
  readonly topicId: string;
  readonly title: string;
  readonly keyword: string;
  readonly contentType: string;
  readonly targetPage: string;
  readonly status: string;
  readonly url: string;
  readonly wordCount: number;
  readonly gatePassed: boolean;
  readonly gateErrors: readonly string[];
  readonly promotionChecklist: readonly string[];
}

const CONFIG = rawBlogConfig as {
  enabled: boolean;
  postsPerWeek: number;
  publishDays: readonly string[];
  publishTime: string;
  timezone: string;
  requireApproval: boolean;
};

const POSTS = (rawBlogPosts as { posts: readonly { slug: string }[] }).posts;
const ENTRIES = (rawCalendar as { entries: readonly CalendarEntry[] }).entries;

export function AdminBlogPage() {
  useDocumentMeta({
    title: 'Auto Blog & 12-Week Calendar | Silly Farms UK Admin',
    description: 'PM visibility dashboard for automated blog scheduling, quality gates, and 12-week calendar.',
    canonicalPath: '/admin/blog',
    noIndex: true,
  });

  const publishedCount = ENTRIES.filter((e) => e.status === 'published').length;
  const quarantinedEntries = ENTRIES.filter((e) => e.status === 'quarantined');
  const thisWeekEntries = ENTRIES.filter((e) => e.week === 1);

  return (
    <AdminLayout breadcrumb="Auto Blog & Calendar">
      <div className="space-y-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              Auto-Blog Engine &amp; 12-Week Content Calendar
            </h1>
            <p className="text-sm text-[var(--sf-text-secondary)]">
              Cadence: {CONFIG.postsPerWeek} posts/week ({CONFIG.publishDays.join(', ')} at {CONFIG.publishTime} {CONFIG.timezone})
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-4 py-2 text-xs font-semibold">
            <Zap
              className={`h-4 w-4 ${CONFIG.enabled ? 'text-emerald-500' : 'text-amber-500'}`}
              aria-hidden="true"
            />
            <span>
              Kill Switch: {CONFIG.enabled ? 'ENABLED (Auto-Publish Active)' : 'PAUSED'}
            </span>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-1">
            <p className="text-xs text-[var(--sf-text-muted)]">Published Posts</p>
            <p className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              {Math.max(POSTS.length, publishedCount)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-1">
            <p className="text-xs text-[var(--sf-text-muted)]">12-Week Planned Queue</p>
            <p className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              {ENTRIES.length} topics
            </p>
          </div>
          <div className="rounded-xl border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-1">
            <p className="text-xs text-[var(--sf-text-muted)]">Quarantined (Failed Gate)</p>
            <p className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              {quarantinedEntries.length}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-1">
            <p className="text-xs text-[var(--sf-text-muted)]">Approval Mode</p>
            <p className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              {CONFIG.requireApproval ? 'Manual' : 'Auto (Gates)'}
            </p>
          </div>
        </div>

        {/* Week 1 PM Promotion Focus */}
        <section className="rounded-xl border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[var(--sf-accent-primary)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--sf-text-primary)]">
              Week 1 Posts &amp; PM Promotion Checklist
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {thisWeekEntries.map((item) => (
              <div
                key={item.topicId}
                className="rounded-lg border border-[var(--sf-border-hairline)] p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[var(--sf-text-muted)]">
                    {item.publishAt.slice(0, 10)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.status}
                  </span>
                </div>
                <p className="text-sm font-semibold text-[var(--sf-text-primary)]">{item.title}</p>
                <ul className="space-y-1 text-xs text-[var(--sf-text-secondary)]">
                  {item.promotionChecklist.map((step, i) => (
                    <li key={i}>• {step}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Full 12-Week Calendar Table */}
        <section className="rounded-xl border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] overflow-hidden">
          <div className="border-b border-[var(--sf-border-hairline)] px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[var(--sf-accent-primary)]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--sf-text-primary)]">
                Full 12-Week Publishing Schedule (36 Topics)
              </h2>
            </div>
            <span className="text-xs text-[var(--sf-text-muted)]">
              Kill switch: set BLOG_AUTOMATION_ENABLED=false
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-subtle)] text-[var(--sf-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Week</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Keyword</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                {ENTRIES.map((row) => (
                  <tr key={row.topicId}>
                    <td className="px-4 py-3 font-mono">W{row.week}</td>
                    <td className="px-4 py-3 font-mono">{row.publishAt.slice(0, 10)}</td>
                    <td className="px-4 py-3 font-medium text-[var(--sf-text-primary)]">
                      {row.title}
                    </td>
                    <td className="px-4 py-3 text-[var(--sf-text-secondary)]">{row.keyword}</td>
                    <td className="px-4 py-3 font-mono">{row.targetPage}</td>
                    <td className="px-4 py-3">
                      {row.status === 'quarantined' ? (
                        <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                          quarantined
                        </span>
                      ) : (
                        <span className="font-semibold text-[var(--sf-text-primary)]">
                          {row.status}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
