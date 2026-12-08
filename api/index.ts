import { createApiApp } from '../server/index.ts';

/**
 * Vercel Serverless Function entrypoint handling /api/*, /sitemap.xml, and /robots.txt.
 * Static SPA assets in dist/ are served directly by Vercel CDN via vercel.json.
 */
const app = createApiApp();

export default app;
