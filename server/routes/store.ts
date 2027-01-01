import { Router } from 'express';
import {
  DEFAULT_SEASONAL_PROMO,
  isSeasonalPromoActive,
} from '../../src/config/seasonalPromo.ts';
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
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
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

storeRouter.get('/promos/active', (_req, res) => {
  const killSwitch = process.env.SEASONAL_PROMO_ENABLED?.trim().toLowerCase();
  const config =
    killSwitch === 'false' || killSwitch === '0'
      ? { ...DEFAULT_SEASONAL_PROMO, enabled: false }
      : DEFAULT_SEASONAL_PROMO;
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.json({
    active: isSeasonalPromoActive(config),
    promo: config,
  });
});
