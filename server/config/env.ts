import dotenv from 'dotenv';

dotenv.config({ quiet: true });

export interface ServerEnvironmentConfig {
  readonly nodeEnv: string;
  readonly isProduction: boolean;
  readonly isVercel: boolean;
  readonly vercelEnv: string | null;
  readonly port: number;
  readonly appUrl: string;
  readonly previewMode: boolean;
  readonly liveCheckoutEnabled: boolean;
  readonly storeName: string;
  readonly storeDomain: string;
  readonly businessEmail: string;
  readonly databaseUrl: string | null;
  readonly databaseMigrationUrl: string | null;
  readonly databasePoolSize: number;
  readonly databaseSsl: 'disable' | 'prefer' | 'require';
  readonly adminBootstrapSecret: string | null;
  readonly resendApiKey: string | null;
  readonly resendWebhookSecret: string | null;
  readonly emailFrom: string;
  readonly emailReplyTo: string;
  readonly adminOrderEmails: readonly string[];
  readonly emailTestRecipient: string | null;
  readonly newOrderAdminTrigger: 'created' | 'paid';
  readonly emailNotificationsEnabled: boolean;
  readonly blobReadWriteToken: string | null;
  readonly catalogueProvider: 'postgres' | 'mock';
  readonly whatsappNumber: string | null;
  readonly telegramUsername: string | null;
  readonly contactTokenSecret: string;
}

function parsePort(rawPort: string | undefined): number {
  const parsed = Number.parseInt(rawPort ?? '3000', 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 65535) {
    return 3000;
  }
  return parsed;
}

function parsePoolSize(rawSize: string | undefined, defaultMax: number): number {
  const parsed = Number.parseInt(rawSize ?? String(defaultMax), 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 50) {
    return defaultMax;
  }
  return parsed;
}

function parseSslMode(
  rawSsl: string | undefined,
  fallback: 'disable' | 'prefer' | 'require'
): 'disable' | 'prefer' | 'require' {
  if (!rawSsl) return fallback;
  const normalized = rawSsl.trim().toLowerCase();
  if (normalized === 'disable' || normalized === 'false') return 'disable';
  if (normalized === 'require' || normalized === 'true') return 'require';
  if (normalized === 'prefer') return 'prefer';
  return fallback;
}

function normaliseAppUrl(rawUrl: string | undefined): string {
  const fallback = 'https://sillyfarms.co.uk';
  if (!rawUrl) return fallback;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    return parsed.origin;
  } catch {
    return fallback;
  }
}

function resolveCatalogueProvider(options: {
  rawProvider: string | undefined;
  isProduction: boolean;
  isVercel: boolean;
  vercelEnv: string | null;
}): 'postgres' | 'mock' {
  const requested = options.rawProvider?.trim().toLowerCase();
  // Preview and Production deployments strictly enforce PostgreSQL; mock opt-in is restricted to local dev/tests.
  const isHostedDeployment =
    options.isProduction ||
    options.isVercel ||
    options.vercelEnv === 'preview' ||
    options.vercelEnv === 'production';

  if (isHostedDeployment) {
    return 'postgres';
  }

  if (requested === 'mock') {
    return 'mock';
  }

  return 'postgres';
}

function normalizeWhatsAppNumber(raw: string | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[\s\-()+]/g, '').trim();
  if (!/^[1-9]\d{7,14}$/.test(digits)) {
    return null;
  }
  return digits;
}

function normalizeTelegramUsername(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/t\.me\//i, '')
    .replace(/^t\.me\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
    ?.trim();
  if (!cleaned || !/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function getServerEnv(): ServerEnvironmentConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const isVercel = process.env.VERCEL === '1';
  const vercelEnv = process.env.VERCEL_ENV?.trim() || null;
  const isProduction = nodeEnv === 'production' || vercelEnv === 'production';

  const previewMode = process.env.PREVIEW_MODE === 'true';

  const rawDbUrl =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim();
  const rawMigrationUrl =
    process.env.DATABASE_MIGRATION_URL?.trim() ||
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim();
  const rawBootstrapSecret = process.env.ADMIN_BOOTSTRAP_SECRET?.trim();
  const rawResendKey = process.env.RESEND_API_KEY?.trim();
  const rawResendWebhookSecret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  const rawBlobToken = process.env.BLOB_READ_WRITE_TOKEN?.trim();

  const defaultPoolSize = isVercel ? 3 : 10;
  const defaultSsl = isVercel || isProduction ? 'require' : 'prefer';

  return {
    nodeEnv,
    isProduction,
    isVercel,
    vercelEnv,
    port: parsePort(process.env.PORT),
    appUrl: normaliseAppUrl(process.env.APP_URL),
    previewMode,
    liveCheckoutEnabled: !previewMode,
    storeName: 'Silly Farms UK',
    storeDomain: 'sillyfarms.co.uk',
    businessEmail: 'info@sillyfarms.co.uk',
    databaseUrl: rawDbUrl && rawDbUrl.length > 0 ? rawDbUrl : null,
    databaseMigrationUrl:
      rawMigrationUrl && rawMigrationUrl.length > 0 ? rawMigrationUrl : null,
    databasePoolSize: parsePoolSize(process.env.DATABASE_POOL_SIZE, defaultPoolSize),
    databaseSsl: parseSslMode(process.env.DATABASE_SSL, defaultSsl),
    adminBootstrapSecret:
      rawBootstrapSecret && rawBootstrapSecret.length >= 12 ? rawBootstrapSecret : null,
    resendApiKey: rawResendKey && rawResendKey.length > 0 ? rawResendKey : null,
    resendWebhookSecret:
      rawResendWebhookSecret && rawResendWebhookSecret.length > 0
        ? rawResendWebhookSecret
        : null,
    emailFrom:
      process.env.EMAIL_FROM?.trim() || 'Silly Farms UK <info@sillyfarms.co.uk>',
    emailReplyTo: process.env.EMAIL_REPLY_TO?.trim() || 'info@sillyfarms.co.uk',
    adminOrderEmails: (process.env.ADMIN_ORDER_EMAILS?.trim() || 'info@sillyfarms.co.uk')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    emailTestRecipient: process.env.EMAIL_TEST_RECIPIENT?.trim().toLowerCase() || null,
    newOrderAdminTrigger:
      process.env.NEW_ORDER_ADMIN_TRIGGER?.trim().toLowerCase() === 'paid'
        ? 'paid'
        : 'created',
    emailNotificationsEnabled: process.env.EMAIL_NOTIFICATIONS_ENABLED === 'true',
    blobReadWriteToken:
      rawBlobToken && rawBlobToken.length > 0 ? rawBlobToken : null,
    catalogueProvider: resolveCatalogueProvider({
      rawProvider: process.env.CATALOGUE_PROVIDER,
      isProduction,
      isVercel,
      vercelEnv,
    }),
    whatsappNumber: normalizeWhatsAppNumber(process.env.WHATSAPP_NUMBER),
    telegramUsername: normalizeTelegramUsername(process.env.TELEGRAM_USERNAME),
    contactTokenSecret:
      process.env.CONTACT_TOKEN_SECRET?.trim() ||
      rawBootstrapSecret ||
      'sf-uk-contact-order-token-dev-secret',
  };
}
