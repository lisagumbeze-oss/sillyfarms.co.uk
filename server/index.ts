import express from 'express';
import { noStoreCacheMiddleware } from './middleware/adminAuth.ts';
import { apiErrorHandler, securityHeadersMiddleware } from './middleware/security.ts';
import { adminRouter } from './routes/admin.ts';
import { catalogueRouter } from './routes/catalogue.ts';
import { catalogueImportRouter } from './routes/catalogueImport.ts';
import { checkoutRouter } from './routes/checkout.ts';
import { contactRouter } from './routes/contact.ts';
import { contactChannelsRouter } from './routes/contactChannels.ts';
import { mediaRouter } from './routes/media.ts';
import { seoRouter } from './routes/seo.ts';
import { socialProofRouter } from './routes/socialProof.ts';
import { storeRouter } from './routes/store.ts';
import { webhooksRouter } from './routes/webhooks.ts';
import { wholesaleRouter } from './routes/wholesale.ts';

export function createApiApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);

  // Mount Resend webhooks BEFORE global express.json() so exact raw UTF-8 body is preserved for HMAC signature verification
  app.use(
    '/api/webhooks',
    noStoreCacheMiddleware,
    express.raw({ type: 'application/json', limit: '256kb' }),
    webhooksRouter
  );

  // Admin endpoints must never be cached by browser, CDN, or Vercel edge
  app.use('/api/admin', noStoreCacheMiddleware);

  // Allow bounded larger uploads only on private document uploads, public image uploads, and CSV/JSON import routes
  app.use('/api/admin/documents', express.json({ limit: '15mb' }));
  app.use('/api/admin/media', express.json({ limit: '8mb' }));
  app.use('/api/admin/catalogue-import/upload', express.json({ limit: '3mb' }));
  app.use(express.json({ limit: '256kb' }));

  app.use('/api/admin/catalogue-import', catalogueImportRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/checkout', checkoutRouter);
  app.use('/api/wholesale', wholesaleRouter);
  app.use('/api', socialProofRouter);
  app.use('/api', storeRouter);
  app.use('/api', catalogueRouter);
  app.use('/api', contactRouter);
  app.use('/', contactChannelsRouter);
  app.use('/', seoRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use(apiErrorHandler);

  return app;
}
