import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface AdminSettingsResponse {
  readonly storeName: string;
  readonly storeDomain: string;
  readonly businessEmail: string;
  readonly previewMode: boolean;
  readonly liveCheckoutEnabled: boolean;
  readonly databaseConfigured: boolean;
  readonly databaseConnected: boolean;
  readonly databaseSsl: string;
  readonly databasePoolSize: number;
  readonly appliedMigrations?: number;
  readonly emailNotificationsEnabled?: boolean;
  readonly resendConfigured?: boolean;
  readonly resendWebhookConfigured?: boolean;
  readonly blobStorageConfigured?: boolean;
  readonly vercelRuntime?: boolean;
}

interface AdminUserRow {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly role: string;
  readonly accountStatus: string;
}

export function AdminSettingsPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const [settings, setSettings] = useState<AdminSettingsResponse | null>(null);
  const [users, setUsers] = useState<readonly AdminUserRow[]>([]);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('COMPLIANCE_REVIEWER');
  const [userError, setUserError] = useState<string | null>(null);

  useDocumentMeta({
    title: 'Admin Settings | Silly Farms UK',
    description: 'Server environment posture and administrator role management.',
    canonicalPath: '/admin/settings',
  });

  const loadSettings = useCallback(async () => {
    const res = await adminFetch<AdminSettingsResponse>('/api/admin/settings');
    setSettings(res);
    if (hasPermission('users:manage')) {
      const usersRes = await adminFetch<{ items: AdminUserRow[] }>('/api/admin/users');
      setUsers(usersRes.items);
    }
  }, [hasPermission]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleCreateUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setUserError(null);
    try {
      await adminFetch('/api/admin/users', {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({ fullName, email, password, role }),
      });
      setFullName('');
      setEmail('');
      setPassword('');
      await loadSettings();
    } catch (err) {
      setUserError(err instanceof AdminApiError ? err.message : 'Unable to add user.');
    }
  };

  return (
    <AdminLayout breadcrumb="Settings">
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
            System Posture &amp; Role Access
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Read-only runtime flags and administrator RBAC provisioning.
          </p>
        </div>

        {settings ? (
          <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6">
            <h2 className="text-base font-semibold mb-4">Server Configuration</h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <dt className="text-[var(--sf-text-muted)]">Storefront</dt>
                <dd className="mt-1 font-semibold">
                  {settings.storeName} ({settings.storeDomain})
                </dd>
              </div>
              <div>
                <dt className="text-[var(--sf-text-muted)]">Preview Mode</dt>
                <dd className="mt-1 font-mono font-semibold">
                  {String(settings.previewMode)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--sf-text-muted)]">Live Checkout</dt>
                <dd className="mt-1 font-mono font-semibold">
                  {String(settings.liveCheckoutEnabled)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--sf-text-muted)]">PostgreSQL Connected</dt>
                <dd className="mt-1 font-mono font-semibold">
                  {String(settings.databaseConnected)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--sf-text-muted)]">Pool Size / SSL</dt>
                <dd className="mt-1 font-mono">
                  {settings.databasePoolSize} / {settings.databaseSsl}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--sf-text-muted)]">Migrations Applied</dt>
                <dd className="mt-1 font-mono font-semibold">
                  {settings.appliedMigrations ?? 0}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--sf-text-muted)]">Email Notifications Enabled</dt>
                <dd className="mt-1 font-mono font-semibold">
                  {String(Boolean(settings.emailNotificationsEnabled))}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--sf-text-muted)]">Resend SDK / Webhook Configured</dt>
                <dd className="mt-1 font-mono">
                  {String(Boolean(settings.resendConfigured))} / {String(Boolean(settings.resendWebhookConfigured))}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--sf-text-muted)]">Vercel Private Blob Configured</dt>
                <dd className="mt-1 font-mono font-semibold">
                  {String(Boolean(settings.blobStorageConfigured))}
                </dd>
              </div>
            </dl>
          </div>
        ) : null}

        {hasPermission('users:manage') ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleCreateUser}
              className="lg:col-span-5 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-4"
            >
              <h2 className="text-base font-semibold">Provision Administrator</h2>
              <div className="space-y-1">
                <label htmlFor="u-name" className="block text-xs font-semibold">
                  Full Name
                </label>
                <input
                  id="u-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="u-email" className="block text-xs font-semibold">
                  Email
                </label>
                <input
                  id="u-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="u-role" className="block text-xs font-semibold">
                  Role
                </label>
                <select
                  id="u-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs"
                >
                  <option value="COMPLIANCE_REVIEWER">COMPLIANCE_REVIEWER</option>
                  <option value="CATALOGUE_MANAGER">CATALOGUE_MANAGER</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="SUPPORT">SUPPORT</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="u-pass" className="block text-xs font-semibold">
                  Initial Password (12+ chars)
                </label>
                <input
                  id="u-pass"
                  type="password"
                  required
                  minLength={12}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>
              {userError ? (
                <p role="alert" className="text-xs text-[var(--sf-status-blocked)]">
                  {userError}
                </p>
              ) : null}
              <Button type="submit" variant="primary" size="sm">
                Create Admin User
              </Button>
            </form>

            <div className="lg:col-span-7 overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] font-semibold text-[var(--sf-text-muted)]">
                  <tr>
                    <th className="px-4 py-3">Administrator</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{u.fullName}</p>
                        <p className="text-[var(--sf-text-muted)]">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 font-mono">{u.role}</td>
                      <td className="px-4 py-3 font-mono">{u.accountStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>
    </AdminLayout>
  );
}
