import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Eye,
  HelpCircle,
  Mail,
  MessageSquare,
  Monitor,
  Paperclip,
  Send,
  Smartphone,
  Truck,
  X,
} from 'lucide-react';
import { AdminApiError, adminFetch } from './adminApi.ts';
import { useAdminAuth } from './AdminAuthContext.tsx';
import { formatMinorGBP } from '../../utils/currency.ts';

export type OrderUpdateType = 'payment' | 'tracking' | 'message' | 'request';

export interface ComposerOrderItem {
  readonly id: string;
  readonly orderNumber: string;
  readonly status: string;
  readonly paymentMethod: 'BANK_TRANSFER' | 'CRYPTO';
  readonly customerName: string;
  readonly customerEmail: string;
  readonly totalMinorUnits: number;
  readonly itemsJson: Array<{
    readonly productName: string;
    readonly variantTitle: string;
    readonly sku?: string;
    readonly quantity: number;
    readonly lineTotalMinorUnits: number;
  }>;
}

interface TimelineRecord {
  readonly id: string;
  readonly type: OrderUpdateType;
  readonly subtype: string;
  readonly subject: string;
  readonly recipient: string;
  readonly adminEmail: string;
  readonly status: string;
  readonly linkedStatusChange: string | null;
  readonly renderedHtml: string;
  readonly renderedText: string;
  readonly lastError: string | null;
  readonly createdAt: string;
  readonly attachments: readonly { name: string; type: string; size: number }[];
}

interface PreviewResponse {
  readonly previewId: string;
  readonly renderedHtmlHash: string;
  readonly recipient: string;
  readonly customerName: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly warnings: readonly string[];
  readonly bankDetailsDiffer: boolean;
}

interface OrderUpdateComposerModalProps {
  readonly order: ComposerOrderItem;
  readonly initialTab?: 'compose' | 'timeline';
  readonly onClose: () => void;
  readonly onSent: (message: string) => void;
}

const CARRIERS = ['Royal Mail', 'DPD UK', 'Evri', 'ParcelForce', 'DHL', 'UPS', 'FedEx', 'Other'] as const;

export function OrderUpdateComposerModal({
  order,
  initialTab = 'compose',
  onClose,
  onSent,
}: OrderUpdateComposerModalProps) {
  const { csrfToken, hasPermission } = useAdminAuth();
  const [activeTab, setActiveTab] = useState<'compose' | 'timeline'>(initialTab);
  const [step, setStep] = useState<'form' | 'preview'>('form');

  const [updateId] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `upd-${Date.now()}`
  );

  // Form state
  const [type, setType] = useState<OrderUpdateType>('tracking');
  const [subtype, setSubtype] = useState('shipped');
  const [subjectOverride, setSubjectOverride] = useState('');
  const [note, setNote] = useState('');
  const [linkedStatusChange, setLinkedStatusChange] = useState<string>('');
  const [copyToAdmin, setCopyToAdmin] = useState(false);
  const [attachOrderSummaryPdf, setAttachOrderSummaryPdf] = useState(false);
  const [attachments, setAttachments] = useState<{ filename: string; contentBase64: string; size: number }[]>([]);

  // Payment fields
  const [bankName, setBankName] = useState('UK Faster Payments');
  const [accountName, setAccountName] = useState('Silly Farms UK Ltd');
  const [sortCode, setSortCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [iban, setIban] = useState('');
  const [paymentReference, setPaymentReference] = useState(order.orderNumber);
  const [dueDate, setDueDate] = useState('');
  const [paymentInstructions, setPaymentInstructions] = useState('');

  // Tracking fields
  const [carrier, setCarrier] = useState<string>('Royal Mail');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [shippedDate, setShippedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [estimatedDelivery, setEstimatedDelivery] = useState('1–3 business days');
  const [selectedSkus, setSelectedSkus] = useState<string[]>(() =>
    order.itemsJson.map((i) => i.sku).filter((s): s is string => Boolean(s))
  );

  // Custom message fields
  const [headline, setHeadline] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');

  // Request info fields
  const [requestTopic, setRequestTopic] = useState('Address / Delivery Confirmation');
  const [questionText, setQuestionText] = useState('');
  const [responseDeadline, setResponseDeadline] = useState('');

  // Preview & Timeline state
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile' | 'text'>('desktop');
  const [revealEmail, setRevealEmail] = useState(false);
  const [confirmBankChecked, setConfirmBankChecked] = useState(false);
  const [timeline, setTimeline] = useState<readonly TimelineRecord[]>([]);
  const [viewingTimelineEmail, setViewingTimelineEmail] = useState<TimelineRecord | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testNotice, setTestNotice] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<{
      updates: readonly TimelineRecord[];
      paymentDefaults?: {
        bankName?: string;
        accountName?: string;
        sortCode?: string;
        accountNumber?: string;
        iban?: string;
        instructions?: string;
      };
    }>(`/api/admin/orders/${order.id}/updates`)
      .then((res) => {
        setTimeline(res.updates ?? []);
        if (res.paymentDefaults) {
          if (res.paymentDefaults.bankName) setBankName(res.paymentDefaults.bankName);
          if (res.paymentDefaults.accountName) setAccountName(res.paymentDefaults.accountName);
          if (res.paymentDefaults.sortCode) setSortCode(res.paymentDefaults.sortCode);
          if (res.paymentDefaults.accountNumber) setAccountNumber(res.paymentDefaults.accountNumber);
          if (res.paymentDefaults.iban) setIban(res.paymentDefaults.iban);
          if (res.paymentDefaults.instructions) setPaymentInstructions(res.paymentDefaults.instructions);
        }
      })
      .catch(() => {});
  }, [order.id]);

  const handleSelectType = (nextType: OrderUpdateType) => {
    setType(nextType);
    setLinkedStatusChange('');
    setConfirmBankChecked(false);
    setPreview(null);
    setStep('form');
    if (nextType === 'payment') setSubtype('payment_instructions');
    else if (nextType === 'tracking') setSubtype('shipped');
    else if (nextType === 'message') setSubtype('custom_message');
    else setSubtype('info_request');
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files) return;
    const next: { filename: string; contentBase64: string; size: number }[] = [];
    for (const file of Array.from(files).slice(0, 5)) {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      next.push({
        filename: file.name,
        contentBase64: btoa(binary),
        size: file.size,
      });
    }
    setAttachments((prev) => [...prev, ...next].slice(0, 5));
  };

  const handleGeneratePreview = async () => {
    setBusy(true);
    setError(null);
    setTestNotice(null);
    try {
      const fields: Record<string, unknown> =
        type === 'payment'
          ? {
              paymentMethodLabel: order.paymentMethod === 'CRYPTO' ? 'Cryptocurrency / Bank' : 'UK Bank Transfer',
              bankName,
              accountName,
              sortCode,
              accountNumber,
              iban,
              paymentReference,
              dueDate,
              paymentInstructions,
            }
          : type === 'tracking'
          ? {
              carrier,
              trackingNumber,
              trackingUrl,
              shippedDate,
              estimatedDelivery,
              shippedItemSkus: selectedSkus,
            }
          : type === 'message'
          ? {
              headline,
              bodyHtml: bodyHtml.includes('<') ? bodyHtml : `<p>${bodyHtml.replace(/\n/g, '</p><p>')}</p>`,
              ctaLabel,
              ctaUrl,
            }
          : {
              requestTopic,
              questionText,
              responseDeadline,
            };

      const res = await adminFetch<PreviewResponse>(`/api/admin/orders/${order.id}/updates/preview`, {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          type,
          subtype,
          subjectOverride: subjectOverride.trim() || undefined,
          note: note.trim() || undefined,
          hasAttachments: attachOrderSummaryPdf || attachments.length > 0,
          linkedStatusChange: linkedStatusChange || null,
          fields,
        }),
      });
      setPreview(res);
      setStep('preview');
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to generate preview.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    setTestNotice(null);
    try {
      await adminFetch(`/api/admin/orders/${order.id}/updates/send-test`, {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({ previewId: preview.previewId }),
      });
      setTestNotice('Test email dispatched to your logged-in admin address.');
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to send test email.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSend = async () => {
    if (!preview) return;
    if (type === 'payment' && !confirmBankChecked) {
      setError('Please confirm that you have checked the payment/account details.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminFetch(`/api/admin/orders/${order.id}/updates/send`, {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          previewId: preview.previewId,
          updateId,
          renderedHtmlHash: preview.renderedHtmlHash,
          copyToAdmin,
          attachOrderSummaryPdf,
          attachments: attachments.map(({ filename, contentBase64 }) => ({
            filename,
            contentBase64,
          })),
        }),
      });
      onSent(`Customer update sent to ${order.customerEmail} for #${order.orderNumber}.`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to send update email.');
    } finally {
      setBusy(false);
    }
  };

  const maskedEmail = order.customerEmail.replace(/(^.).*(@.*$)/, '$1***$2');
  const suggestedStatus =
    type === 'tracking'
      ? 'DISPATCHED'
      : type === 'payment' && subtype === 'payment_received'
      ? 'PAID'
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Customer updates for order ${order.orderNumber}`}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--sf-border-hairline)] px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--sf-text-primary)]">
              Order #{order.orderNumber} · {order.customerName}
            </h2>
            <p className="text-xs text-[var(--sf-text-muted)]">
              Status: {order.status} · Total: {formatMinorGBP(order.totalMinorUnits)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1.5 text-[var(--sf-text-muted)] hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[var(--sf-border-hairline)] px-6 text-xs font-semibold">
          {hasPermission('orders:email_customer') ? (
            <button
              type="button"
              onClick={() => setActiveTab('compose')}
              className={`border-b-2 px-4 py-3 cursor-pointer ${
                activeTab === 'compose'
                  ? 'border-[var(--sf-accent-primary)] text-[var(--sf-text-primary)]'
                  : 'border-transparent text-[var(--sf-text-muted)]'
              }`}
            >
              Send Update to Customer
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className={`border-b-2 px-4 py-3 cursor-pointer ${
              activeTab === 'timeline'
                ? 'border-[var(--sf-accent-primary)] text-[var(--sf-text-primary)]'
                : 'border-transparent text-[var(--sf-text-muted)]'
            }`}
          >
            Customer Communications ({timeline.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error ? (
            <div className="rounded border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-600">
              {error}
            </div>
          ) : null}
          {testNotice ? (
            <div className="rounded border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700">
              {testNotice}
            </div>
          ) : null}

          {activeTab === 'timeline' ? (
            <div className="space-y-3">
              {timeline.length === 0 ? (
                <p className="text-sm text-[var(--sf-text-muted)]">
                  No manual update emails have been sent for this order yet.
                </p>
              ) : (
                timeline.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[var(--sf-border-hairline)] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold uppercase text-[var(--sf-text-primary)]">
                        {item.type} · {item.subtype}
                      </span>
                      <span className="rounded-full border border-[var(--sf-border-hairline)] px-2.5 py-0.5 font-mono text-[11px]">
                        {item.status}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[var(--sf-text-primary)]">{item.subject}</p>
                    <p className="text-xs text-[var(--sf-text-muted)]">
                      Sent by {item.adminEmail} on {new Date(item.createdAt).toLocaleString()}
                      {item.linkedStatusChange ? ` · Linked status → ${item.linkedStatusChange}` : ''}
                    </p>
                    {item.lastError ? (
                      <p className="text-xs text-red-600">Error: {item.lastError}</p>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setViewingTimelineEmail(item)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sf-accent-primary)] hover:underline cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>View exact email</span>
                    </button>
                  </div>
                ))
              )}

              {viewingTimelineEmail ? (
                <div className="rounded-lg border border-[var(--sf-border-strong)] p-4 space-y-2 bg-[var(--sf-bg-canvas)]">
                  <div className="flex items-center justify-between text-xs">
                    <strong>{viewingTimelineEmail.subject}</strong>
                    <button
                      type="button"
                      onClick={() => setViewingTimelineEmail(null)}
                      className="text-[var(--sf-text-muted)] hover:underline cursor-pointer"
                    >
                      Close preview
                    </button>
                  </div>
                  <iframe
                    title="Sent email snapshot"
                    sandbox=""
                    srcDoc={viewingTimelineEmail.renderedHtml}
                    className="h-80 w-full rounded border border-[var(--sf-border-hairline)] bg-white"
                  />
                </div>
              ) : null}
            </div>
          ) : step === 'form' ? (
            <div className="space-y-5">
              {/* 4 Update Type Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    { id: 'payment', label: 'Payment Details', icon: CreditCard },
                    { id: 'tracking', label: 'Tracking & Delivery', icon: Truck },
                    { id: 'message', label: 'Custom Message', icon: MessageSquare },
                    { id: 'request', label: 'Request Info', icon: HelpCircle },
                  ] as const
                ).map((card) => {
                  const Icon = card.icon;
                  const active = type === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleSelectType(card.id)}
                      className={`flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left text-xs transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--sf-accent-primary)] bg-[var(--sf-bg-subtle)] font-semibold'
                          : 'border-[var(--sf-border-hairline)] hover:bg-[var(--sf-bg-subtle)]'
                      }`}
                    >
                      <Icon className="h-4 w-4 text-[var(--sf-accent-primary)]" />
                      <span>{card.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Fields */}
              {type === 'payment' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <div>
                    <label className="block font-medium mb-1">Subtype</label>
                    <select
                      value={subtype}
                      onChange={(e) => setSubtype(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    >
                      <option value="payment_instructions">Payment Instructions</option>
                      <option value="payment_reminder">Payment Reminder</option>
                      <option value="payment_received">Payment Received Confirmation</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Reference to Quote</label>
                    <input
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Account Name</label>
                    <input
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Sort Code</label>
                    <input
                      value={sortCode}
                      onChange={(e) => setSortCode(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Account Number</label>
                    <input
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Due Date (optional)</label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium mb-1">Instructions</label>
                    <textarea
                      rows={2}
                      value={paymentInstructions}
                      onChange={(e) => setPaymentInstructions(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                </div>
              ) : null}

              {type === 'tracking' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <div>
                    <label className="block font-medium mb-1">Subtype</label>
                    <select
                      value={subtype}
                      onChange={(e) => setSubtype(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    >
                      <option value="shipped">Shipped</option>
                      <option value="out_for_delivery">Out for Delivery</option>
                      <option value="pickup_ready">Pickup Ready</option>
                      <option value="delivery_delay">Delivery Delay</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Carrier</label>
                    <select
                      value={carrier}
                      onChange={(e) => setCarrier(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    >
                      {CARRIERS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Tracking Number</label>
                    <input
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="e.g. GB123456789"
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Custom Tracking URL (HTTPS, optional)</label>
                    <input
                      value={trackingUrl}
                      onChange={(e) => setTrackingUrl(e.target.value)}
                      placeholder="Auto-built from carrier if blank"
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Shipped Date</label>
                    <input
                      type="date"
                      value={shippedDate}
                      onChange={(e) => setShippedDate(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Estimated Delivery</label>
                    <input
                      value={estimatedDelivery}
                      onChange={(e) => setEstimatedDelivery(e.target.value)}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  {order.itemsJson.some((i) => i.sku) ? (
                    <div className="sm:col-span-2 space-y-1">
                      <span className="block font-medium">Items Included (Partial Shipment Support)</span>
                      <div className="flex flex-wrap gap-2">
                        {order.itemsJson.map((item, idx) =>
                          item.sku ? (
                            <label key={idx} className="inline-flex items-center gap-1.5 rounded border border-[var(--sf-border-hairline)] px-2.5 py-1">
                              <input
                                type="checkbox"
                                checked={selectedSkus.includes(item.sku)}
                                onChange={(e) =>
                                  setSelectedSkus((prev) =>
                                    e.target.checked
                                      ? [...prev, item.sku!]
                                      : prev.filter((s) => s !== item.sku)
                                  )
                                }
                              />
                              <span>
                                {item.productName} ×{item.quantity}
                              </span>
                            </label>
                          ) : null
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {type === 'message' ? (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-medium mb-1">Headline</label>
                    <input
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder={`Update on Order #${order.orderNumber}`}
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Message Body (supports basic HTML or paragraphs)</label>
                    <textarea
                      rows={4}
                      value={bodyHtml}
                      onChange={(e) => setBodyHtml(e.target.value)}
                      placeholder="Write your update to the customer..."
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block font-medium mb-1">CTA Button Label (optional)</label>
                      <input
                        value={ctaLabel}
                        onChange={(e) => setCtaLabel(e.target.value)}
                        className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">CTA Button URL (HTTPS)</label>
                      <input
                        value={ctaUrl}
                        onChange={(e) => setCtaUrl(e.target.value)}
                        placeholder="https://sillyfarms.co.uk/..."
                        className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {type === 'request' ? (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block font-medium mb-1">What is needed?</label>
                      <input
                        value={requestTopic}
                        onChange={(e) => setRequestTopic(e.target.value)}
                        className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Response Deadline (optional)</label>
                      <input
                        value={responseDeadline}
                        onChange={(e) => setResponseDeadline(e.target.value)}
                        placeholder="e.g. Within 48 hours"
                        className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Question for Customer</label>
                    <textarea
                      rows={3}
                      value={questionText}
                      onChange={(e) => setQuestionText(e.target.value)}
                      placeholder="Please confirm your delivery postcode or preferred flavor..."
                      className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                    />
                  </div>
                </div>
              ) : null}

              {/* Subject Override + Personal Note */}
              <div className="grid grid-cols-1 gap-3 text-xs border-t border-[var(--sf-border-hairline)] pt-4">
                <div>
                  <label className="block font-medium mb-1">
                    Email Subject (optional override · {subjectOverride.length}/180)
                  </label>
                  <input
                    maxLength={180}
                    value={subjectOverride}
                    onChange={(e) => setSubjectOverride(e.target.value)}
                    placeholder="Leave blank to use standard subject"
                    className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">
                    Optional Personal Note ({note.length}/1000)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Plain-text note included in a highlighted callout..."
                    className="w-full rounded border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 py-2"
                  />
                </div>
              </div>

              {/* Attachments + Optional Controls */}
              <div className="space-y-2.5 border-t border-[var(--sf-border-hairline)] pt-4 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attachOrderSummaryPdf}
                      onChange={(e) => setAttachOrderSummaryPdf(e.target.checked)}
                    />
                    <span>Attach Order Summary PDF</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={copyToAdmin}
                      onChange={(e) => setCopyToAdmin(e.target.checked)}
                    />
                    <span>Send me a separate [Copy]</span>
                  </label>
                  {suggestedStatus ? (
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={linkedStatusChange === suggestedStatus}
                        onChange={(e) =>
                          setLinkedStatusChange(e.target.checked ? suggestedStatus : '')
                        }
                      />
                      <span>Also mark order as {suggestedStatus} (no double email)</span>
                    </label>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded border border-[var(--sf-border-strong)] px-3 py-1.5 cursor-pointer hover:bg-[var(--sf-bg-subtle)]">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>Attach PDF/PNG/JPG</span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      multiple
                      onChange={(e) => handleFileUpload(e.target.files)}
                      className="sr-only"
                    />
                  </label>
                  {attachments.map((att, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--sf-bg-subtle)] px-2.5 py-1"
                    >
                      {att.filename} ({Math.ceil(att.size / 1024)} KB)
                      <button
                        type="button"
                        onClick={() =>
                          setAttachments((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="ml-1 text-red-600 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : preview ? (
            <div className="space-y-4 text-xs">
              {preview.warnings.length > 0 ? (
                <div className="rounded border border-amber-500/40 bg-amber-500/10 p-3 space-y-1 text-amber-800">
                  {preview.warnings.map((w, i) => (
                    <p key={i} className="flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--sf-border-hairline)] p-3">
                <div>
                  <p>
                    <strong>To:</strong> {preview.customerName} &lt;
                    <button
                      type="button"
                      onClick={() => setRevealEmail((v) => !v)}
                      className="underline cursor-pointer"
                    >
                      {revealEmail ? preview.recipient : maskedEmail}
                    </button>
                    &gt;
                  </p>
                  <p className="mt-0.5">
                    <strong>Subject:</strong> {preview.subject}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('desktop')}
                    className={`rounded px-2.5 py-1 cursor-pointer ${
                      previewMode === 'desktop' ? 'bg-[var(--sf-accent-primary)] text-black font-semibold' : 'border'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5 inline mr-1" />
                    Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('mobile')}
                    className={`rounded px-2.5 py-1 cursor-pointer ${
                      previewMode === 'mobile' ? 'bg-[var(--sf-accent-primary)] text-black font-semibold' : 'border'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5 inline mr-1" />
                    Mobile
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('text')}
                    className={`rounded px-2.5 py-1 cursor-pointer ${
                      previewMode === 'text' ? 'bg-[var(--sf-accent-primary)] text-black font-semibold' : 'border'
                    }`}
                  >
                    Plain Text
                  </button>
                </div>
              </div>

              {previewMode === 'text' ? (
                <pre className="max-h-80 overflow-y-auto rounded border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-4 whitespace-pre-wrap font-mono text-xs">
                  {preview.text}
                </pre>
              ) : (
                <div className="flex justify-center rounded border border-[var(--sf-border-hairline)] bg-[#f4f4f4] p-3">
                  <iframe
                    title="Email preview"
                    sandbox=""
                    srcDoc={preview.html}
                    style={{ width: previewMode === 'mobile' ? '340px' : '100%' }}
                    className="h-80 rounded bg-white shadow"
                  />
                </div>
              )}

              {type === 'payment' ? (
                <label className="flex items-center gap-2 rounded border border-[var(--sf-border-strong)] p-3 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmBankChecked}
                    onChange={(e) => setConfirmBankChecked(e.target.checked)}
                  />
                  <span>I have checked the payment/account details are correct.</span>
                </label>
              ) : null}

              <p className="font-medium text-[var(--sf-text-primary)]">
                Confirm: Send this {type} email to {preview.customerName} &lt;{preview.recipient}&gt; for order #{order.orderNumber}?
              </p>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        {activeTab === 'compose' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--sf-border-hairline)] px-6 py-4">
            {step === 'form' ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded border border-[var(--sf-border-strong)] px-4 py-2 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGeneratePreview}
                  className="inline-flex items-center gap-1.5 rounded bg-[var(--sf-accent-primary)] px-4 py-2 text-xs font-semibold text-black cursor-pointer disabled:opacity-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{busy ? 'Rendering Preview...' : 'Preview Branded Email'}</span>
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setStep('form')}
                    className="rounded border border-[var(--sf-border-strong)] px-4 py-2 text-xs font-medium cursor-pointer"
                  >
                    Back to Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSendTest}
                    className="inline-flex items-center gap-1.5 rounded border border-[var(--sf-border-strong)] px-3 py-2 text-xs font-medium cursor-pointer"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Send test to me</span>
                  </button>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmSend}
                  className="inline-flex items-center gap-1.5 rounded bg-[var(--sf-accent-primary)] px-4 py-2 text-xs font-semibold text-black cursor-pointer disabled:opacity-50"
                >
                  {busy ? (
                    <span>Sending...</span>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Confirm &amp; Send</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
