import { useState } from 'react';
import type { FormEvent } from 'react';
import { Globe, Mail, MapPin } from 'lucide-react';
import { QuestionFaqSection } from '../components/seo/QuestionFaqSection.tsx';
import { QuickAnswer } from '../components/seo/QuickAnswer.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Container } from '../components/ui/Container.tsx';
import { WhatsAppIcon } from '../components/ui/WhatsAppIcon.tsx';
import { STORE_CONFIG } from '../config/store.ts';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';

interface ContactFormState {
  name: string;
  email: string;
  subject: string;
  message: string;
}

function createDraftIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `contact-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ContactPage() {
  const [form, setForm] = useState<ContactFormState>({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    createDraftIdempotencyKey()
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverResponse, setServerResponse] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useDocumentMeta({
    title: 'Contact Silly Farms UK | Enquiries & Supplier Onboarding',
    description:
      'Get in touch with Silly Farms UK at info@sillyfarms.co.uk or submit an enquiry using our storefront contact form.',
    canonicalPath: '/contact',
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setServerResponse(null);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({ ...form, idempotencyKey }),
      });

      const data = (await response.json()) as {
        accepted?: boolean;
        errors?: Record<string, string>;
        previewModeNotice?: string;
        error?: string;
      };

      if (!response.ok || !data.accepted) {
        if (data.errors) {
          setFieldErrors(data.errors);
        }
        setServerResponse({
          ok: false,
          message:
            data.error ??
            'Please review the highlighted fields before submitting your enquiry.',
        });
        return;
      }

      setServerResponse({
        ok: true,
        message:
          data.previewModeNotice ??
          `Enquiry recorded. For urgent correspondence, contact ${STORE_CONFIG.email} directly.`,
      });
      setForm({ name: '', email: '', subject: '', message: '' });
      setIdempotencyKey(createDraftIdempotencyKey());
    } catch {
      setServerResponse({
        ok: false,
        message: `Unable to reach the server right now. You can email ${STORE_CONFIG.email} directly.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="py-12 lg:py-16">
      <Container>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <p className="sf-kicker">Contact Us</p>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--sf-text-primary)]">
                Get in touch with {STORE_CONFIG.name}
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[var(--sf-text-secondary)]">
                For supplier onboarding, product documentation, or general UK storefront enquiries, reach our team directly by email or via this form.
              </p>
            </div>

            <QuickAnswer pageKey="/contact" />

            <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] divide-y divide-[var(--sf-border-hairline)]">
              <div className="flex items-start gap-3.5 p-5">
                <Mail className="mt-0.5 h-5 w-5 text-[var(--sf-accent-primary)] shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs font-medium text-[var(--sf-text-muted)]">
                    Business Email
                  </p>
                  <a
                    href={`mailto:${STORE_CONFIG.email}`}
                    className="mt-0.5 block text-sm font-semibold text-[var(--sf-accent-primary)] hover:underline underline-offset-4"
                  >
                    {STORE_CONFIG.email}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-5">
                <Globe className="mt-0.5 h-5 w-5 text-[var(--sf-accent-primary)] shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs font-medium text-[var(--sf-text-muted)]">
                    Storefront Domain
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[var(--sf-text-primary)]">
                    {STORE_CONFIG.baseUrl}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-5">
                <MapPin className="mt-0.5 h-5 w-5 text-[var(--sf-accent-primary)] shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs font-medium text-[var(--sf-text-muted)]">
                    Target Market
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[var(--sf-text-primary)]">
                    United Kingdom (GBP £)
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-5">
                <WhatsAppIcon className="mt-0.5 h-5 w-5 text-[#25D366] shrink-0" />
                <div>
                  <p className="text-xs font-medium text-[var(--sf-text-muted)]">
                    WhatsApp Support
                  </p>
                  <a
                    href={STORE_CONFIG.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-0.5 inline-block text-sm font-semibold text-[#25D366] hover:underline underline-offset-4"
                  >
                    Chat with us on WhatsApp →
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 sm:p-8 space-y-5"
            >
              <h2 className="text-xl font-semibold text-[var(--sf-text-primary)]">
                Send an Enquiry
              </h2>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-name"
                    className="block text-xs font-semibold text-[var(--sf-text-primary)]"
                  >
                    Full Name
                  </label>
                  <input
                    id="contact-name"
                    name="name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Alex Taylor"
                    className="min-h-[44px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3.5 text-sm text-[var(--sf-text-primary)] focus:border-[var(--sf-accent-primary)] focus:outline-none"
                  />
                  {fieldErrors.name ? (
                    <p className="text-xs text-[var(--sf-status-blocked)]">{fieldErrors.name}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-email"
                    className="block text-xs font-semibold text-[var(--sf-text-primary)]"
                  >
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="alex@example.co.uk"
                    className="min-h-[44px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3.5 text-sm text-[var(--sf-text-primary)] focus:border-[var(--sf-accent-primary)] focus:outline-none"
                  />
                  {fieldErrors.email ? (
                    <p className="text-xs text-[var(--sf-status-blocked)]">{fieldErrors.email}</p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="contact-subject"
                  className="block text-xs font-semibold text-[var(--sf-text-primary)]"
                >
                  Subject
                </label>
                <input
                  id="contact-subject"
                  name="subject"
                  type="text"
                  required
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Supplier enquiry or storefront question"
                  className="min-h-[44px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3.5 text-sm text-[var(--sf-text-primary)] focus:border-[var(--sf-accent-primary)] focus:outline-none"
                />
                {fieldErrors.subject ? (
                  <p className="text-xs text-[var(--sf-status-blocked)]">{fieldErrors.subject}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-semibold text-[var(--sf-text-primary)]"
                >
                  Message
                </label>
                <textarea
                  id="contact-message"
                  name="message"
                  rows={5}
                  required
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="Share details of your enquiry..."
                  className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3.5 text-sm text-[var(--sf-text-primary)] focus:border-[var(--sf-accent-primary)] focus:outline-none"
                />
                {fieldErrors.message ? (
                  <p className="text-xs text-[var(--sf-status-blocked)]">{fieldErrors.message}</p>
                ) : null}
              </div>

              <Button type="submit" variant="primary" size="lg" disabled={submitting}>
                {submitting ? 'Validating Enquiry...' : 'Submit Enquiry'}
              </Button>

              {serverResponse ? (
                <div
                  role="status"
                  className={`rounded-[var(--sf-radius-md)] border p-4 text-xs leading-relaxed ${
                    serverResponse.ok
                      ? 'border-[var(--sf-status-approved)]/30 bg-[var(--sf-status-approved-bg)] text-[var(--sf-status-approved)]'
                      : 'border-[var(--sf-status-blocked)]/30 bg-[var(--sf-status-blocked-bg)] text-[var(--sf-status-blocked)]'
                  }`}
                >
                  {serverResponse.message}
                </div>
              ) : null}
            </form>
          </div>
        </div>
      </Container>

      <div className="mt-12">
        <QuestionFaqSection
          pageKey="/contact"
          heading="Ordering, shipping & support FAQs"
        />
      </div>
    </div>
  );
}
