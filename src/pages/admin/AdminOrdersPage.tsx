import { useCallback, useEffect, useState } from 'react';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';
import { formatMinorGBP } from '../../utils/currency.ts';

interface AdminOrderItem {
  readonly id: string;
  readonly orderNumber: string;
  readonly status: 'AWAITING_PAYMENT' | 'PAYMENT_SUBMITTED' | 'PAID' | 'DISPATCHED' | 'CANCELLED';
  readonly paymentMethod: 'BANK_TRANSFER' | 'CRYPTO';
  readonly cryptoCurrency: string | null;
  readonly paymentReference: string | null;
  readonly customerName: string;
  readonly customerEmail: string;
  readonly customerPhone: string | null;
  readonly shippingAddressLine1: string;
  readonly shippingAddressLine2: string | null;
  readonly shippingCity: string;
  readonly shippingPostcode: string;
  readonly subtotalMinorUnits: number;
  readonly bundleDiscountMinorUnits: number;
  readonly cryptoDiscountMinorUnits: number;
  readonly shippingMinorUnits: number;
  readonly totalMinorUnits: number;
  readonly itemsJson: Array<{
    readonly productName: string;
    readonly variantTitle: string;
    readonly quantity: number;
    readonly lineTotalMinorUnits: number;
  }>;
  readonly createdAt: string;
}

const ORDER_STATUSES = [
  'AWAITING_PAYMENT',
  'PAYMENT_SUBMITTED',
  'PAID',
  'DISPATCHED',
  'CANCELLED',
] as const;

export function AdminOrdersPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const [orders, setOrders] = useState<readonly AdminOrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useDocumentMeta({
    title: 'Orders | Silly Farms UK Admin',
    description: 'Manage manual bank transfer and cryptocurrency storefront orders.',
    canonicalPath: '/admin/orders',
  });

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch<{ items: AdminOrderItem[] }>('/api/admin/orders');
      setOrders(res.items);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleStatusChange = async (orderId: string, status: AdminOrderItem['status']) => {
    setUpdatingId(orderId);
    setError(null);
    try {
      await adminFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({ status }),
      });
      await loadOrders();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to update status.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <AdminLayout breadcrumb="Orders">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              Manual Payment Orders
            </h1>
            <p className="text-sm text-[var(--sf-text-secondary)]">
              Bank transfer (£100+ minimum) and Cryptocurrency (all amounts, 5% discount) customer orders.
            </p>
          </div>
          <span className="rounded-full border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-3 py-1 text-xs font-mono">
            {orders.length} total orders
          </span>
        </div>

        {error ? (
          <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-status-blocked)]/30 bg-[var(--sf-status-blocked-bg)] p-3 text-xs text-[var(--sf-status-blocked)]">
            {error}
          </div>
        ) : null}

        {loading ? (
          <p className="text-sm text-[var(--sf-text-muted)]">Loading orders...</p>
        ) : orders.length === 0 ? (
          <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-8 text-center text-sm text-[var(--sf-text-muted)]">
            No customer orders have been placed yet.
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <div
                key={order.id}
                className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--sf-border-hairline)] pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[var(--sf-text-primary)]">
                        {order.orderNumber}
                      </span>
                      <span className="rounded-full bg-[var(--sf-bg-subtle)] px-2.5 py-0.5 text-[11px] font-semibold">
                        {order.paymentMethod === 'CRYPTO'
                          ? `CRYPTO (${order.cryptoCurrency ?? 'BTC'} · -5%)`
                          : 'BANK TRANSFER'}
                      </span>
                      <span className="text-xs text-[var(--sf-text-muted)]">
                        {new Date(order.createdAt).toLocaleString('en-GB')}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--sf-text-secondary)]">
                      {order.customerName} · {order.customerEmail}
                      {order.customerPhone ? ` · ${order.customerPhone}` : ''}
                    </p>
                    <p className="text-xs text-[var(--sf-text-muted)]">
                      Ship to: {order.shippingAddressLine1}
                      {order.shippingAddressLine2 ? `, ${order.shippingAddressLine2}` : ''},{' '}
                      {order.shippingCity}, {order.shippingPostcode}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span className="text-lg font-bold tabular-nums text-[var(--sf-text-primary)]">
                      {formatMinorGBP(order.totalMinorUnits)}
                    </span>
                    {hasPermission('products:write') ? (
                      <select
                        value={order.status}
                        disabled={updatingId === order.id}
                        onChange={(e) =>
                          handleStatusChange(order.id, e.target.value as AdminOrderItem['status'])
                        }
                        className="min-h-[34px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-2.5 text-xs font-mono"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-mono text-xs">{order.status}</span>
                    )}
                  </div>
                </div>

                {order.paymentReference ? (
                  <div className="rounded-[var(--sf-radius-sm)] bg-[var(--sf-status-pending-bg)] px-3 py-2 text-xs text-[var(--sf-status-pending)]">
                    <strong>Submitted Payment Ref / TX Hash:</strong>{' '}
                    <span className="font-mono break-all">{order.paymentReference}</span>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  <ul className="space-y-1 text-[var(--sf-text-secondary)]">
                    {order.itemsJson.map((item, idx) => (
                      <li key={idx}>
                        {item.quantity}× <strong>{item.productName}</strong> ({item.variantTitle}) —{' '}
                        <span className="font-mono">{formatMinorGBP(item.lineTotalMinorUnits)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="space-y-1 text-[var(--sf-text-muted)] sm:text-right font-mono">
                    <p>Subtotal: {formatMinorGBP(order.subtotalMinorUnits)}</p>
                    {order.bundleDiscountMinorUnits > 0 ? (
                      <p>Bundle discount: -{formatMinorGBP(order.bundleDiscountMinorUnits)}</p>
                    ) : null}
                    {order.cryptoDiscountMinorUnits > 0 ? (
                      <p>Crypto 5% discount: -{formatMinorGBP(order.cryptoDiscountMinorUnits)}</p>
                    ) : null}
                    <p>
                      UK Shipping:{' '}
                      {order.shippingMinorUnits === 0
                        ? 'FREE'
                        : formatMinorGBP(order.shippingMinorUnits)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
