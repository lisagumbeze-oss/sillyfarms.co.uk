import { Router } from 'express';
import { getServerEnv } from '../config/env.ts';

import { getMigrationStatus, verifyDatabaseConnectivity } from '../db/client.ts';

export const storeRouter = Router();

storeRouter.get('/health', async (_req, res) => {
  const env = getServerEnv();
  const [dbStatus, migrationStatus] = await Promise.all([
    verifyDatabaseConnectivity(),
    getMigrationStatus(),
  ]);
  res.json({
    status: 'ok',
    service: env.storeName,
    previewMode: env.previewMode,
    databaseConfigured: dbStatus.configured,
    databaseConnected: dbStatus.connected,
    migrationsApplied: migrationStatus.appliedCount,
    catalogueProvider: env.catalogueProvider,
    vercelRuntime: env.isVercel,
  });
});

storeRouter.get('/store/config', (_req, res) => {
  const env = getServerEnv();
  res.json({
    storeName: env.storeName,
    domain: env.storeDomain,
    previewMode: env.previewMode,
    liveCheckoutEnabled: env.liveCheckoutEnabled,
    currency: 'GBP',
    locale: 'en-GB',
    catalogueProvider: env.catalogueProvider,
  });
});
