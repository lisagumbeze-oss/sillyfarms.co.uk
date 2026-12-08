import path from 'path';
import { fileURLToPath } from 'url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { getServerEnv } from '../config/env.ts';
import { buildPgSslOption } from './client.ts';
import * as schema from './schema/index.ts';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations(): Promise<void> {
  const env = getServerEnv();
  const migrationUrl = env.databaseMigrationUrl ?? env.databaseUrl;

  if (!migrationUrl) {
    const error = new Error(
      'Cannot run migrations: DATABASE_MIGRATION_URL or DATABASE_URL must be configured.'
    ) as Error & { status?: number; code?: string };
    error.status = 503;
    error.code = 'DATABASE_NOT_CONFIGURED';
    throw error;
  }

  const migrationPool = new Pool({
    connectionString: migrationUrl,
    max: 1,
    ssl: buildPgSslOption(env.databaseSsl),
    connectionTimeoutMillis: 15_000,
  });

  try {
    const db = drizzle(migrationPool, { schema });
    const migrationsFolder = path.resolve(__dirname, 'migrations');
    await migrate(db, { migrationsFolder });
  } finally {
    await migrationPool.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runMigrations()
    .then(() => {
      console.log('[Silly Farms UK] PostgreSQL migrations applied successfully.');
      process.exit(0);
    })
    .catch((err: unknown) => {
      console.error(
        '[Silly Farms UK] Migration failed:',
        err instanceof Error ? err.message : err
      );
      process.exit(1);
    });
}
