import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Globe,
  Landmark,
  Plane,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ContactChannelButtons } from '../components/contact/ContactChannelButtons.tsx';
import { Container } from '../components/ui/Container.tsx';
import { CHECKOUT_COUNTRIES, resolveShippingOption } from '../config/shipping.ts';
import { STORE_CONFIG } from '../config/store.ts';
import { useCart } from '../features/cart/CartContext.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { formatMinorGBP } from '../utils/currency.ts';

type PaymentMethod = 'CRYPTO' | 'BANK_TRANSFER';
type CryptoCurrency = 'BTC' | 'ETH' | 'USDT' | 'USDC';

interface CheckoutQuote {
  readonly items: Array<{
    readonly productId: string;
    readonly productName: string;
    readonly variantTitle: string;
    readonly quantity: number;
    readonly lineTotalMinorUnits: number;
    readonly imageUrl: string;
  }>;
  readonly subtotalMinorUnits: number;
  readonly bundleDiscountMinorUnits: number;
  readonly appliedPromoLabel?: string | null;
  readonly cryptoDiscountMinorUnits: number;
  readonly shippingMinorUnits: number;
  readonly totalMinorUnits: number;
  readonly preCryptoTotalMinorUnits: number;
  readonly minimumOrderMinorUnits: number;
  readonly meetsMinimumOrder: boolean;
  readonly bankTransferMinOrderMinorUnits: number;
  readonly bankTransferEligible: boolean;
  readonly cryptoDiscountPercent: number;
  readonly freeShippingThresholdMinorUnits: number;
}

interface PlacedOrderResponse {
  readonly order: {
    readonly id: string;
    readonly orderNumber: string;
    readonly status: string;
    readonly paymentMethod: PaymentMethod;
    readonly cryptoCurrency: CryptoCurrency | null;
    readonly subtotalMinorUnits: number;
    readonly bundleDiscountMinorUnits: number;
    readonly cryptoDiscountMinorUnits: number;
    readonly shippingMinorUnits: number;
    readonly totalMinorUnits: number;
    readonly contactOrderToken?: string;
  };
  readonly paymentInstructions: {
    readonly paymentMethod: PaymentMethod;
    readonly cryptoCurrency: CryptoCurrency | null;
    readonly amountGbpMinorUnits: number;
    readonly referenceToQuote: string;
    readonly bankDetails?: {
      readonly accountName: string;
      readonly sortCode: string;
      readonly accountNumber: string;
      readonly iban: string;
      readonly instructions: string;
    };
    readonly cryptoDetails?: {
      readonly currency: CryptoCurrency;
      readonly walletAddress: string;
      readonly discountPercent: number;
      readonly instructions: string;
    };
  };
}

export function CheckoutPage() {
  const { summary, clearPreviewBasket } = useCart();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CRYPTO');
  const [cryptoCurrency, setCryptoCurrency] = useState<CryptoCurrency>('BTC');
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddressLine1, setShippingAddressLine1] = useState('');
  const [shippingAddressLine2, setShippingAddressLine2] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingPostcode, setShippingPostcode] = useState('');
  const [shippingCountry, setShippingCountry] = useState('United Kingdom');
  const [orderNotes, setOrderNotes] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [socialProofOptOut, setSocialProofOptOut] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<PlacedOrderResponse | null>(null);

  const [paymentProof, setPaymentProof] = useState('');
  const [proofSubmitting, setProofSubmitting] = useState(false);
  const [proofMessage, setProofMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useDocumentMeta({
    title: 'Checkout | Silly Farms UK',
    description:
      'Complete your Silly Farms UK order using Cryptocurrency (5% discount on all amounts) or UK Bank Transfer (£100+ orders).',
    canonicalPath: '/checkout',
  });

  useEffect(() => {
    if (summary.items.length === 0) {
      setQuote(null);
      return;
    }

    let cancelled = false;
    setQuoteLoading(true);

    fetch('/api/checkout/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paymentMethod,
        shippingCountry,
        items: summary.items.map((item) => ({
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
        })),
      }),
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { quote: CheckoutQuote };
      })
      .then((data) => {
        if (cancelled || !data) return;
        setQuote(data.quote);
        if (paymentMethod === 'BANK_TRANSFER' && !data.quote.bankTransferEligible) {
          setPaymentMethod('CRYPTO');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setQuoteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [summary.items, paymentMethod, shippingCountry]);

  const handleCopy = (label: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSubmitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);

    if (!ageConfirmed) {
      setSubmitError('Please confirm that you are 18 years or older.');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `ord-${Date.now()}`;

      const res = await fetch('/api/checkout/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          idempotencyKey,
          paymentMethod,
          cryptoCurrency: paymentMethod === 'CRYPTO' ? cryptoCurrency : undefined,
          customerName,
          customerEmail,
          customerPhone,
          shippingAddressLine1,
          shippingAddressLine2: shippingAddressLine2 || undefined,
          shippingCity,
          shippingPostcode,
          shippingCountry,
          orderNotes: orderNotes || undefined,
          ageConfirmed: true,
          socialProofOptOut,
          items: summary.items.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
          })),
        }),
      });

      const body = (await res.json()) as PlacedOrderResponse & { error?: string };
      if (!res.ok || !body.order) {
        setSubmitError(body.error ?? 'Unable to place order. Please check your details.');
        return;
      }

      setPlacedOrder(body);
      clearPreviewBasket();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSubmitError('Network error submitting order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPaymentProof = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!placedOrder || !paymentProof.trim()) return;
    setProofSubmitting(true);
    setProofMessage(null);
    try {
      const res = await fetch(
        `/api/checkout/orders/${encodeURIComponent(placedOrder.order.orderNumber)}/payment-proof`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerEmail,
            paymentReference: paymentProof.trim(),
          }),
        }
      );
      const data = (await res.json()) as { status?: string; error?: string };
      if (!res.ok) {
        setProofMessage(data.error ?? 'Unable to save payment reference.');
        return;
      }
      setProofMessage(
        'Payment reference recorded! Our team will verify funds and dispatch your order.'
      );
      setPaymentProof('');
    } catch {
      setProofMessage('Unable to submit payment reference right now.');
    } finally {
      setProofSubmitting(false);
    }
  };

  if (placedOrder) {
    const { order, paymentInstructions } = placedOrder;
    return (
      <div className="bg-black py-12 lg:py-16 text-white">
        <Container className="max-w-3xl space-y-8">
          <div className="rounded-3xl border border-[#36ba20]/40 bg-[#0d180f] p-7 sm:p-10 space-y-4">
            <div className="flex items-center gap-3 text-[#36ba20]">
              <CheckCircle2 className="h-7 w-7 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider">
                  Order Created · Awaiting Manual Payment
                </p>
                <h1 className="font-anton text-3xl sm:text-4xl text-white">
                  Order {order.orderNumber}
                </h1>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-white/80">
              Complete your manual payment below to finalise your order. Once paid, submit your transaction hash or bank payment reference so we can verify and dispatch quickly.
            </p>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/12 pb-4">
              <span className="text-sm text-white/65">Exact Amount Due (GBP)</span>
              <span className="font-anton text-3xl text-[#ffd875] tabular-nums">
                {formatMinorGBP(paymentInstructions.amountGbpMinorUnits)}
              </span>
            </div>

            {paymentInstructions.paymentMethod === 'CRYPTO' &&
            paymentInstructions.cryptoDetails ? (
              <div className="space-y-4 text-sm">
                <p className="font-semibold text-white">
                  Pay with {paymentInstructions.cryptoDetails.currency} (5% Discount Applied)
                </p>
                <p className="text-xs text-white/65">
                  {paymentInstructions.cryptoDetails.instructions}
                </p>
                <div className="rounded-xl border border-white/15 bg-black p-4 space-y-2">
                  <p className="text-[11px] uppercase tracking-wider text-white/45">
                    {paymentInstructions.cryptoDetails.currency} Deposit Address
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <code className="font-mono text-xs sm:text-sm text-[#ffd875] break-all">
                      {paymentInstructions.cryptoDetails.walletAddress}
                    </code>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          'wallet',
                          paymentInstructions.cryptoDetails!.walletAddress
                        )
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/20 px-3 py-1.5 text-xs text-white hover:bg-white/10 cursor-pointer"
                    >
                      {copiedKey === 'wallet' ? (
                        <Check className="h-3.5 w-3.5 text-[#36ba20]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedKey === 'wallet' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {paymentInstructions.paymentMethod === 'BANK_TRANSFER' &&
            paymentInstructions.bankDetails ? (
              <div className="space-y-4 text-sm">
                <p className="font-semibold text-white">UK Bank Transfer Details</p>
                <p className="text-xs text-white/65">
                  {paymentInstructions.bankDetails.instructions}
                </p>
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-xl border border-white/15 bg-black p-4 text-xs">
                  <div>
                    <dt className="text-white/45">Account Name</dt>
                    <dd className="mt-0.5 font-semibold text-white">
                      {paymentInstructions.bankDetails.accountName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/45">Payment Reference (Required)</dt>
                    <dd className="mt-0.5 font-mono font-bold text-[#ffd875]">
                      {paymentInstructions.referenceToQuote}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/45">Sort Code</dt>
                    <dd className="mt-0.5 font-mono text-white">
                      {paymentInstructions.bankDetails.sortCode}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/45">Account Number</dt>
                    <dd className="mt-0.5 font-mono text-white">
                      {paymentInstructions.bankDetails.accountNumber}
                    </dd>
                  </div>
                  {paymentInstructions.bankDetails.iban ? (
                    <div className="sm:col-span-2">
                      <dt className="text-white/45">IBAN</dt>
                      <dd className="mt-0.5 font-mono text-white">
                        {paymentInstructions.bankDetails.iban}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            ) : null}

            <form
              onSubmit={handleSubmitPaymentProof}
              className="border-t border-white/12 pt-5 space-y-3"
            >
              <label
                htmlFor="payment-proof-input"
                className="block text-xs font-semibold text-white"
              >
                {order.paymentMethod === 'CRYPTO'
                  ? 'Submit Transaction Hash (TXID)'
                  : 'Submit Bank Transfer Reference'}
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="payment-proof-input"
                  required
                  value={paymentProof}
                  onChange={(e) => setPaymentProof(e.target.value)}
                  placeholder={
                    order.paymentMethod === 'CRYPTO'
                      ? 'Paste your blockchain transaction hash...'
                      : 'Enter your bank payment reference...'
                  }
                  className="min-h-[44px] flex-1 rounded-full border border-white/20 bg-black px-4 text-sm text-white placeholder:text-white/40 focus:border-[#ffd875] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={proofSubmitting}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#ffd875] px-6 text-xs font-bold text-black hover:bg-[#ffe59c] cursor-pointer"
                >
                  {proofSubmitting ? 'Submitting...' : 'Confirm Payment Sent'}
                </button>
              </div>
              {proofMessage ? (
                <p className="text-xs font-medium text-[#36ba20]">{proofMessage}</p>
              ) : null}
            </form>
          </div>

          <div className="flex flex-col items-center justify-center gap-4">
            <ContactChannelButtons
              variant="labelled"
              location="order"
              pageType="order"
              whatsappLabel="Order Help on WhatsApp"
              telegramLabel="Order Help on Telegram"
              linkParams={{
                context: 'order',
                orderToken: order.contactOrderToken,
                path: '/checkout',
              }}
            />
            <Link
              to="/collections/all"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#ffd875] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Continue Shopping</span>
            </Link>
          </div>
        </Container>
      </div>
    );
  }

  const minimumOrderMinor = quote?.minimumOrderMinorUnits ?? 10000;
  const meetsMinimumOrder = quote?.meetsMinimumOrder ?? false;
  const shortfallToMinimum = quote
    ? Math.max(0, minimumOrderMinor - quote.preCryptoTotalMinorUnits)
    : minimumOrderMinor;
  const bankMinMinor = quote?.bankTransferMinOrderMinorUnits ?? 10000;
  const bankEligible = quote?.bankTransferEligible ?? false;
  const shortfallToBank = quote
    ? Math.max(0, bankMinMinor - quote.preCryptoTotalMinorUnits)
    : bankMinMinor;

  return (
    <div className="bg-black py-10 lg:py-14 text-white">
      <Container className="space-y-8">
        <div className="flex items-center justify-between border-b border-white/12 pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ffd875]">
              Silly Farms UK · Manual Checkout
            </p>
            <h1 className="mt-1 font-anton text-3xl sm:text-4xl text-white">
              Complete Your Order
            </h1>
          </div>
          <Link
            to="/collections/all"
            className="text-xs font-semibold text-white/70 hover:text-[#ffd875]"
          >
            ← Back to shop
          </Link>
        </div>

        {summary.items.length === 0 ? (
          <div className="rounded-2xl border border-white/12 bg-[#0f0f0f] p-10 text-center space-y-4">
            <p className="text-base text-white/75">Your shopping bag is currently empty.</p>
            <Link
              to="/collections/all"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#ffd875] px-6 text-sm font-bold text-black hover:bg-[#ffe59c]"
            >
              Browse Products
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmitOrder}
            className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start"
          >
            {/* Left: Delivery Details & Payment Method */}
            <div className="lg:col-span-7 space-y-6">
              <div className="rounded-2xl border border-white/12 bg-[#0f0f0f] p-6 space-y-4">
                <h2 className="font-anton text-xl text-white">1. Delivery Details (UK)</h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                  <div className="space-y-1">
                    <label htmlFor="chk-name" className="block font-semibold text-white/85">
                      Full Name *
                    </label>
                    <input
                      id="chk-name"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Alex Taylor"
                      className="min-h-[44px] w-full rounded-xl border border-white/20 bg-black px-3.5 text-sm text-white focus:border-[#ffd875] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="chk-email" className="block font-semibold text-white/85">
                      Email Address *
                    </label>
                    <input
                      id="chk-email"
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@example.co.uk"
                      className="min-h-[44px] w-full rounded-xl border border-white/20 bg-black px-3.5 text-sm text-white focus:border-[#ffd875] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                  <div className="space-y-1">
                    <label htmlFor="chk-phone" className="block font-semibold text-white/85">
                      Phone Number *
                    </label>
                    <input
                      id="chk-phone"
                      type="tel"
                      required
                      minLength={6}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+44 7700 900077"
                      className="min-h-[44px] w-full rounded-xl border border-white/20 bg-black px-3.5 text-sm text-white focus:border-[#ffd875] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="chk-country" className="block font-semibold text-white/85">
                      Country / Destination *
                    </label>
                    <select
                      id="chk-country"
                      required
                      value={shippingCountry}
                      onChange={(e) => setShippingCountry(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-white/20 bg-black px-3.5 text-sm text-white focus:border-[#ffd875] focus:outline-none"
                    >
                      {CHECKOUT_COUNTRIES.map((country) => (
                        <option key={country} value={country}>
                          {country}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                  <div className="space-y-1">
                    <label htmlFor="chk-postcode" className="block font-semibold text-white/85">
                      Postcode / ZIP *
                    </label>
                    <input
                      id="chk-postcode"
                      required
                      value={shippingPostcode}
                      onChange={(e) => setShippingPostcode(e.target.value)}
                      placeholder="SW1A 1AA"
                      className="min-h-[44px] w-full rounded-xl border border-white/20 bg-black px-3.5 text-sm text-white uppercase focus:border-[#ffd875] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="chk-city" className="block font-semibold text-white/85">
                      Town / City *
                    </label>
                    <input
                      id="chk-city"
                      required
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      placeholder="London"
                      className="min-h-[44px] w-full rounded-xl border border-white/20 bg-black px-3.5 text-sm text-white focus:border-[#ffd875] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <label htmlFor="chk-addr1" className="block font-semibold text-white/85">
                    Address Line 1 *
                  </label>
                  <input
                    id="chk-addr1"
                    required
                    value={shippingAddressLine1}
                    onChange={(e) => setShippingAddressLine1(e.target.value)}
                    placeholder="Street address"
                    className="min-h-[44px] w-full rounded-xl border border-white/20 bg-black px-3.5 text-sm text-white focus:border-[#ffd875] focus:outline-none"
                  />
                </div>

                <div className="space-y-1 text-xs">
                  <label htmlFor="chk-addr2" className="block font-semibold text-white/85">
                    Address Line 2 (Optional)
                  </label>
                  <input
                    id="chk-addr2"
                    value={shippingAddressLine2}
                    onChange={(e) => setShippingAddressLine2(e.target.value)}
                    placeholder="Flat, suite, unit"
                    className="min-h-[44px] w-full rounded-xl border border-white/20 bg-black px-3.5 text-sm text-white focus:border-[#ffd875] focus:outline-none"
                  />
                </div>

                <div className="space-y-1 text-xs">
                  <label htmlFor="chk-notes" className="block font-semibold text-white/85">
                    Delivery Notes (Optional)
                  </label>
                  <textarea
                    id="chk-notes"
                    rows={2}
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-black p-3 text-sm text-white focus:border-[#ffd875] focus:outline-none"
                  />
                </div>
              </div>

              {/* 2. Shipping Method */}
              {(() => {
                const afterDiscount = quote
                  ? quote.subtotalMinorUnits - quote.bundleDiscountMinorUnits
                  : Math.round(summary.subtotal * 100);
                const shippingOption = resolveShippingOption(shippingCountry, afterDiscount);
                return (
                  <div className="rounded-2xl border border-white/12 bg-[#0f0f0f] p-6 space-y-3">
                    <div>
                      <h2 className="font-anton text-xl text-white">2. Shipping Method</h2>
                      <p className="mt-1 text-xs text-white/65">
                        Showing shipping option for <strong className="text-white">{shippingCountry}</strong>.
                      </p>
                    </div>
                    <div className="flex items-start justify-between gap-3 rounded-2xl border border-[#ffd875] bg-[#1a160c] p-4">
                      <div className="flex items-start gap-3">
                        <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-[#ffd875]">
                          <span className="h-2 w-2 rounded-full bg-[#ffd875]" />
                        </span>
                        {shippingOption.zone === 'UK' ? (
                          <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#ffd875]" aria-hidden="true" />
                        ) : shippingOption.zone === 'EU' ? (
                          <Globe className="mt-0.5 h-5 w-5 shrink-0 text-[#ffd875]" aria-hidden="true" />
                        ) : (
                          <Plane className="mt-0.5 h-5 w-5 shrink-0 text-[#ffd875]" aria-hidden="true" />
                        )}
                        <div>
                          <p className="text-sm font-bold text-white">{shippingOption.title}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-white/65">
                            {shippingOption.description}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-white/15 bg-black px-3 py-1 font-mono text-xs font-bold text-[#ffd875]">
                        {shippingOption.isFree ? 'FREE' : formatMinorGBP(shippingOption.effectiveMinorUnits)}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Manual Payment Method Selector */}
              <div className="rounded-2xl border border-white/12 bg-[#0f0f0f] p-6 space-y-4">
                <h2 className="font-anton text-xl text-white">3. Payment Method</h2>

                {/* Crypto Option (All amounts + 5% discount) */}
                <div
                  onClick={() => setPaymentMethod('CRYPTO')}
                  className={`rounded-2xl border p-4 transition-colors cursor-pointer ${
                    paymentMethod === 'CRYPTO'
                      ? 'border-[#ffd875] bg-[#1a160c]'
                      : 'border-white/15 bg-black hover:border-white/35'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Coins className="mt-0.5 h-5 w-5 text-[#ffd875] shrink-0" />
                      <div>
                        <p className="text-sm font-bold text-white">
                          Cryptocurrency (5% Instant Discount)
                        </p>
                        <p className="mt-0.5 text-xs text-white/65">
                          Pay with BTC, ETH, USDT, or USDC and receive an automatic 5% discount.
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#ffe81b] px-2.5 py-0.5 text-[11px] font-bold text-black">
                      5% OFF
                    </span>
                  </div>

                  {paymentMethod === 'CRYPTO' ? (
                    <div className="mt-4 space-y-3 pl-8">
                      <div className="flex flex-wrap gap-2">
                        {(['BTC', 'ETH', 'USDT', 'USDC'] as const).map((coin) => (
                          <button
                            key={coin}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCryptoCurrency(coin);
                            }}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                              cryptoCurrency === coin
                                ? 'bg-[#ffd875] text-black'
                                : 'border border-white/20 bg-black text-white/80 hover:border-white/45'
                            }`}
                          >
                            {coin}
                          </button>
                        ))}
                      </div>
                      <Link
                        to="/how-to-pay-with-crypto"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-block text-[11px] font-semibold text-[#ffd875] underline underline-offset-4 hover:text-[#ffe59c]"
                      >
                        New to Crypto? View MoonPay / Coinbase payment guide →
                      </Link>
                    </div>
                  ) : null}
                </div>

                {/* Bank Transfer Option (£100+ Only) */}
                <button
                  type="button"
                  disabled={!bankEligible}
                  onClick={() => bankEligible && setPaymentMethod('BANK_TRANSFER')}
                  className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                    !bankEligible
                      ? 'border-white/10 bg-black/50 opacity-55 cursor-not-allowed'
                      : paymentMethod === 'BANK_TRANSFER'
                      ? 'border-[#ffd875] bg-[#1a160c] cursor-pointer'
                      : 'border-white/15 bg-black hover:border-white/35 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Landmark className="mt-0.5 h-5 w-5 text-[#ffd875] shrink-0" />
                      <div>
                        <p className="text-sm font-bold text-white">
                          UK Bank Transfer (£100.00+ Orders Only)
                        </p>
                        <p className="mt-0.5 text-xs text-white/65">
                          {bankEligible
                            ? 'Available for your order. UK Faster Payments details provided upon checkout.'
                            : `Available from ${formatMinorGBP(bankMinMinor)} upwards only (add ${formatMinorGBP(
                                shortfallToBank
                              )} more, or pay with Crypto above for 5% off).`}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-white/20 px-2.5 py-0.5 text-[11px] font-semibold text-white/75">
                      Min {formatMinorGBP(bankMinMinor)}
                    </span>
                  </div>
                </button>

                <label className="flex items-start gap-2.5 pt-2 text-xs text-white/75 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ageConfirmed}
                    onChange={(e) => setAgeConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#ffd875]"
                  />
                  <span>
                    I confirm I am aged 18 or over and have read the product labels and UK shipping terms.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-white/65 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={socialProofOptOut}
                    onChange={(e) => setSocialProofOptOut(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#ffd875]"
                  />
                  <span>
                    Do not include my purchase in public recent-order notices.
                  </span>
                </label>

                {quote && !meetsMinimumOrder ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#ffd875]/40 bg-[#ffd875]/10 p-4 text-xs leading-relaxed text-[#ffd875]"
                  >
                    <p className="font-bold">
                      Minimum order is {formatMinorGBP(minimumOrderMinor)}
                    </p>
                    <p className="mt-1 text-white/80">
                      Please add {formatMinorGBP(shortfallToMinimum)} more to your bag to place an order.{' '}
                      <Link to="/collections/all" className="underline text-[#ffd875] font-semibold">
                        Browse products →
                      </Link>
                    </p>
                  </div>
                ) : null}

                {submitError ? (
                  <p
                    role="alert"
                    className="rounded-xl border border-[#ff6b6b]/35 bg-[#ff6b6b]/15 p-3 text-xs text-[#ff9b9b]"
                  >
                    {submitError}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={submitting || quoteLoading || !meetsMinimumOrder}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#ffd875] px-6 text-sm font-bold text-black hover:bg-[#ffe59c] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? 'Creating Order...'
                      : quote && !meetsMinimumOrder
                      ? `Minimum Order ${formatMinorGBP(minimumOrderMinor)} (${formatMinorGBP(shortfallToMinimum)} needed)`
                      : `Place Order · ${
                          quote ? formatMinorGBP(quote.totalMinorUnits) : 'Calculating...'
                        }`}
                  </span>
                </button>
              </div>
            </div>

            {/* Right: Order Summary */}
            <div className="lg:col-span-5 rounded-2xl border border-white/12 bg-[#0f0f0f] p-6 space-y-5 lg:sticky lg:top-24">
              <h2 className="font-anton text-xl text-white">Order Summary</h2>

              <ul className="divide-y divide-white/10">
                {summary.items.map((item) => (
                  <li key={item.variantId} className="flex items-center justify-between gap-3 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">
                        {item.quantity}× {item.productName}
                      </p>
                      <p className="text-white/50">{item.variantTitle}</p>
                    </div>
                    <span className="font-mono tabular-nums text-white">
                      {formatMinorGBP(Math.round(item.unitPrice * 100) * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>

              {quote ? (
                <dl className="space-y-2.5 border-t border-white/12 pt-4 text-xs">
                  <div className="flex justify-between text-white/75">
                    <dt>Subtotal</dt>
                    <dd className="font-mono tabular-nums">
                      {formatMinorGBP(quote.subtotalMinorUnits)}
                    </dd>
                  </div>
                  {quote.bundleDiscountMinorUnits > 0 ? (
                    <div className="flex justify-between text-[#36ba20]">
                      <dt>{quote.appliedPromoLabel || 'Mix & Match Bundle Savings'}</dt>
                      <dd className="font-mono tabular-nums">
                        -{formatMinorGBP(quote.bundleDiscountMinorUnits)}
                      </dd>
                    </div>
                  ) : null}
                  {quote.cryptoDiscountMinorUnits > 0 ? (
                    <div className="flex justify-between text-[#ffd875]">
                      <dt>Crypto Instant Discount ({quote.cryptoDiscountPercent}%)</dt>
                      <dd className="font-mono tabular-nums">
                        -{formatMinorGBP(quote.cryptoDiscountMinorUnits)}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-white/75">
                    <dt>
                      {resolveShippingOption(
                        shippingCountry,
                        quote.subtotalMinorUnits - quote.bundleDiscountMinorUnits
                      ).title}
                    </dt>
                    <dd className="font-mono tabular-nums">
                      {quote.shippingMinorUnits === 0
                        ? 'FREE'
                        : formatMinorGBP(quote.shippingMinorUnits)}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-white/12 pt-3 text-base font-bold text-white">
                    <dt>Total (GBP)</dt>
                    <dd className="font-mono tabular-nums text-[#ffd875]">
                      {formatMinorGBP(quote.totalMinorUnits)}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-xs text-white/50">Calculating GBP totals...</p>
              )}
            </div>
          </form>
        )}
      </Container>
    </div>
  );
}
