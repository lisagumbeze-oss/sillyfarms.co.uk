import { useState } from 'react';
import type { FormEvent } from 'react';
import { Database, Lock, ShieldAlert } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { STORE_CONFIG } from '../../config/store.ts';
import { AdminApiError } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

export function AdminLoginPage() {
  const { status, user, loading, login, bootstrapSuperAdmin } = useAdminAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [bootstrapSecret, setBootstrapSecret] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bootstrapSuccess, setBootstrapSuccess] = useState<string | null>(null);

  useDocumentMeta({
    title: 'Admin Sign In | Silly Farms UK',
    description: 'Protected administration centre login for Silly Farms UK.',
    canonicalPath: '/admin/login',
  });

  if (!loading && user) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const handleLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await login(email, password);
    } catch (err) {
      setErrorMessage(
        err instanceof AdminApiError ? err.message : 'Unable to sign in.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setBootstrapSuccess(null);
    try {
      await bootstrapSuperAdmin({
        bootstrapSecret,
        fullName,
        email,
        password,
      });
      setBootstrapSuccess(
        'First SUPER_ADMIN created. You can now sign in with your new credentials.'
      );
      setBootstrapSecret('');
      setPassword('');
    } catch (err) {
      setErrorMessage(
        err instanceof AdminApiError ? err.message : 'Bootstrap failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--sf-bg-canvas)] px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-[var(--font-display)] text-2xl font-semibold text-[var(--sf-text-primary)]"
          >
            <img
              src="/icons/silly-farms-mark.svg"
              alt=""
              aria-hidden="true"
              className="h-7 w-7 rounded-[var(--sf-radius-sm)]"
            />
            <span>{STORE_CONFIG.name}</span>
          </Link>
          <p className="text-xs font-medium text-[var(--sf-text-muted)]">
            Administration &amp; Compliance Governance Centre
          </p>
        </div>

        <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 sm:p-8 space-y-6">
          {loading ? (
            <p className="text-sm text-[var(--sf-text-secondary)] text-center py-6">
              Checking PostgreSQL persistence status...
            </p>
          ) : !status?.databaseConfigured || !status?.databaseConnected ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-status-pending-bg)] p-4 text-xs leading-relaxed text-[var(--sf-status-pending)]">
                <Database className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-1.5">
                  <p className="font-semibold">
                    Persistent PostgreSQL Database Not Yet Activated
                  </p>
                  <p>
                    {!status?.databaseConfigured
                      ? 'DATABASE_URL is not configured in server environment secrets. The storefront continues to operate safely in Preview Mode.'
                      : 'DATABASE_URL is set, but the server could not establish a PostgreSQL connection. Verify your connection string and run migrations.'}
                  </p>
                </div>
              </div>

              <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-4 text-xs text-[var(--sf-text-secondary)] space-y-2">
                <p className="font-semibold text-[var(--sf-text-primary)]">
                  Activation Steps
                </p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Configure server secret <code className="font-mono">DATABASE_URL</code></li>
                  <li>Run <code className="font-mono">npm run db:migrate</code></li>
                  <li>Run <code className="font-mono">npm run db:bootstrap-admin</code> (or set <code className="font-mono">ADMIN_BOOTSTRAP_SECRET</code>)</li>
                </ol>
              </div>

              <Link
                to="/"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] text-sm font-medium text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)]"
              >
                Return to Storefront Preview
              </Link>
            </div>
          ) : status.bootstrapRequired ? (
            <div className="space-y-5">
              <div className="flex items-start gap-2.5 rounded-[var(--sf-radius-md)] border border-[var(--sf-status-pending)]/30 bg-[var(--sf-status-pending-bg)] p-3.5 text-xs text-[var(--sf-status-pending)]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold text-[var(--sf-text-primary)]">
                    Administrator Bootstrap Required (0 Admins Configured)
                  </p>
                  <p className="text-[var(--sf-text-secondary)] leading-relaxed">
                    No <strong className="text-[var(--sf-text-primary)]">SUPER_ADMIN</strong> account exists in Neon PostgreSQL yet. Complete the one-time operator bootstrap before accessing product curation or storefront publishing.
                  </p>
                </div>
              </div>

              {!status.bootstrapSecretConfigured ? (
                <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-4 text-xs text-[var(--sf-text-secondary)] space-y-2.5">
                  <p className="font-semibold text-[var(--sf-text-primary)]">
                    Secure Bootstrap Options
                  </p>
                  <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                    <li>
                      <strong className="text-[var(--sf-text-primary)]">Web Bootstrap Form:</strong> Configure <code className="font-mono">ADMIN_BOOTSTRAP_SECRET</code> (min 12 chars) in server environment variables, restart or redeploy, then submit the form here.
                    </li>
                    <li>
                      <strong className="text-[var(--sf-text-primary)]">CLI Bootstrap:</strong> Set <code className="font-mono">ADMIN_BOOTSTRAP_NAME</code>, <code className="font-mono">ADMIN_BOOTSTRAP_EMAIL</code>, and <code className="font-mono">ADMIN_BOOTSTRAP_PASSWORD</code> in server environment and run <code className="font-mono">npm run db:bootstrap-admin</code>.
                    </li>
                  </ol>
                </div>
              ) : (
                <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="bootstrap-secret" className="block text-xs font-semibold">
                      Server Bootstrap Secret
                    </label>
                    <input
                      id="bootstrap-secret"
                      type="password"
                      required
                      value={bootstrapSecret}
                      onChange={(e) => setBootstrapSecret(e.target.value)}
                      className="min-h-[44px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="bootstrap-name" className="block text-xs font-semibold">
                      Full Name
                    </label>
                    <input
                      id="bootstrap-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="min-h-[44px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="bootstrap-email" className="block text-xs font-semibold">
                      Admin Email
                    </label>
                    <input
                      id="bootstrap-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="min-h-[44px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="bootstrap-password" className="block text-xs font-semibold">
                      Password (12+ chars, upper, lower, number, symbol)
                    </label>
                    <input
                      id="bootstrap-password"
                      type="password"
                      required
                      minLength={12}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="min-h-[44px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3.5 text-sm"
                    />
                  </div>
                  {errorMessage ? (
                    <p role="alert" className="text-xs text-[var(--sf-status-blocked)]">
                      {errorMessage}
                    </p>
                  ) : null}
                  <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                    {submitting ? 'Bootstrapping...' : 'Create First SUPER_ADMIN'}
                  </Button>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sf-text-primary)]">
                <Lock className="h-4 w-4 text-[var(--sf-accent-primary)]" aria-hidden="true" />
                <h1>Administrator Sign In</h1>
              </div>

              {bootstrapSuccess ? (
                <p
                  role="status"
                  className="rounded-[var(--sf-radius-md)] bg-[var(--sf-status-approved-bg)] p-3 text-xs text-[var(--sf-status-approved)]"
                >
                  {bootstrapSuccess}
                </p>
              ) : null}

              <div className="space-y-1.5">
                <label htmlFor="admin-login-email" className="block text-xs font-semibold">
                  Email Address
                </label>
                <input
                  id="admin-login-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-[44px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3.5 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-login-password" className="block text-xs font-semibold">
                  Password
                </label>
                <input
                  id="admin-login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-[44px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3.5 text-sm"
                />
              </div>

              {errorMessage ? (
                <p role="alert" className="text-xs text-[var(--sf-status-blocked)]">
                  {errorMessage}
                </p>
              ) : null}

              <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                {submitting ? 'Signing In...' : 'Sign In'}
              </Button>

              <div className="pt-2 text-center">
                <Link
                  to="/"
                  className="text-xs font-medium text-[var(--sf-text-muted)] hover:text-[var(--sf-text-primary)]"
                >
                  Return to Public Storefront
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
