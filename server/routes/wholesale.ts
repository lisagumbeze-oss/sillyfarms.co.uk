import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getServerEnv } from '../config/env.ts';
import { getDb } from '../db/client.ts';
import { contactSubmissions } from '../db/schema/contact.ts';
import { getClientIp } from '../middleware/adminAuth.ts';
import { sanitizePlainText } from '../middleware/security.ts';
import { emailService } from '../services/email/emailService.ts';
import { consumeRequestRateLimit } from '../services/rateLimiter.ts';
import {
  buildWholesaleCsvExport,
  computeServerWholesaleQuote,
  formatMinorGbpPlain,
  generateProformaInvoicePdf,
  loadWholesaleConfig,
  resumeWholesaleInvoiceByToken,
  saveWholesaleInvoiceSnapshot,
} from '../services/wholesaleService.ts';

export const wholesaleRouter = Router();

const itemSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1).max(500),
});

const buyerSchema = z.object({
  name: z.string().trim().max(160).optional(),
  company: z.string().trim().max(160).optional(),
  email: z.string().trim().email().max(255).optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(500).optional(),
  poNumber: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(1000).optional(),
  copyToStore: z.boolean().optional(),
});

const quoteBodySchema = z.object({
  items: z.array(itemSchema).min(1).max(150),
  buyer: buyerSchema.optional(),
});

const emailInvoiceBodySchema = z.object({
  items: z.array(itemSchema).min(1).max(150),
  email: z.string().trim().email().max(255),
  name: z.string().trim().max(160).optional(),
  company: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(1000).optional(),
  copyToStore: z.boolean().optional(),
  website: z.string().max(100).optional(), // honeypot
});

const inquirySchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(40).optional(),
  productInterest: z.string().trim().min(2).max(200),
  estimatedQuantity: z.string().trim().min(1).max(60),
  message: z.string().trim().min(10).max(2000),
  website: z.string().max(100).optional(), // honeypot
});

wholesaleRouter.get('/config', (_req, res) => {
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.json(loadWholesaleConfig());
});

wholesaleRouter.post('/quote', async (req, res, next) => {
  try {
    const parsed = quoteBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid wholesale selection.' });
      return;
    }
    const quote = await computeServerWholesaleQuote(parsed.data.items);
    res.json({ quote });
  } catch (err) {
    next(err);
  }
});

wholesaleRouter.post('/invoices/download', async (req, res, next) => {
  try {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');

    const parsed = quoteBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select valid products to generate your invoice.' });
      return;
    }

    const env = getServerEnv();
    const quote = await computeServerWholesaleQuote(parsed.data.items);
    if (!quote.meetsMoq) {
      res.status(400).json({
        error: `Minimum wholesale order is ${loadWholesaleConfig().moq} units.`,
      });
      return;
    }

    await saveWholesaleInvoiceSnapshot({
      quote,
      buyer: parsed.data.buyer,
      status: 'GENERATED',
    });

    const pdfBytes = await generateProformaInvoicePdf({
      quote,
      buyer: parsed.data.buyer,
      appUrl: env.appUrl,
    });

    const dateTag = quote.issueDateIso.slice(0, 10);
    const filename = `Invoice-Silly-Farms-UK-${quote.invoiceNumber}-${dateTag}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(Buffer.from(pdfBytes));
  } catch (err) {
    next(err);
  }
});

wholesaleRouter.post('/invoices/csv', async (req, res, next) => {
  try {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');

    const parsed = quoteBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select valid products to export.' });
      return;
    }

    const quote = await computeServerWholesaleQuote(parsed.data.items);
    const csv = buildWholesaleCsvExport(quote);
    const dateTag = quote.issueDateIso.slice(0, 10);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Wholesale-Items-Silly-Farms-UK-${dateTag}.csv"`
    );
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

wholesaleRouter.post('/invoices/email', async (req, res, next) => {
  try {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');

    const parsed = emailInvoiceBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email address and selection.' });
      return;
    }

    if (parsed.data.website && parsed.data.website.trim().length > 0) {
      res.status(200).json({ sent: true });
      return;
    }

    const ip = getClientIp(req);
    const [ipRate, emailRate] = await Promise.all([
      consumeRequestRateLimit({
        scope: 'wholesale_invoice_email_ip',
        key: ip,
        maxRequests: 5,
        windowMs: 60 * 60_000,
      }),
      consumeRequestRateLimit({
        scope: 'wholesale_invoice_email_addr',
        key: parsed.data.email.toLowerCase(),
        maxRequests: 3,
        windowMs: 60 * 60_000,
      }),
    ]);

    if (!ipRate.allowed || !emailRate.allowed) {
      res.status(429).json({
        error: 'Rate limit reached (max 3 emailed invoices per hour). Please download the PDF directly or try again later.',
      });
      return;
    }

    const env = getServerEnv();
    const quote = await computeServerWholesaleQuote(parsed.data.items);
    if (!quote.meetsMoq) {
      res.status(400).json({
        error: `Minimum wholesale order is ${loadWholesaleConfig().moq} units.`,
      });
      return;
    }

    const buyer = {
      name: parsed.data.name,
      company: parsed.data.company,
      email: parsed.data.email,
      notes: parsed.data.notes,
      copyToStore: Boolean(parsed.data.copyToStore),
    };

    await saveWholesaleInvoiceSnapshot({
      quote,
      buyer,
      status: 'EMAILED',
    });

    const pdfBytes = await generateProformaInvoicePdf({
      quote,
      buyer,
      appUrl: env.appUrl,
    });

    const resumeUrl = `${env.appUrl}/wholesale?invoice=${quote.resumeToken}`;
    const lineRowsHtml = quote.lines
      .map(
        (l) =>
          `<tr>
            <td style="padding:6px 8px;border-bottom:1px solid #eee;">${l.productName} (${l.variantTitle})</td>
            <td style="padding:6px 8px;border-bottom:1px solid #eee;">${l.quantity}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #eee;">${formatMinorGbpPlain(l.wholesaleUnitPriceMinorUnits)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #eee;">${formatMinorGbpPlain(l.lineTotalMinorUnits)}</td>
          </tr>`
      )
      .join('');

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#111;">
        <h2>Your Proforma Invoice ${quote.invoiceNumber} from Silly Farms UK</h2>
        <p>Thank you for building your wholesale order on <strong>${env.storeDomain}</strong>. Valid until <strong>${quote.validUntilIso.slice(0, 10)}</strong>.</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin:16px 0;">
          <thead>
            <tr style="background:#111;color:#fff;text-align:left;">
              <th style="padding:8px;">Product</th>
              <th style="padding:8px;">Qty</th>
              <th style="padding:8px;">Unit</th>
              <th style="padding:8px;">Total</th>
            </tr>
          </thead>
          <tbody>${lineRowsHtml}</tbody>
        </table>
        <p><strong>Tier Applied:</strong> ${quote.activeTierLabel} (${quote.activeDiscountPercent}% off) · <strong>Savings:</strong> ${formatMinorGbpPlain(quote.wholesaleSavingsMinorUnits)}</p>
        <p style="font-size:16px;"><strong>Grand Total (GBP): ${formatMinorGbpPlain(quote.grandTotalMinorUnits)}</strong></p>
        <p><a href="${resumeUrl}" style="display:inline-block;padding:10px 18px;background:#ffd875;color:#000;font-weight:bold;text-decoration:none;border-radius:999px;">Resume Order &amp; Checkout</a></p>
        <p style="font-size:12px;color:#666;">This is a proforma quote and not a tax receipt. Need help? Email ${env.businessEmail}.</p>
      </div>
    `;

    const delivery = await emailService.sendTransactionalEmail({
      to: parsed.data.email,
      templateName: 'wholesale_invoice',
      idempotencyKey: `ws-inv-${quote.invoiceNumber}-${crypto.randomBytes(4).toString('hex')}`,
      subject: `Your proforma invoice ${quote.invoiceNumber} from Silly Farms UK`,
      html,
      text: `Proforma Invoice ${quote.invoiceNumber} — Grand Total: ${formatMinorGbpPlain(
        quote.grandTotalMinorUnits
      )}. Resume your order: ${resumeUrl}`,
      attachments: [
        {
          filename: `Invoice-Silly-Farms-UK-${quote.invoiceNumber}.pdf`,
          content: Buffer.from(pdfBytes),
          contentType: 'application/pdf',
        },
      ],
    });

    if (buyer.copyToStore) {
      await emailService.sendTransactionalEmail({
        to: env.businessEmail,
        templateName: 'wholesale_lead',
        idempotencyKey: `ws-lead-${quote.invoiceNumber}-${crypto.randomBytes(4).toString('hex')}`,
        subject: `[Wholesale Lead] ${quote.invoiceNumber} — ${formatMinorGbpPlain(quote.grandTotalMinorUnits)}`,
        html: `<p>Wholesale buyer <strong>${buyer.email}</strong> requested a copy of Proforma Invoice <strong>${quote.invoiceNumber}</strong> (${quote.totalUnits} units, ${formatMinorGbpPlain(quote.grandTotalMinorUnits)}).</p>${html}`,
        text: `Wholesale lead ${quote.invoiceNumber} from ${buyer.email}: ${formatMinorGbpPlain(quote.grandTotalMinorUnits)}`,
      });
    }

    res.json({
      sent: true,
      invoiceNumber: quote.invoiceNumber,
      deliveryStatus: delivery.status,
      resumeUrl,
    });
  } catch (err) {
    next(err);
  }
});

wholesaleRouter.get('/invoices/resume/:token', async (req, res, next) => {
  try {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');

    const token = sanitizePlainText(req.params.token, 80);
    if (!token || token.length < 16) {
      res.status(400).json({ error: 'Invalid invoice resume token.' });
      return;
    }

    const resumed = await resumeWholesaleInvoiceByToken(token);
    if (!resumed) {
      res.status(404).json({ error: 'Wholesale invoice not found.' });
      return;
    }

    res.json(resumed);
  } catch (err) {
    next(err);
  }
});

wholesaleRouter.post('/inquiry', async (req, res, next) => {
  try {
    const parsed = inquirySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required inquiry fields.' });
      return;
    }

    if (parsed.data.website && parsed.data.website.trim().length > 0) {
      res.status(201).json({ accepted: true });
      return;
    }

    const ip = getClientIp(req);
    const rate = await consumeRequestRateLimit({
      scope: 'wholesale_inquiry',
      key: ip,
      maxRequests: 5,
      windowMs: 15 * 60_000,
    });

    if (!rate.allowed) {
      res.status(429).json({ error: 'Too many inquiries submitted. Please try again shortly.' });
      return;
    }

    const env = getServerEnv();
    const db = getDb();
    const fullMessage = `Product Interest: ${parsed.data.productInterest}\nEstimated Quantity: ${parsed.data.estimatedQuantity}\nPhone: ${parsed.data.phone || 'Not provided'}\n\n${parsed.data.message}`;

    if (db) {
      await db.insert(contactSubmissions).values({
        name: parsed.data.name,
        email: parsed.data.email.toLowerCase(),
        subject: `[WHOLESALE] ${parsed.data.productInterest} (${parsed.data.estimatedQuantity})`,
        message: fullMessage,
        idempotencyKey: `ws-${crypto.randomUUID()}`,
      });
    }

    await emailService.sendTransactionalEmail({
      to: env.businessEmail,
      templateName: 'wholesale_inquiry',
      idempotencyKey: `ws-inq-${crypto.randomUUID()}`,
      subject: `[Wholesale Inquiry] ${parsed.data.name} — ${parsed.data.estimatedQuantity}`,
      html: `<p><strong>Name:</strong> ${parsed.data.name}</p><p><strong>Email:</strong> ${parsed.data.email}</p><p><strong>Phone:</strong> ${parsed.data.phone || 'N/A'}</p><p><strong>Interest:</strong> ${parsed.data.productInterest}</p><p><strong>Est. Quantity:</strong> ${parsed.data.estimatedQuantity}</p><p>${parsed.data.message}</p>`,
      text: fullMessage,
    });

    res.status(201).json({ accepted: true });
  } catch (err) {
    next(err);
  }
});
