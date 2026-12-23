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

interface PaymentSettingsDto {
  bankTransferEnabled: boolean;
  bankMinOrderMinorUnits: number;
  bankAccountName: string;
  bankSortCode: string;
  bankAccountNumber: string;
  bankIban: string;
  bankInstructions: string;
  cryptoEnabled: boolean;
  cryptoDiscountPercent: number;
  cryptoBtcAddress: string;
  cryptoEthAddress: string;
  cryptoUsdtAddress: string;
  cryptoUsdcAddress: string;
  cryptoInstructions: string;
}

interface SocialProofAdminStatus {
  readonly enabled: boolean;
  readonly mode: 'purchases' | 'fallback' | 'disabled' | 'empty';
  readonly qualifyingOrderCount: number;
  readonly minOrdersToEnablePurchases: number;
  readonly kThreshold: number;
  readonly dataWindowDays: number;
  readonly minimumDelayMinutes: number;
  readonly killSwitchActive: boolean;
  readonly counters: {
    readonly views: number;
    readonly clicks: number;
    readonly dismisses: number;
  };
  readonly previewItems: readonly {
    readonly id: string;
    readonly type: string;
    readonly productName: string;
    readonly productUrl: string;
    readonly locationLabel: string;
    readonly subtitle: string;
  }[];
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
  const [paymentForm, setPaymentForm] = useState<PaymentSettingsDto | null>(null);
  const [paymentSavedMsg, setPaymentSavedMsg] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);

  const [users, setUsers] = useState<readonly AdminUserRow[]>([]);
  const [socialProofStatus, setSocialProofStatus] = useState<SocialProofAdminStatus | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('COMPLIANCE_REVIEWER');
  const [userError, setUserError] = useState<string | null>(null);

  useDocumentMeta({
    title: 'Admin Settings | Silly Farms UK',
    description: 'Server environment posture, manual payment details, and administrator RBAC.',
    canonicalPath: '/admin/settings',
  });

  const loadSettings = useCallback(async () => {
    const [res, payRes, spRes] = await Promise.all([
      adminFetch<AdminSettingsResponse>('/api/admin/settings'),
      adminFetch<{ paymentSettings: PaymentSettingsDto }>('/api/admin/payment-settings'),
      adminFetch<SocialProofAdminStatus>('/api/admin/social-proof').catch(() => null),
    ]);
    setSettings(res);
    setPaymentForm(payRes.paymentSettings);
    if (spRes) setSocialProofStatus(spRes);
    if (hasPermission('users:manage')) {
      const usersRes = await adminFetch<{ items: AdminUserRow[] }>('/api/admin/users');
      setUsers(usersRes.items);
    }
  }, [hasPermission]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSavePaymentSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!paymentForm) return;
    setSavingPayment(true);
    setPaymentSavedMsg(null);
    setPaymentError(null);
    try {
      const updated = await adminFetch<{ paymentSettings: PaymentSettingsDto }>(
        '/api/admin/payment-settings',
        {
          method: 'PATCH',
          csrfToken,
          body: JSON.stringify(paymentForm),
        }
      );
      setPaymentForm(updated.paymentSettings);
      setPaymentSavedMsg('Manual bank transfer & crypto wallet details saved.');
    } catch (err) {
      setPaymentError(
        err instanceof AdminApiError ? err.message : 'Unable to save payment settings.'
      );
    } finally {
      setSavingPayment(false);
    }
  };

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
            System Posture, Payments &amp; Role Access
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Runtime posture, manual payment destinations, and administrator RBAC provisioning.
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
                <dd className="mt-1 font-mono font-semibold">{String(settings.previewMode)}</dd>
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
            </dl>
          </div>
        ) : null}

        {paymentForm && hasPermission('users:manage') ? (
          <form
            onSubmit={handleSavePaymentSettings}
            className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-semibold">
                Manual Payment Methods (Bank Transfer £100+ &amp; Crypto 5% Discount)
              </h2>
              <p className="text-xs text-[var(--sf-text-muted)]">
                Configure the UK bank account details and cryptocurrency wallet addresses shown to customers after placing an order.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              <div className="space-y-1">
                <label className="block font-semibold">Bank Account Name</label>
                <input
                  value={paymentForm.bankAccountName}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, bankAccountName: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold">UK Sort Code</label>
                <input
                  placeholder="00-00-00"
                  value={paymentForm.bankSortCode}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, bankSortCode: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold">UK Account Number</label>
                <input
                  placeholder="12345678"
                  value={paymentForm.bankAccountNumber}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, bankAccountNumber: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold">IBAN (Optional)</label>
                <input
                  value={paymentForm.bankIban}
                  onChange={(e) => setPaymentForm({ ...paymentForm, bankIban: e.target.value })}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold">Bank Minimum (Pence · 10000 = £100)</label>
                <input
                  type="number"
                  min={0}
                  value={paymentForm.bankMinOrderMinorUnits}
                  onChange={(e) =>
                    setPaymentForm({
                      ...paymentForm,
                      bankMinOrderMinorUnits: Number(e.target.value) || 0,
                    })
                  }
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold">Crypto Discount (%)</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={paymentForm.cryptoDiscountPercent}
                  onChange={(e) =>
                    setPaymentForm({
                      ...paymentForm,
                      cryptoDiscountPercent: Number(e.target.value) || 0,
                    })
                  }
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div className="space-y-1">
                <label className="block font-semibold">BTC Wallet Address</label>
                <input
                  placeholder="bc1..."
                  value={paymentForm.cryptoBtcAddress}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, cryptoBtcAddress: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold">ETH Wallet Address</label>
                <input
                  placeholder="0x..."
                  value={paymentForm.cryptoEthAddress}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, cryptoEthAddress: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold">USDT Wallet Address</label>
                <input
                  value={paymentForm.cryptoUsdtAddress}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, cryptoUsdtAddress: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold">USDC Wallet Address</label>
                <input
                  value={paymentForm.cryptoUsdcAddress}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, cryptoUsdcAddress: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                />
              </div>
            </div>

            {paymentError ? (
              <p role="alert" className="text-xs text-[var(--sf-status-blocked)]">
                {paymentError}
              </p>
            ) : null}
            {paymentSavedMsg ? (
              <p role="status" className="text-xs text-[var(--sf-status-approved)]">
                {paymentSavedMsg}
              </p>
            ) : null}

            <Button type="submit" variant="primary" size="sm" disabled={savingPayment}>
              {savingPayment ? 'Saving...' : 'Save Payment Settings'}
            </Button>
          </form>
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

        {socialProofStatus ? (
          <section className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Live Social Proof Notifications</h2>
                <p className="text-xs text-[var(--sf-text-muted)]">
                  Real paid/dispatched orders only ({socialProofStatus.dataWindowDays}-day window, min {socialProofStatus.minimumDelayMinutes}m delay, k-anonymity {socialProofStatus.kThreshold}). Kill switch: <code className="font-mono">SOCIAL_PROOF_ENABLED=false</code>.
                </p>
              </div>
              <span className="rounded-full border border-[var(--sf-border-strong)] px-3 py-1 text-xs font-mono">
                {socialProofStatus.killSwitchActive
                  ? 'KILL_SWITCH_OFF'
                  : socialProofStatus.mode.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] p-3">
                <p className="text-[var(--sf-text-muted)]">Qualifying Paid Orders</p>
                <p className="mt-1 text-base font-semibold font-mono">
                  {socialProofStatus.qualifyingOrderCount} / {socialProofStatus.minOrdersToEnablePurchases}
                </p>
              </div>
              <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] p-3">
                <p className="text-[var(--sf-text-muted)]">Views (Process)</p>
                <p className="mt-1 text-base font-semibold font-mono">
                  {socialProofStatus.counters.views}
                </p>
              </div>
              <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] p-3">
                <p className="text-[var(--sf-text-muted)]">Clicks (Process)</p>
                <p className="mt-1 text-base font-semibold font-mono">
                  {socialProofStatus.counters.clicks}
                </p>
              </div>
              <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] p-3">
                <p className="text-[var(--sf-text-muted)]">Dismisses (Process)</p>
                <p className="mt-1 text-base font-semibold font-mono">
                  {socialProofStatus.counters.dismisses}
                </p>
              </div>
            </div>

            {socialProofStatus.previewItems.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--sf-text-muted)]">
                  Next Eligible Notices (Read-Only Preview)
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {socialProofStatus.previewItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] px-3 py-2 text-xs"
                    >
                      <p className="font-semibold">
                        [{item.type}] {item.productName}
                      </p>
                      <p className="text-[var(--sf-text-muted)]">
                        {item.locationLabel} · {item.subtitle} · {item.productUrl}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </AdminLayout>
  );
}
