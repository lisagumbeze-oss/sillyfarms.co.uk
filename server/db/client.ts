import { attachDatabasePool } from '@vercel/functions';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { getServerEnv } from '../config/env.ts';
import * as schema from './schema/index.ts';

const { Pool } = pg;

export type AppDatabase = NodePgDatabase<typeof schema>;

let cachedPool: pg.Pool | null = null;
let cachedDb: AppDatabase | null = null;

export function isDatabaseConfigured(): boolean {
  return getServerEnv().databaseUrl !== null;
}

export function buildPgSslOption(
  sslMode: 'disable' | 'prefer' | 'require'
): false | { rejectUnauthorized: boolean } {
  if (sslMode === 'disable') return false;
  return {
    rejectUnauthorized: sslMode === 'require',
  };
}

export function getDbPool(): pg.Pool | null {
  const env = getServerEnv();
  if (!env.databaseUrl) {
    return null;
  }

  if (cachedPool) {
    return cachedPool;
  }

  cachedPool = new Pool({
    connectionString: env.databaseUrl,
    max: env.databasePoolSize,
    ssl: buildPgSslOption(env.databaseSsl),
    idleTimeoutMillis: env.isVercel ? 10_000 : 30_000,
    connectionTimeoutMillis: 10_000,
  });

  cachedPool.on('error', (err) => {
    console.error('[Silly Farms UK] Unexpected PostgreSQL pool error:', err.message);
  });

  // Ensure Vercel serverless functions release idle Neon connections cleanly
  attachDatabasePool(cachedPool);

  return cachedPool;
}

export function getDb(): AppDatabase | null {
  if (cachedDb) {
    return cachedDb;
  }
  const pool = getDbPool();
  if (!pool) {
    return null;
  }
  cachedDb = drizzle(pool, { schema });
  return cachedDb;
}

export function requireDb(): AppDatabase {
  const db = getDb();
  if (!db) {
    const error = new Error(
      'Persistent PostgreSQL database is not configured (DATABASE_URL is unset).'
    ) as Error & { status?: number; code?: string };
    error.status = 503;
    error.code = 'DATABASE_NOT_CONFIGURED';
    throw error;
  }
  return db;
}

export async function verifyDatabaseConnectivity(): Promise<{
  configured: boolean;
  connected: boolean;
  error?: string;
}> {
  const pool = getDbPool();
  if (!pool) {
    return { configured: false, connected: false };
  }

  try {
    await pool.query('SELECT 1');
    return { configured: true, connected: true };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      error: err instanceof Error ? err.message : 'Database connection check failed',
    };
  }
}

export async function getMigrationStatus(): Promise<{
  appliedCount: number;
  latestMigrationMillis: number | null;
}> {
  const pool = getDbPool();
  if (!pool) {
    return { appliedCount: 0, latestMigrationMillis: null };
  }

  try {
    const result = await pool.query<{ count: string; latest: string | null }>(
      'SELECT COUNT(*)::text AS count, MAX(created_at)::text AS latest FROM drizzle.__drizzle_migrations'
    );
    const row = result.rows[0];
    return {
      appliedCount: Number.parseInt(row?.count ?? '0', 10) || 0,
      latestMigrationMillis: row?.latest ? Number.parseInt(row.latest, 10) : null,
    };
  } catch {
    return { appliedCount: 0, latestMigrationMillis: null };
  }
}

export async function closeDbPool(): Promise<void> {
  if (cachedPool) {
    await cachedPool.end();
    cachedPool = null;
    cachedDb = null;
  }
}
