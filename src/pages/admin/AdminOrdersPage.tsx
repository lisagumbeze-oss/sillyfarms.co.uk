import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Pencil, Trash2, Mail, Send, Clock, X } from 'lucide-react';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { OrderUpdateComposerModal } from '../../features/admin/OrderUpdateComposerModal.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';
import { formatMinorGBP } from '../../utils/currency.ts';

type OrderStatusType =
  | 'AWAITING_PAYMENT'
  | 'PAYMENT_SUBMITTED'
  | 'PAID'
  | 'PROCESSING'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

interface AdminOrderItem {
  readonly id: string;
  readonly orderNumber: string;
  readonly status: OrderStatusType;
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
  readonly shippingCountry: string;
  readonly orderNotes: string | null;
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

const ORDER_STATUSES: readonly OrderStatusType[] = [
  'AWAITING_PAYMENT',
  'PAYMENT_SUBMITTED',
  'PAID',
  'PROCESSING',
  'DISPATCHED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED',
];

export function AdminOrdersPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const [orders, setOrders] = useState<readonly AdminOrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [composerOrder, setComposerOrder] = useState<{
    order: AdminOrderItem;
    tab: 'compose' | 'timeline';
  } | null>(null);

  // Edit modal state
  const [editingOrder, setEditingOrder] = useState<AdminOrderItem | null>(null);
  const [editForm, setEditForm] = useState({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    shippingAddressLine1: '',
    shippingAddressLine2: '',
    shippingCity: '',
    shippingPostcode: '',
    shippingCountry: 'United Kingdom',
    paymentReference: '',
    orderNotes: '',
    status: 'AWAITING_PAYMENT' as OrderStatusType,
  });
  const [savingEdit, setSavingEdit] = useState(false);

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

  const handleStatusChange = async (orderId: string, status: OrderStatusType) => {
    setUpdatingId(orderId);
    setError(null);
    setActionNotice(null);
    try {
      await adminFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({ status }),
      });
      await loadOrders();
      setActionNotice(`Order status updated to ${status}.`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to update status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const openEditModal = (order: AdminOrderItem) => {
    setEditingOrder(order);
    setEditForm({
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone ?? '',
      shippingAddressLine1: order.shippingAddressLine1,
      shippingAddressLine2: order.shippingAddressLine2 ?? '',
      shippingCity: order.shippingCity,
      shippingPostcode: order.shippingPostcode,
      shippingCountry: order.shippingCountry || 'United Kingdom',
      paymentReference: order.paymentReference ?? '',
      orderNotes: order.orderNotes ?? '',
      status: order.status,
    });
  };

  const handleSaveEdit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingOrder) return;
    setSavingEdit(true);
    setError(null);
    setActionNotice(null);
    try {
      await adminFetch(`/api/admin/orders/${editingOrder.id}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({
          customerName: editForm.customerName,
          customerEmail: editForm.customerEmail,
          customerPhone: editForm.customerPhone || undefined,
          shippingAddressLine1: editForm.shippingAddressLine1,
          shippingAddressLine2: editForm.shippingAddressLine2 || null,
          shippingCity: editForm.shippingCity,
          shippingPostcode: editForm.shippingPostcode,
          shippingCountry: editForm.shippingCountry,
          paymentReference: editForm.paymentReference || null,
          orderNotes: editForm.orderNotes || null,
          status: editForm.status,
        }),
      });
      setActionNotice(`Order ${editingOrder.orderNumber} updated.`);
      setEditingOrder(null);
      await loadOrders();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to save order edits.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteOrder = async (order: AdminOrderItem) => {
    if (
      !window.confirm(
        `Delete order ${order.orderNumber} (${order.customerEmail}) permanently? This cannot be undone.`
      )
    ) {
      return;
    }
    setUpdatingId(order.id);
    setError(null);
    setActionNotice(null);
    try {
      await adminFetch(`/api/admin/orders/${order.id}`, {
        method: 'DELETE',
        csrfToken,
      });
      setActionNotice(`Order ${order.orderNumber} deleted.`);
      await loadOrders();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to delete order.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleResendEmail = async (order: AdminOrderItem) => {
    setUpdatingId(order.id);
    setError(null);
    setActionNotice(null);
    try {
      await adminFetch(`/api/admin/orders/${order.id}/resend-email`, {
        method: 'POST',
        csrfToken,
      });
      setActionNotice(`Customer email resent for ${order.orderNumber}.`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to resend email.');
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

        {actionNotice ? (
          <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-status-approved)]/30 bg-[var(--sf-status-approved-bg)] p-3 text-xs text-[var(--sf-status-approved)]">
            {actionNotice}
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
                      {order.shippingCity}, {order.shippingPostcode}, {order.shippingCountry}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span className="text-lg font-bold tabular-nums text-[var(--sf-text-primary)]">
                      {formatMinorGBP(order.totalMinorUnits)}
                    </span>
                    {hasPermission('products:write') ? (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <select
                          value={order.status}
                          disabled={updatingId === order.id}
                          onChange={(e) =>
                            handleStatusChange(order.id, e.target.value as OrderStatusType)
                          }
                          className="min-h-[34px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-2.5 text-xs font-mono"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => openEditModal(order)}
                          disabled={updatingId === order.id}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-2.5 text-xs font-medium hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResendEmail(order)}
                          disabled={updatingId === order.id}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-2.5 text-xs font-medium hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Resend</span>
                        </button>
                        {hasPermission('orders:email_customer') ? (
                          <button
                            type="button"
                            onClick={() => setComposerOrder({ order, tab: 'compose' })}
                            disabled={updatingId === order.id}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--sf-radius-sm)] bg-[var(--sf-accent-primary)] px-2.5 text-xs font-semibold text-black hover:opacity-90 cursor-pointer"
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Send Update</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setComposerOrder({ order, tab: 'timeline' })}
                          disabled={updatingId === order.id}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-2.5 text-xs font-medium hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
                        >
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Timeline</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(order)}
                          disabled={updatingId === order.id}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[var(--sf-radius-sm)] border border-[var(--sf-status-blocked)]/40 bg-[var(--sf-status-blocked-bg)] px-2.5 text-xs font-medium text-[var(--sf-status-blocked)] hover:opacity-90 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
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
                      <p>Discount / Savings: -{formatMinorGBP(order.bundleDiscountMinorUnits)}</p>
                    ) : null}
                    {order.cryptoDiscountMinorUnits > 0 ? (
                      <p>Crypto 5% discount: -{formatMinorGBP(order.cryptoDiscountMinorUnits)}</p>
                    ) : null}
                    <p>
                      Shipping ({order.shippingCountry}):{' '}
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

      {/* Edit Order Modal */}
      {editingOrder ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-order-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--sf-border-hairline)] pb-3">
              <h2 id="edit-order-title" className="text-lg font-semibold">
                Edit Order {editingOrder.orderNumber}
              </h2>
              <button
                type="button"
                aria-label="Close edit dialog"
                onClick={() => setEditingOrder(null)}
                className="rounded-full p-1.5 hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold mb-1">Customer Name</label>
                  <input
                    required
                    value={editForm.customerName}
                    onChange={(e) => setEditForm({ ...editForm, customerName: e.target.value })}
                    className="h-9 w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Customer Email</label>
                  <input
                    required
                    type="email"
                    value={editForm.customerEmail}
                    onChange={(e) => setEditForm({ ...editForm, customerEmail: e.target.value })}
                    className="h-9 w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Phone</label>
                  <input
                    value={editForm.customerPhone}
                    onChange={(e) => setEditForm({ ...editForm, customerPhone: e.target.value })}
                    className="h-9 w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Status</label>
                  <select
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm({ ...editForm, status: e.target.value as OrderStatusType })
                    }
                    className="h-9 w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                  >
                    {ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Address Line 1</label>
                <input
                  required
                  value={editForm.shippingAddressLine1}
                  onChange={(e) =>
                    setEditForm({ ...editForm, shippingAddressLine1: e.target.value })
                  }
                  className="h-9 w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-semibold mb-1">City</label>
                  <input
                    required
                    value={editForm.shippingCity}
                    onChange={(e) => setEditForm({ ...editForm, shippingCity: e.target.value })}
                    className="h-9 w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Postcode / ZIP</label>
                  <input
                    required
                    value={editForm.shippingPostcode}
                    onChange={(e) => setEditForm({ ...editForm, shippingPostcode: e.target.value })}
                    className="h-9 w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Country</label>
                  <input
                    required
                    value={editForm.shippingCountry}
                    onChange={(e) => setEditForm({ ...editForm, shippingCountry: e.target.value })}
                    className="h-9 w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Payment Reference / TX Hash</label>
                <input
                  value={editForm.paymentReference}
                  onChange={(e) => setEditForm({ ...editForm, paymentReference: e.target.value })}
                  className="h-9 w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Order Notes</label>
                <textarea
                  rows={2}
                  value={editForm.orderNotes}
                  onChange={(e) => setEditForm({ ...editForm, orderNotes: e.target.value })}
                  className="w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-2.5"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="min-h-[36px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] px-4 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[36px] rounded-[var(--sf-radius-sm)] bg-[var(--sf-accent-primary)] px-4 font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {composerOrder ? (
        <OrderUpdateComposerModal
          order={composerOrder.order}
          initialTab={composerOrder.tab}
          onClose={() => setComposerOrder(null)}
          onSent={async (msg) => {
            setComposerOrder(null);
            setActionNotice(msg);
            await loadOrders();
          }}
        />
      ) : null}
    </AdminLayout>
  );
}
