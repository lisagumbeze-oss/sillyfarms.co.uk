import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Mail,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ContactChannelButtons } from '../components/contact/ContactChannelButtons.tsx';
import { useContactPageContext } from '../components/contact/ContactPageContext.tsx';
import { QuickAnswer } from '../components/seo/QuickAnswer.tsx';
import { Container } from '../components/ui/Container.tsx';
import { encodeContactItemsParam } from '../config/contactChannels.ts';
import { STORE_CONFIG } from '../config/store.ts';
import {
  calculateWholesaleBasketSummary,
  DEFAULT_WHOLESALE_CONFIG,
  getUnitPriceMinorUnits,
  type WholesaleBasketLineInput,
} from '../config/wholesale.ts';
import { useCart } from '../features/cart/CartContext.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { commerceProvider } from '../services/commerce/index.ts';
import type { Product } from '../types/product.ts';
import { formatMinorGBP } from '../utils/currency.ts';

const WHOLESALE_FAQS = [
  {
    q: 'What is the minimum order quantity (MOQ) for wholesale pricing?',
    a: 'Bulk discounts start at just 6 units mixed and matched across any wholesale-eligible Silly Farms UK products (10% off).',
  },
  {
    q: 'Can I mix and match different flavors and categories?',
    a: 'Yes. Under our whole-cart tier counting, every eligible chocolate bar, gummy bag, Silly Tabs pack, and heavyweight tee counts toward your total unit tier.',
  },
  {
    q: 'Can I get an invoice before I pay?',
    a: 'Yes. Once your selection reaches 6+ units in the Bulk Order Builder, click "Download your invoice" for an instant A4 PDF Proforma Invoice or "Send invoice by email" to receive it with a resume-order link.',
  },
  {
    q: 'How do shipping and lead times work for large orders?',
    a: 'Orders of 25+ units (Bulk 3 and above) or £300+ qualify for free UK tracked delivery. Standard processing is 1–3 business days; for 500+ unit orders, use the inquiry form below.',
  },
  {
    q: 'Which payment methods are accepted for wholesale orders?',
    a: 'You can pay via UK Faster Payments Bank Transfer (available on £100+ orders) or Cryptocurrency (BTC, ETH, USDT, USDC) for an extra 5% discount at checkout.',
  },
] as const;

export function WholesalePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { addWholesaleLines } = useCart();

  const [products, setProducts] = useState<readonly Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [skuPaste, setSkuPaste] = useState('');
  const [skuPasteMsg, setSkuPasteMsg] = useState<string | null>(null);

  // Resume banner
  const [resumeBanner, setResumeBanner] = useState<string | null>(null);

  // Optional buyer details for Proforma Invoice
  const [showBuyerFields, setShowBuyerFields] = useState(false);
  const [buyerName, setBuyerName] = useState('');
  const [buyerCompany, setBuyerCompany] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerPo, setBuyerPo] = useState('');

  // Invoice actions state
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [invoiceStatusMsg, setInvoiceStatusMsg] = useState<string | null>(null);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);

  // Email modal state
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [modalEmail, setModalEmail] = useState('');
  const [modalName, setModalName] = useState('');
  const [modalNotes, setModalNotes] = useState('');
  const [modalCopyToStore, setModalCopyToStore] = useState(false);
  const [modalHoneypot, setModalHoneypot] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailModalError, setEmailModalError] = useState<string | null>(null);

  // Large-order inquiry form
  const [inqName, setInqName] = useState('');
  const [inqEmail, setInqEmail] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqInterest, setInqInterest] = useState('');
  const [inqQty, setInqQty] = useState('');
  const [inqMessage, setInqMessage] = useState('');
  const [inqHoneypot, setInqHoneypot] = useState('');
  const [inqSubmitting, setInqSubmitting] = useState(false);
  const [inqSuccess, setInqSuccess] = useState<string | null>(null);
  const [inqError, setInqError] = useState<string | null>(null);

  useDocumentMeta({
    title: 'Wholesale & Bulk Mushroom Chocolate, Gummies | Silly Farms UK',
    description:
      'Buy Silly Farms UK mushroom chocolate bars, gummies, Silly Tabs & apparel in bulk. Mix-and-match wholesale tiers from 6+ units (10%–30% off) with instant Proforma PDF invoices.',
    canonicalPath: '/wholesale',
    structuredData: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${STORE_CONFIG.baseUrl}/` },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Wholesale & Bulk Orders',
              item: `${STORE_CONFIG.baseUrl}/wholesale`,
            },
          ],
        },
        {
          '@type': 'FAQPage',
          mainEntity: WHOLESALE_FAQS.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        },
      ],
    },
  });

  useEffect(() => {
    let mounted = true;
    commerceProvider
      .listProducts({ page: 1, pageSize: 100 })
      .then((res) => {
        if (mounted) setProducts(res.items);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Resume from ?invoice=<token>
  const resumeToken = searchParams.get('invoice');
  useEffect(() => {
    if (!resumeToken) return;
    fetch(`/api/wholesale/invoices/resume/${encodeURIComponent(resumeToken)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            invoiceNumber: string;
            expired: boolean;
            priceChanged: boolean;
            items: { variantId: string; quantity: number }[];
          } | null
        ) => {
          if (!data) {
            setResumeBanner('The requested wholesale invoice link was not found.');
            return;
          }
          const nextQ: Record<string, number> = {};
          for (const item of data.items) {
            nextQ[item.variantId] = item.quantity;
          }
          setQuantities(nextQ);
          if (data.expired) {
            setResumeBanner(
              `Invoice ${data.invoiceNumber} has expired; your selection was restored at current live prices.`
            );
          } else if (data.priceChanged) {
            setResumeBanner(
              `Restored selection from ${data.invoiceNumber}. Live prices were recalculated.`
            );
          } else {
            setResumeBanner(`Restored selection from Proforma Invoice ${data.invoiceNumber}.`);
          }
        }
      )
      .catch(() => {});
  }, [resumeToken]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) set.add(p.category);
    return ['ALL', ...set];
  }, [products]);

  const allVariantRows = useMemo(() => {
    const list: {
      product: Product;
      variantId: string;
      variantTitle: string;
      sku: string;
      basePriceMinorUnits: number;
      availabilityStatus: string;
      imageUrl: string;
    }[] = [];

    for (const product of products) {
      const img = product.images.find((i) => i.isPrimary) ?? product.images[0];
      for (const v of product.variants) {
        const baseMinor =
          typeof v.priceMinorUnits === 'number' && Number.isInteger(v.priceMinorUnits)
            ? v.priceMinorUnits
            : Math.round(v.price * 100);
        if (baseMinor <= 0) continue;
        list.push({
          product,
          variantId: v.id,
          variantTitle: v.title,
          sku: v.sku,
          basePriceMinorUnits: baseMinor,
          availabilityStatus: v.stockStatus,
          imageUrl: img?.url ?? '',
        });
      }
    }
    return list;
  }, [products]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allVariantRows.filter((r) => {
      if (categoryFilter !== 'ALL' && r.product.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.product.name.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.variantTitle.toLowerCase().includes(q)
      );
    });
  }, [allVariantRows, categoryFilter, searchQuery]);

  const basketInputs: WholesaleBasketLineInput[] = useMemo(() => {
    const out: WholesaleBasketLineInput[] = [];
    for (const row of allVariantRows) {
      const qty = quantities[row.variantId] ?? 0;
      if (qty > 0) {
        out.push({
          productId: row.product.id,
          productSlug: row.product.slug,
          productName: row.product.name,
          category: row.product.category,
          variantId: row.variantId,
          variantTitle: row.variantTitle,
          sku: row.sku,
          basePriceMinorUnits: row.basePriceMinorUnits,
          quantity: qty,
        });
      }
    }
    return out;
  }, [allVariantRows, quantities]);

  const summary = useMemo(
    () => calculateWholesaleBasketSummary(basketInputs, DEFAULT_WHOLESALE_CONFIG),
    [basketInputs]
  );

  const setQty = (variantId: string, nextVal: number) => {
    const clamped = Math.max(0, Math.min(500, Math.floor(Number.isFinite(nextVal) ? nextVal : 0)));
    setQuantities((prev) => ({ ...prev, [variantId]: clamped }));
  };

  const handleQuickSkuAdd = () => {
    setSkuPasteMsg(null);
    const lines = skuPaste
      .split(/[\n;]+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    let added = 0;
    const next = { ...quantities };
    for (const line of lines) {
      const [rawSku, rawQty] = line.split(/[:,=\s]+/);
      if (!rawSku) continue;
      const qty = Math.max(1, Math.min(500, Number.parseInt(rawQty ?? '6', 10) || 6));
      const matched = allVariantRows.find(
        (r) => r.sku.toLowerCase() === rawSku.trim().toLowerCase()
      );
      if (matched) {
        next[matched.variantId] = Math.min(500, (next[matched.variantId] ?? 0) + qty);
        added += 1;
      }
    }
    setQuantities(next);
    setSkuPasteMsg(
      added > 0
        ? `Added ${added} SKU line${added === 1 ? '' : 's'} to your bulk order.`
        : 'No matching SKUs found. Format: SKU:QTY (e.g. SF-BAR-MILKCHOCOLAT-1:12).'
    );
    if (added > 0) setSkuPaste('');
  };

  const buildSelectedPayload = () =>
    summary.lines.map((l) => ({
      productId: l.productId,
      variantId: l.variantId,
      quantity: l.quantity,
    }));

  const pushSelectionToCart = () => {
    const entries = summary.lines
      .map((l) => {
        const match = allVariantRows.find((r) => r.variantId === l.variantId);
        if (!match) return null;
        return {
          product: match.product,
          variant: match.product.variants.find((v) => v.id === l.variantId),
          quantity: l.quantity,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (entries.length > 0) {
      addWholesaleLines(entries);
    }
  };

  const handleCheckout = () => {
    if (summary.lines.length === 0) return;
    pushSelectionToCart();
    navigate('/checkout');
  };

  const handleDownloadInvoice = async () => {
    if (!summary.meetsMoq) return;
    setDownloadingPdf(true);
    setInvoiceError(null);
    setInvoiceStatusMsg('Generating Proforma Invoice PDF...');
    try {
      const res = await fetch('/api/wholesale/invoices/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: buildSelectedPayload(),
          buyer: {
            name: buyerName || undefined,
            company: buyerCompany || undefined,
            email: buyerEmail || undefined,
            address: buyerAddress || undefined,
            poNumber: buyerPo || undefined,
          },
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? 'Failed to generate invoice.');
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const disp = res.headers.get('Content-Disposition') ?? '';
      const nameMatch = disp.match(/filename="([^"]+)"/);
      const fileName = nameMatch?.[1] ?? 'Proforma-Invoice-Silly-Farms-UK.pdf';

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setInvoiceStatusMsg(`Downloaded ${fileName}.`);
    } catch (err) {
      setInvoiceError(err instanceof Error ? err.message : 'Unable to download invoice.');
      setInvoiceStatusMsg(null);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleExportCsv = async () => {
    if (summary.lines.length === 0) return;
    try {
      const res = await fetch('/api/wholesale/invoices/csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: buildSelectedPayload() }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Wholesale-Items-Silly-Farms-UK-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      // ignore
    }
  };

  const handleEmailInvoiceSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSendingEmail(true);
    setEmailModalError(null);
    try {
      const res = await fetch('/api/wholesale/invoices/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: buildSelectedPayload(),
          email: modalEmail,
          name: modalName || undefined,
          notes: modalNotes || undefined,
          copyToStore: modalCopyToStore,
          website: modalHoneypot,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        invoiceNumber?: string;
      };
      if (!res.ok) {
        throw new Error(body.error ?? 'Failed to send invoice email.');
      }
      setInvoiceStatusMsg(
        `Proforma Invoice ${body.invoiceNumber ?? ''} sent to ${modalEmail}.`
      );
      setEmailModalOpen(false);
    } catch (err) {
      setEmailModalError(err instanceof Error ? err.message : 'Unable to send email.');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleInquirySubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setInqSubmitting(true);
    setInqError(null);
    setInqSuccess(null);
    try {
      const res = await fetch('/api/wholesale/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: inqName,
          email: inqEmail,
          phone: inqPhone || undefined,
          productInterest: inqInterest,
          estimatedQuantity: inqQty,
          message: inqMessage,
          website: inqHoneypot,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error ?? 'Unable to submit inquiry.');
      }
      setInqSuccess('Wholesale inquiry received. Our UK trade team will reply shortly.');
      setInqName('');
      setInqEmail('');
      setInqPhone('');
      setInqInterest('');
      setInqQty('');
      setInqMessage('');
    } catch (err) {
      setInqError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setInqSubmitting(false);
    }
  };

  const sampleBaseMinor = allVariantRows[0]?.basePriceMinorUnits ?? 1999;
  const { setActiveContext } = useContactPageContext();

  const wholesaleItemsParam = encodeContactItemsParam(
    summary.lines.map((l) => ({
      productSlug: l.productSlug,
      variantId: l.variantId,
      quantity: l.quantity,
    }))
  );
  const wholesaleLinkParams = {
    context: 'wholesale' as const,
    items: wholesaleItemsParam || undefined,
    category: categoryFilter !== 'ALL' ? categoryFilter : undefined,
    path: '/wholesale',
  };

  useEffect(() => {
    setActiveContext({
      linkParams: wholesaleLinkParams,
      pageType: 'wholesale',
    });
    return () => setActiveContext(null);
  }, [wholesaleItemsParam, categoryFilter, setActiveContext]);

  return (
    <div className="bg-black py-10 lg:py-14 text-white">
      <Container className="space-y-14">
        {/* 1. Hero */}
        <section className="rounded-3xl border border-white/12 bg-gradient-to-br from-[#161616] via-[#0b0b0b] to-[#1a1405] p-6 sm:p-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ffd875]/35 bg-[#ffd875]/10 px-3.5 py-1 text-[11px] font-bold tracking-wider text-[#ffd875] uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Public Wholesale · Mix &amp; Match From {DEFAULT_WHOLESALE_CONFIG.moq} Units</span>
          </div>
          <h1 className="mt-4 font-anton text-4xl uppercase leading-tight tracking-wide text-white sm:text-5xl">
            Wholesale &amp; Bulk Orders
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/75 sm:text-base">
            Stock up on Silly Farms UK mushroom chocolate bars, fruit gummies, Silly Tabs, and heavyweight apparel with automatic quantity-tier savings up to 30% off — no trade account approval required.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href="#bulk-builder"
              className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#ffd875] px-6 text-sm font-bold text-black hover:bg-[#ffe59c]"
            >
              <span>Shop wholesale products</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              href="#wholesale-inquiry"
              className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-black px-5 text-sm font-semibold text-white hover:bg-white/10"
            >
              <span>Ask about large orders</span>
            </a>
          </div>
        </section>

        <QuickAnswer pageKey="/wholesale" />

        {/* 2. Tier Pricing Table */}
        <section className="space-y-5">
          <div>
            <p className="text-xs font-bold tracking-[0.14em] text-[#ffd875] uppercase">
              Volume Tier Ladder
            </p>
            <h2 className="mt-1 font-anton text-3xl uppercase tracking-wide text-white">
              Transparent Bulk Pricing
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DEFAULT_WHOLESALE_CONFIG.tiers
              .filter((t) => t.discountPercent > 0)
              .map((tier) => {
                const exampleUnit = getUnitPriceMinorUnits(sampleBaseMinor, tier.minQty);
                const exampleSaving = (sampleBaseMinor - exampleUnit) * tier.minQty;
                return (
                  <div
                    key={tier.id}
                    className={`rounded-2xl border p-5 space-y-2 ${
                      tier.badge
                        ? 'border-[#ffd875]/60 bg-[#171306]'
                        : 'border-white/12 bg-[#0e0e0e]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-anton text-xl tracking-wide text-white">
                        {tier.label} · {tier.discountPercent}% OFF
                      </span>
                      {tier.badge ? (
                        <span className="rounded-full bg-[#ffd875] px-2.5 py-0.5 text-[10px] font-bold text-black uppercase">
                          {tier.badge}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs font-mono text-[#ffd875]">
                      {tier.maxQty === null ? `${tier.minQty}+ units` : `${tier.minQty}–${tier.maxQty} units`}
                    </p>
                    <p className="text-xs text-white/70">
                      Example from <strong className="text-white">{formatMinorGBP(exampleUnit)}/unit</strong> (save{' '}
                      <strong className="text-[#ffd875]">{formatMinorGBP(exampleSaving)}+</strong> at {tier.minQty} units)
                    </p>
                  </div>
                );
              })}
          </div>
        </section>

        {/* 3. How It Works */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { step: '01', title: 'Choose products', desc: 'Mix and match across chocolate, gummies, Silly Tabs, and tees.' },
            { step: '02', title: 'Set quantities', desc: 'Reach 6+ total units to unlock automatic tier savings up to 30% off.' },
            { step: '03', title: 'Invoice or checkout', desc: 'Download a Proforma PDF invoice, email it, or go straight to checkout.' },
            { step: '04', title: 'Fast UK dispatch', desc: 'Tracked UK delivery in 1–3 business days; free on £300+ or 25+ units.' },
          ].map((s) => (
            <div key={s.step} className="rounded-2xl border border-white/12 bg-[#0d0d0d] p-5 space-y-1.5">
              <span className="font-mono text-xs font-bold text-[#ffd875]">{s.step}</span>
              <h3 className="font-semibold text-white">{s.title}</h3>
              <p className="text-xs leading-relaxed text-white/65">{s.desc}</p>
            </div>
          ))}
        </section>

        {/* 4. Bulk Order Builder */}
        <section id="bulk-builder" className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold tracking-[0.14em] text-[#ffd875] uppercase">
                Interactive Order Builder
              </p>
              <h2 className="mt-1 font-anton text-3xl uppercase tracking-wide text-white">
                Build Your Wholesale Order
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search product or SKU..."
                  aria-label="Search wholesale products"
                  className="h-10 rounded-full border border-white/15 bg-[#0e0e0e] pl-9 pr-4 text-xs text-white placeholder:text-white/40 focus:border-[#ffd875] focus:outline-none"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="h-10 rounded-full border border-white/15 bg-[#0e0e0e] px-4 text-xs text-white focus:border-[#ffd875] focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'ALL' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {resumeBanner ? (
            <div className="rounded-2xl border border-[#ffd875]/45 bg-[#ffd875]/10 px-4 py-3 text-xs text-[#ffd875]">
              {resumeBanner}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left: Product Table */}
            <div className="lg:col-span-8 space-y-4">
              {loading ? (
                <div className="rounded-2xl border border-white/12 bg-[#0d0d0d] p-8 text-center text-sm text-white/60">
                  Loading wholesale catalogue...
                </div>
              ) : (
                <div className="divide-y divide-white/10 rounded-2xl border border-white/12 bg-[#0d0d0d]">
                  {filteredRows.map((row) => {
                    const qty = quantities[row.variantId] ?? 0;
                    const activeUnit =
                      qty > 0
                        ? getUnitPriceMinorUnits(
                            row.basePriceMinorUnits,
                            summary.eligibleUnits || qty,
                            { slug: row.product.slug, category: row.product.category }
                          )
                        : row.basePriceMinorUnits;

                    return (
                      <div
                        key={row.variantId}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {row.imageUrl ? (
                            <img
                              src={row.imageUrl}
                              alt={row.product.name}
                              width={48}
                              height={48}
                              loading="lazy"
                              className="h-12 w-12 shrink-0 rounded-xl border border-white/10 bg-black object-contain p-1"
                            />
                          ) : null}
                          <div className="min-w-0">
                            <Link
                              to={`/products/${row.product.slug}`}
                              className="font-semibold text-sm text-white hover:text-[#ffd875] truncate block"
                            >
                              {row.product.name}
                            </Link>
                            <p className="text-[11px] text-white/55 truncate">
                              {row.variantTitle} · SKU: <span className="font-mono">{row.sku}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 sm:justify-end">
                          <div className="text-right">
                            <p className="text-sm font-semibold tabular-nums text-white">
                              {formatMinorGBP(activeUnit)}
                              <span className="text-[11px] text-white/45"> /unit</span>
                            </p>
                            {qty > 0 ? (
                              <p className="text-[11px] font-mono text-[#ffd875] tabular-nums">
                                Line: {formatMinorGBP(activeUnit * qty)}
                              </p>
                            ) : null}
                          </div>

                          <div className="flex items-center rounded-full border border-white/20 bg-black">
                            <button
                              type="button"
                              aria-label={`Decrease ${row.product.name} quantity`}
                              onClick={() => setQty(row.variantId, qty - 1)}
                              className="flex h-11 w-10 items-center justify-center text-white/75 hover:text-white cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={500}
                              value={qty}
                              aria-label={`${row.product.name} (${row.variantTitle}) quantity`}
                              onChange={(e) =>
                                setQty(row.variantId, Number.parseInt(e.target.value || '0', 10))
                              }
                              className="w-12 bg-transparent text-center font-mono text-xs font-semibold text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label={`Increase ${row.product.name} quantity`}
                              onClick={() => setQty(row.variantId, qty + 1)}
                              className="flex h-11 w-10 items-center justify-center text-white/75 hover:text-white cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Paste SKU Quick-Add */}
              <div className="rounded-2xl border border-white/12 bg-[#0d0d0d] p-4 space-y-2.5">
                <p className="text-xs font-semibold text-white">
                  Quick-add by SKU (one per line, e.g. <code className="font-mono text-[#ffd875]">SF-BAR-MILKCHOCOLAT-1:12</code>)
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <textarea
                    rows={2}
                    value={skuPaste}
                    onChange={(e) => setSkuPaste(e.target.value)}
                    placeholder="SF-BAR-MILKCHOCOLAT-1:12"
                    className="flex-1 rounded-xl border border-white/15 bg-black p-2.5 font-mono text-xs text-white placeholder:text-white/35"
                  />
                  <button
                    type="button"
                    onClick={handleQuickSkuAdd}
                    className="sf-btn-press min-h-[44px] rounded-xl border border-[#ffd875]/45 bg-[#ffd875]/10 px-4 text-xs font-bold text-[#ffd875] hover:bg-[#ffd875]/20 cursor-pointer"
                  >
                    Add SKUs
                  </button>
                </div>
                {skuPasteMsg ? <p className="text-xs text-[#ffd875]">{skuPasteMsg}</p> : null}
              </div>
            </div>

            {/* Right: Running Summary + Checkout + Invoice Actions */}
            <aside className="lg:col-span-4">
              <div className="sticky top-24 rounded-2xl border border-white/15 bg-[#0e0e0e] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-anton text-2xl uppercase tracking-wide text-white">
                    Order Summary
                  </h3>
                  <span className="rounded-full bg-[#ffd875]/15 px-3 py-1 font-mono text-xs font-bold text-[#ffd875]">
                    {summary.activeTier.label} ({summary.activeTier.discountPercent}% off)
                  </span>
                </div>

                {summary.nextTierNudge ? (
                  <div className="rounded-xl border border-[#ffd875]/30 bg-[#ffd875]/10 p-3 text-xs text-[#ffd875]">
                    Add <strong>{summary.nextTierNudge.unitsNeeded}</strong> more unit
                    {summary.nextTierNudge.unitsNeeded === 1 ? '' : 's'} to unlock{' '}
                    <strong>{summary.nextTierNudge.nextTier.label}</strong> (
                    {summary.nextTierNudge.nextTier.discountPercent}% off).
                  </div>
                ) : null}

                <dl className="space-y-2 border-t border-white/10 pt-3 text-xs">
                  <div className="flex justify-between text-white/70">
                    <dt>Total Units</dt>
                    <dd className="font-mono font-semibold text-white">{summary.totalUnits}</dd>
                  </div>
                  <div className="flex justify-between text-white/70">
                    <dt>Retail Subtotal</dt>
                    <dd className="font-mono tabular-nums">
                      {formatMinorGBP(summary.retailSubtotalMinorUnits)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[#ffd875]">
                    <dt>Tier Savings</dt>
                    <dd className="font-mono font-semibold tabular-nums">
                      -{formatMinorGBP(summary.totalSavingsMinorUnits)}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-white/10 pt-2 text-base font-bold text-white">
                    <dt>Wholesale Subtotal</dt>
                    <dd className="font-mono tabular-nums text-[#ffd875]">
                      {formatMinorGBP(summary.wholesaleSubtotalMinorUnits)}
                    </dd>
                  </div>
                </dl>

                {/* Optional Buyer Details Toggle for Invoice */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowBuyerFields((p) => !p)}
                    className="text-xs font-semibold text-white/65 underline underline-offset-4 hover:text-[#ffd875] cursor-pointer"
                  >
                    {showBuyerFields ? 'Hide invoice buyer details' : '+ Add company / PO details to invoice'}
                  </button>
                  {showBuyerFields ? (
                    <div className="mt-3 space-y-2">
                      <input
                        type="text"
                        placeholder="Your name"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        className="h-9 w-full rounded-lg border border-white/15 bg-black px-3 text-xs text-white"
                      />
                      <input
                        type="text"
                        placeholder="Company name"
                        value={buyerCompany}
                        onChange={(e) => setBuyerCompany(e.target.value)}
                        className="h-9 w-full rounded-lg border border-white/15 bg-black px-3 text-xs text-white"
                      />
                      <input
                        type="email"
                        placeholder="Buyer email"
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        className="h-9 w-full rounded-lg border border-white/15 bg-black px-3 text-xs text-white"
                      />
                      <input
                        type="text"
                        placeholder="Delivery address"
                        value={buyerAddress}
                        onChange={(e) => setBuyerAddress(e.target.value)}
                        className="h-9 w-full rounded-lg border border-white/15 bg-black px-3 text-xs text-white"
                      />
                      <input
                        type="text"
                        placeholder="PO reference (optional)"
                        value={buyerPo}
                        onChange={(e) => setBuyerPo(e.target.value)}
                        className="h-9 w-full rounded-lg border border-white/15 bg-black px-3 text-xs text-white"
                      />
                    </div>
                  ) : null}
                </div>

                {!summary.meetsMoq ? (
                  <p className="text-[11px] text-white/55">
                    Select at least {DEFAULT_WHOLESALE_CONFIG.moq} units to create your Proforma Invoice (or proceed directly to checkout).
                  </p>
                ) : null}

                {/* 3 Mandatory Actions in exact order: Checkout -> Download your invoice -> Send invoice by email */}
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    disabled={summary.lines.length === 0}
                    onClick={handleCheckout}
                    className="sf-btn-press inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#ffd875] px-5 text-sm font-bold text-black hover:bg-[#ffe59c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    <span>Checkout</span>
                  </button>

                  <button
                    type="button"
                    disabled={!summary.meetsMoq || downloadingPdf}
                    onClick={handleDownloadInvoice}
                    className="sf-btn-press inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-white/25 bg-black px-5 text-xs font-bold text-white hover:border-[#ffd875] hover:text-[#ffd875] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>{downloadingPdf ? 'Generating PDF...' : 'Download your invoice'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!summary.meetsMoq}
                    onClick={() => {
                      setEmailModalError(null);
                      setEmailModalOpen(true);
                    }}
                    className="sf-btn-press inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-white/25 bg-black px-5 text-xs font-bold text-white hover:border-[#ffd875] hover:text-[#ffd875] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>Send invoice by email</span>
                  </button>

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/60 px-3.5 py-2">
                    <span className="text-[11px] font-medium text-white/65">
                      Ask wholesale desk
                    </span>
                    <ContactChannelButtons
                      variant="card"
                      location="wholesale"
                      pageType="wholesale"
                      linkParams={wholesaleLinkParams}
                    />
                  </div>

                  {summary.lines.length > 0 ? (
                    <div className="flex items-center justify-between pt-1 text-[11px]">
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="inline-flex items-center gap-1 text-white/60 hover:text-[#ffd875] cursor-pointer"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Export items as Excel (CSV)</span>
                      </button>
                      <button
                        type="button"
                        onClick={pushSelectionToCart}
                        className="text-white/60 hover:text-white underline cursor-pointer"
                      >
                        Add all to cart
                      </button>
                    </div>
                  ) : null}
                </div>

                <div aria-live="polite" className="text-xs">
                  {invoiceStatusMsg ? (
                    <p className="text-[#ffd875]">{invoiceStatusMsg}</p>
                  ) : null}
                  {invoiceError ? <p className="text-[#ff9b9b]">{invoiceError}</p> : null}
                </div>
              </div>
            </aside>
          </div>
        </section>

        {/* 5. Benefits & SEO Content */}
        <section className="grid grid-cols-1 gap-6 rounded-3xl border border-white/12 bg-[#0d0d0d] p-6 sm:p-8 lg:grid-cols-2">
          <div className="space-y-3">
            <h2 className="font-anton text-2xl uppercase tracking-wide text-white">
              UK Wholesale Supply Built for Speed &amp; Transparency
            </h2>
            <p className="text-sm leading-relaxed text-white/75">
              Every Silly Farms UK wholesale order ships with published Certificates of Analysis (COAs) across our mushroom chocolate bars, fruit gummies, and Silly Tabs range. Whether you are stocking a retail shelf or ordering for group events, our whole-cart tier engine automatically applies up to 30% savings from 6 units upwards.
            </p>
            <p className="text-sm leading-relaxed text-white/75">
              Need internal sign-off before paying? Generate a Proforma Invoice PDF with your exact SKU breakdown, variant sizes, and GBP totals in one click — or email it with a direct resume link to complete checkout later.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-2xl border border-white/10 bg-black p-4 space-y-1">
              <ShieldCheck className="h-5 w-5 text-[#ffd875]" aria-hidden="true" />
              <p className="font-bold text-white">Lab-Tested COAs</p>
              <p className="text-white/60">Independent batch reports published on /pages/coas.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black p-4 space-y-1">
              <Truck className="h-5 w-5 text-[#ffd875]" aria-hidden="true" />
              <p className="font-bold text-white">Free Bulk Delivery</p>
              <p className="text-white/60">Free UK tracked shipping from 25+ units or £300+.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black p-4 space-y-1">
              <CheckCircle2 className="h-5 w-5 text-[#ffd875]" aria-hidden="true" />
              <p className="font-bold text-white">UK Bank &amp; 5% Off Crypto</p>
              <p className="text-white/60">Pay by UK Faster Payments or save an extra 5% with crypto.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black p-4 space-y-1">
              <Link to="/policies/refund-policy" className="font-bold text-[#ffd875] hover:underline">
                UK Return &amp; Refund Policy →
              </Link>
              <p className="text-white/60">Clear UK terms and responsive support at {STORE_CONFIG.email}.</p>
            </div>
          </div>
        </section>

        {/* 6. Large-Order Contact Form (500+ units) */}
        <section id="wholesale-inquiry" className="grid grid-cols-1 gap-8 rounded-3xl border border-white/12 bg-[#0d0d0d] p-6 sm:p-8 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-bold tracking-[0.14em] text-[#ffd875] uppercase">
              500+ Units &amp; Custom Quotes
            </p>
            <h2 className="font-anton text-3xl uppercase tracking-wide text-white">
              Ask About Large Orders
            </h2>
            <p className="text-sm leading-relaxed text-white/70">
              Ordering 500+ units or recurring monthly stock? Send our UK wholesale desk your target quantities and we will reply with lead times and pallet/carton scheduling.
            </p>
            <ContactChannelButtons
              variant="labelled"
              location="wholesale"
              pageType="wholesale"
              whatsappLabel="Wholesale on WhatsApp"
              telegramLabel="Wholesale on Telegram"
              linkParams={wholesaleLinkParams}
            />
          </div>

          <form onSubmit={handleInquirySubmit} className="lg:col-span-7 space-y-3">
            <input
              type="text"
              name="website"
              value={inqHoneypot}
              onChange={(e) => setInqHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden="true"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Full name *"
                value={inqName}
                onChange={(e) => setInqName(e.target.value)}
                className="h-11 rounded-xl border border-white/15 bg-black px-3.5 text-sm text-white"
              />
              <input
                type="email"
                required
                placeholder="Email address *"
                value={inqEmail}
                onChange={(e) => setInqEmail(e.target.value)}
                className="h-11 rounded-xl border border-white/15 bg-black px-3.5 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="tel"
                placeholder="Phone (optional)"
                value={inqPhone}
                onChange={(e) => setInqPhone(e.target.value)}
                className="h-11 rounded-xl border border-white/15 bg-black px-3.5 text-sm text-white"
              />
              <input
                type="text"
                required
                placeholder="Product interest *"
                value={inqInterest}
                onChange={(e) => setInqInterest(e.target.value)}
                className="h-11 rounded-xl border border-white/15 bg-black px-3.5 text-sm text-white"
              />
              <input
                type="text"
                required
                placeholder="Estimated qty *"
                value={inqQty}
                onChange={(e) => setInqQty(e.target.value)}
                className="h-11 rounded-xl border border-white/15 bg-black px-3.5 text-sm text-white"
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Tell us about your order timeline and delivery postcode *"
              value={inqMessage}
              onChange={(e) => setInqMessage(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black p-3.5 text-sm text-white"
            />
            {inqError ? <p className="text-xs text-[#ff9b9b]">{inqError}</p> : null}
            {inqSuccess ? <p className="text-xs text-[#ffd875]">{inqSuccess}</p> : null}
            <button
              type="submit"
              disabled={inqSubmitting}
              className="sf-btn-press inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#ffd875] px-6 text-sm font-bold text-black hover:bg-[#ffe59c] disabled:opacity-50 cursor-pointer"
            >
              {inqSubmitting ? 'Sending...' : 'Submit Wholesale Inquiry'}
            </button>
          </form>
        </section>

        {/* 7. FAQ */}
        <section className="space-y-4">
          <h2 className="font-anton text-3xl uppercase tracking-wide text-white">
            Wholesale FAQs
          </h2>
          <div className="divide-y divide-white/12 rounded-2xl border border-white/12 bg-[#0d0d0d]">
            {WHOLESALE_FAQS.map((faq) => (
              <div key={faq.q} className="p-5 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#ffd875]">{faq.q}</h3>
                <p className="text-sm text-white/75">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>
      </Container>

      {/* Email Proforma Invoice Dialog */}
      {emailModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="email-invoice-title"
          className="sf-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="sf-modal-panel w-full max-w-md rounded-2xl border border-white/15 bg-[#101010] p-6 text-white space-y-4">
            <div className="flex items-center justify-between">
              <h3 id="email-invoice-title" className="font-anton text-2xl uppercase text-white">
                Send Invoice by Email
              </h3>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setEmailModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleEmailInvoiceSubmit} className="space-y-3">
              <input
                type="text"
                value={modalHoneypot}
                onChange={(e) => setModalHoneypot(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                aria-hidden="true"
              />
              <div>
                <label htmlFor="inv-email" className="block text-xs font-semibold text-white/80 mb-1">
                  Recipient Email *
                </label>
                <input
                  id="inv-email"
                  type="email"
                  required
                  value={modalEmail}
                  onChange={(e) => setModalEmail(e.target.value)}
                  placeholder="buyer@company.co.uk"
                  className="h-11 w-full rounded-xl border border-white/15 bg-black px-3 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="inv-name" className="block text-xs font-semibold text-white/80 mb-1">
                  Name (optional)
                </label>
                <input
                  id="inv-name"
                  type="text"
                  value={modalName}
                  onChange={(e) => setModalName(e.target.value)}
                  className="h-11 w-full rounded-xl border border-white/15 bg-black px-3 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="inv-note" className="block text-xs font-semibold text-white/80 mb-1">
                  Note (optional)
                </label>
                <textarea
                  id="inv-note"
                  rows={2}
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black p-3 text-sm text-white"
                />
              </div>
              <label className="flex items-start gap-2.5 text-xs text-white/75 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modalCopyToStore}
                  onChange={(e) => setModalCopyToStore(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#ffd875]"
                />
                <span>
                  Send a copy of this request to {STORE_CONFIG.name} so they can contact me about this order.
                </span>
              </label>

              {emailModalError ? (
                <p role="alert" className="text-xs text-[#ff9b9b]">
                  {emailModalError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={sendingEmail}
                className="sf-btn-press inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#ffd875] px-5 text-sm font-bold text-black hover:bg-[#ffe59c] disabled:opacity-50 cursor-pointer"
              >
                {sendingEmail ? 'Sending Invoice...' : 'Send Proforma Invoice'}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
