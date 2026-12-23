import {
  ArrowRight,
  CheckCircle2,
  Coins,
  ExternalLink,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { QuestionFaqSection } from '../components/seo/QuestionFaqSection.tsx';
import { QuickAnswer } from '../components/seo/QuickAnswer.tsx';
import { Container } from '../components/ui/Container.tsx';
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon.tsx';
import { STORE_CONFIG } from '../config/store.ts';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';

interface CryptoProviderOption {
  readonly id: 'moonpay' | 'bitcoincom' | 'coinbase';
  readonly optionLabel: string;
  readonly name: string;
  readonly tagline: string;
  readonly url: string;
  readonly urlLabel: string;
  readonly bestFor: string;
  readonly steps: readonly string[];
}

const CRYPTO_PROVIDER_OPTIONS: readonly CryptoProviderOption[] = [
  {
    id: 'moonpay',
    optionLabel: 'Option #1',
    name: 'MoonPay',
    tagline: 'Fast debit/credit card, Apple Pay & UK bank-to-crypto checkout in minutes.',
    url: 'https://www.moonpay.com/buy',
    urlLabel: 'Open MoonPay.com',
    bestFor: 'Fastest for first-time buyers',
    steps: [
      `Place your order on ${STORE_CONFIG.domain}/checkout and select Cryptocurrency (5% Off) to automatically deduct 5% from your basket.`,
      'Copy the exact GBP order total and the Silly Farms UK wallet address shown on your order confirmation screen or via WhatsApp.',
      'Visit MoonPay.com, select Bitcoin (BTC), Ethereum (ETH), USDT, or USDC, and enter your discounted order total in GBP.',
      'Paste the Silly Farms UK receiving wallet address as the destination wallet (double-check every character).',
      'Complete quick verification and pay with your debit/credit card, Apple Pay, or bank transfer.',
      'Once MoonPay shows the status as "Completed", take a screenshot and submit your transaction reference on checkout or send it to us with your order number.',
    ],
  },
  {
    id: 'bitcoincom',
    optionLabel: 'Option #2',
    name: 'buy.bitcoin.com',
    tagline: 'Simple direct Bitcoin & crypto purchases sent straight to our wallet.',
    url: 'https://buy.bitcoin.com/',
    urlLabel: 'Open buy.bitcoin.com',
    bestFor: 'Direct BTC / ETH transfers',
    steps: [
      `Complete checkout on ${STORE_CONFIG.domain} selecting Cryptocurrency (5% discount applied automatically).`,
      'Note your unique order reference (SF-...) and our receiving wallet address from your confirmation screen or confirmation email.',
      'Go to buy.bitcoin.com, choose your cryptocurrency (e.g. BTC or ETH), and enter your discounted order total.',
      'Enter our Silly Farms UK wallet address as the receiving address.',
      'Follow the on-screen payment prompts to confirm your purchase.',
      'When the transaction status shows "Completed", send us a screenshot along with your order number via WhatsApp or email.',
    ],
  },
  {
    id: 'coinbase',
    optionLabel: 'Option #3',
    name: 'Coinbase.com',
    tagline: 'Trusted UK exchange for instant crypto purchases and wallet transfers.',
    url: 'https://www.coinbase.com/',
    urlLabel: 'Open Coinbase.com',
    bestFor: 'Existing crypto wallet users',
    steps: [
      `Place your order on ${STORE_CONFIG.domain}/checkout and select Cryptocurrency to lock in your automatic 5% OFF.`,
      'Sign in to your Coinbase account (or create one) and purchase BTC, ETH, USDT, or USDC for your discounted order amount.',
      'Select "Send & Receive" -> "Send" in Coinbase.',
      'Paste the exact Silly Farms UK wallet address shared for your order and confirm the send amount.',
      'Review the network fee and click "Send Now" to broadcast the transaction.',
      'Take a screenshot once the transfer is marked "Completed" and share it with us via WhatsApp or email (or submit the TX hash on checkout).',
    ],
  },
];

export function HowToPayCryptoPage() {
  const [selectedId, setSelectedId] = useState<CryptoProviderOption['id']>('moonpay');
  const activeProvider =
    CRYPTO_PROVIDER_OPTIONS.find((opt) => opt.id === selectedId) ?? CRYPTO_PROVIDER_OPTIONS[0];

  const whatsappHref = `${STORE_CONFIG.whatsappUrl}?text=${encodeURIComponent(
    `Hi ${STORE_CONFIG.name}, I'm ready to send my completed crypto payment screenshot for my order on ${STORE_CONFIG.domain}.`
  )}`;

  useDocumentMeta({
    title: 'How to Buy & Pay with Crypto (Save 5%) | Silly Farms UK',
    description:
      'Step-by-step guide to paying with Bitcoin (BTC), Ethereum (ETH), USDT, or USDC on Silly Farms UK using MoonPay, buy.bitcoin.com, or Coinbase for an automatic 5% discount.',
    canonicalPath: '/how-to-pay-with-crypto',
  });

  return (
    <div className="bg-black py-10 lg:py-14 text-white">
      <Container className="max-w-5xl space-y-8">
        {/* Hero Banner */}
        <section className="rounded-3xl border border-white/12 bg-gradient-to-br from-[#141414] via-[#0b0b0b] to-[#171204] p-6 sm:p-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ffd875]/35 bg-[#ffd875]/10 px-3.5 py-1 text-[11px] font-bold tracking-wider text-[#ffd875] uppercase">
            <Coins className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Automatic 5% OFF · No Coupon Code Needed</span>
          </div>

          <h1 className="mt-4 font-anton text-3xl uppercase leading-tight tracking-wide text-white sm:text-5xl">
            How to Buy &amp; Pay with Crypto (Save 5%)
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/75 sm:text-base">
            Paying with Cryptocurrency (<strong className="text-white">BTC / ETH / USDT / USDC</strong>) on{' '}
            <strong className="text-white">{STORE_CONFIG.name}</strong> automatically deducts{' '}
            <strong className="text-[#ffd875]">5% off your basket</strong> at checkout. Don&apos;t have crypto yet? Follow one of our 3 easy payment options below.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/collections/all"
              className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#ffd875] px-6 text-sm font-bold text-black hover:bg-[#ffe59c]"
            >
              <span>Shop &amp; Save 5%</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-bold text-white hover:bg-[#1ebe5d]"
            >
              <WhatsAppIcon className="h-4 w-4 text-white" />
              <span>Need Help? Chat on WhatsApp</span>
            </a>
          </div>
        </section>

        <QuickAnswer pageKey="/how-to-pay-with-crypto" />

        {/* Provider Selector */}
        <section className="space-y-4">
          <p className="text-xs font-bold tracking-[0.14em] text-[#ffd875] uppercase">
            Payment Instructions — Choose Your Provider
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {CRYPTO_PROVIDER_OPTIONS.map((provider) => {
              const isSelected = provider.id === activeProvider.id;
              return (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => setSelectedId(provider.id)}
                  className={`sf-card-hover flex flex-col justify-between rounded-2xl border p-5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#ffd875] bg-[#1a1506] ring-1 ring-[#ffd875]/35'
                      : 'border-white/12 bg-[#0e0e0e] hover:border-white/30'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#ffd875]">
                        {provider.optionLabel}
                      </span>
                      <span className="rounded-full border border-white/15 bg-black px-2.5 py-0.5 text-[10px] font-semibold text-white/75">
                        {provider.bestFor}
                      </span>
                    </div>
                    <h2 className="mt-2 font-anton text-2xl tracking-wide text-white">
                      {provider.name}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-white/65">
                      {provider.tagline}
                    </p>
                  </div>

                  <span
                    className={`mt-4 inline-flex items-center gap-1 text-xs font-semibold ${
                      isSelected ? 'text-[#ffd875]' : 'text-white/55'
                    }`}
                  >
                    <span>{isSelected ? 'Viewing steps below' : 'View steps'}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Provider Steps */}
        <section className="rounded-3xl border border-white/12 bg-[#0d0d0d] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-xs font-bold text-[#ffd875]">
                {activeProvider.optionLabel} · Step-by-Step Guide
              </p>
              <h2 className="mt-1 font-anton text-2xl uppercase tracking-wide text-white sm:text-3xl">
                Paying via {activeProvider.name}
              </h2>
            </div>
            <a
              href={activeProvider.url}
              target="_blank"
              rel="noopener noreferrer"
              className="sf-btn-press inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full border border-[#ffd875]/45 bg-[#ffd875]/10 px-4 text-xs font-bold text-[#ffd875] hover:bg-[#ffd875]/20"
            >
              <span>{activeProvider.urlLabel}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <ol className="space-y-3">
            {activeProvider.steps.map((stepText, idx) => (
              <li
                key={stepText}
                className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-[#141414] p-4"
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#ffd875] font-mono text-xs font-bold text-black">
                  {idx + 1}
                </span>
                <p className="pt-0.5 text-sm leading-relaxed text-white/85">{stepText}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Important Final Step */}
        <section className="rounded-3xl border border-[#ffd875]/35 bg-[#ffd875]/10 p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#ffd875]/30 bg-black text-[#ffd875]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-extrabold tracking-wider text-[#ffd875] uppercase">
                  Important Final Step
                </p>
                <h2 className="mt-1 font-anton text-xl uppercase tracking-wide text-white sm:text-2xl">
                  Send Your Screenshot Once “Completed”
                </h2>
                <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-white/80">
                  After payment is made, please send us a screenshot once the status shows{' '}
                  <strong className="text-white">“Completed”</strong> along with your order reference (
                  <code className="font-mono text-xs text-[#ffd875]">SF-...</code>) via WhatsApp or email ({STORE_CONFIG.email}) for prompt dispatch.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2.5">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#25D366] px-5 text-xs font-bold text-white hover:bg-[#1ebe5d]"
              >
                <WhatsAppIcon className="h-4 w-4 text-white" />
                <span>Send via WhatsApp</span>
              </a>
              <a
                href={`mailto:${STORE_CONFIG.email}?subject=${encodeURIComponent(
                  'Crypto Payment Screenshot — Silly Farms UK'
                )}`}
                className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-black px-5 text-xs font-bold text-white hover:bg-white/10"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>Email Screenshot</span>
              </a>
            </div>
          </div>
        </section>

        {/* Trust Row */}
        <div className="flex flex-wrap items-center justify-center gap-6 pt-2 text-xs text-white/60">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#ffd875]" aria-hidden="true" />
            Automatic 5% OFF Crypto Orders
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#ffd875]" aria-hidden="true" />
            BTC · ETH · USDT · USDC Accepted
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#ffd875]" aria-hidden="true" />
            Minimum Order £100 · Free UK Delivery £300+
          </span>
        </div>
      </Container>

      <div className="mt-12">
        <QuestionFaqSection
          pageKey="/how-to-pay-with-crypto"
          heading="Crypto checkout FAQs (5% Instant Discount)"
        />
      </div>
    </div>
  );
}
