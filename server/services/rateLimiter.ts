import crypto from 'crypto';
import { getDbPool } from '../db/client.ts';

interface InMemoryBucket {
  attemptCount: number;
  windowStartedAt: number;
  lockedUntil: number | null;
  expiresAt: number;
}

const memoryBuckets = new Map<string, InMemoryBucket>();

export function hashRateLimitKey(scope: string, key: string): string {
  return crypto.createHash('sha256').update(`${scope}:${key}`).digest('hex');
}

export interface RateLimitCheckResult {
  readonly allowed: boolean;
  readonly retryAfterSeconds?: number;
  readonly storage: 'postgres' | 'memory';
}

export interface RateLimitConsumeResult {
  readonly allowed: boolean;
  readonly attemptCount: number;
  readonly retryAfterSeconds?: number;
  readonly storage: 'postgres' | 'memory';
}

export async function checkPersistentRateLimit(
  scope: string,
  key: string
): Promise<RateLimitCheckResult> {
  const bucketHash = hashRateLimitKey(scope, key);
  const now = new Date();
  const pool = getDbPool();

  if (!pool) {
    const bucket = memoryBuckets.get(bucketHash);
    if (!bucket) return { allowed: true, storage: 'memory' };
    if (bucket.lockedUntil && bucket.lockedUntil > now.getTime()) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((bucket.lockedUntil - now.getTime()) / 1000)
        ),
        storage: 'memory',
      };
    }
    if (bucket.expiresAt <= now.getTime()) {
      memoryBuckets.delete(bucketHash);
    }
    return { allowed: true, storage: 'memory' };
  }

  const result = await pool.query<{
    locked_until: Date | string | null;
    expires_at: Date | string;
  }>(
    `SELECT locked_until, expires_at
     FROM rate_limit_buckets
     WHERE bucket_key_hash = $1
     LIMIT 1`,
    [bucketHash]
  );

  const row = result.rows[0];
  if (!row) {
    return { allowed: true, storage: 'postgres' };
  }

  const lockedUntilMs = row.locked_until ? new Date(row.locked_until).getTime() : 0;
  if (lockedUntilMs > now.getTime()) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((lockedUntilMs - now.getTime()) / 1000)),
      storage: 'postgres',
    };
  }

  return { allowed: true, storage: 'postgres' };
}

/**
 * Records a failure/event into a persistent bucket and locks once threshold is reached.
 * For admin login failures: maxAttemptsBeforeLock = 5 locks on the 5th failure.
 */
export async function recordRateLimitFailure(input: {
  scope: string;
  key: string;
  maxAttemptsBeforeLock: number;
  windowMs: number;
  lockoutMs: number;
}): Promise<RateLimitConsumeResult> {
  const bucketHash = hashRateLimitKey(input.scope, input.key);
  const nowMs = Date.now();
  const now = new Date(nowMs);
  const windowExpiresAt = new Date(nowMs + input.windowMs);
  const lockedUntilCandidate = new Date(nowMs + input.lockoutMs);
  const pool = getDbPool();

  if (!pool) {
    const existing = memoryBuckets.get(bucketHash);
    if (!existing || existing.expiresAt <= nowMs) {
      const nextCount = 1;
      const lockedUntil =
        nextCount >= input.maxAttemptsBeforeLock ? lockedUntilCandidate.getTime() : null;
      memoryBuckets.set(bucketHash, {
        attemptCount: nextCount,
        windowStartedAt: nowMs,
        lockedUntil,
        expiresAt: Math.max(windowExpiresAt.getTime(), lockedUntil ?? 0),
      });
      return {
        allowed: lockedUntil === null,
        attemptCount: nextCount,
        ...(lockedUntil
          ? { retryAfterSeconds: Math.ceil((lockedUntil - nowMs) / 1000) }
          : {}),
        storage: 'memory',
      };
    }

    const nextCount = existing.attemptCount + 1;
    const lockedUntil =
      existing.lockedUntil && existing.lockedUntil > nowMs
        ? existing.lockedUntil
        : nextCount >= input.maxAttemptsBeforeLock
        ? lockedUntilCandidate.getTime()
        : null;

    memoryBuckets.set(bucketHash, {
      attemptCount: nextCount,
      windowStartedAt: existing.windowStartedAt,
      lockedUntil,
      expiresAt: Math.max(existing.expiresAt, lockedUntil ?? 0),
    });

    return {
      allowed: lockedUntil === null,
      attemptCount: nextCount,
      ...(lockedUntil
        ? { retryAfterSeconds: Math.ceil((lockedUntil - nowMs) / 1000) }
        : {}),
      storage: 'memory',
    };
  }

  const res = await pool.query<{
    attempt_count: number;
    locked_until: Date | string | null;
  }>(
    `INSERT INTO rate_limit_buckets (
       bucket_key_hash, scope, attempt_count, window_started_at, locked_until, expires_at, updated_at
     )
     VALUES (
       $1, $2, 1, $3,
       CASE WHEN 1 >= $5 THEN $6::timestamptz ELSE NULL END,
       GREATEST($4::timestamptz, $6::timestamptz),
       $3
     )
     ON CONFLICT (bucket_key_hash) DO UPDATE SET
       attempt_count = CASE
         WHEN rate_limit_buckets.expires_at <= $3 THEN 1
         ELSE rate_limit_buckets.attempt_count + 1
       END,
       window_started_at = CASE
         WHEN rate_limit_buckets.expires_at <= $3 THEN $3
         ELSE rate_limit_buckets.window_started_at
       END,
       locked_until = CASE
         WHEN rate_limit_buckets.expires_at <= $3 THEN
           CASE WHEN 1 >= $5 THEN $6::timestamptz ELSE NULL END
         WHEN rate_limit_buckets.locked_until IS NOT NULL AND rate_limit_buckets.locked_until > $3 THEN
           rate_limit_buckets.locked_until
         WHEN (rate_limit_buckets.attempt_count + 1) >= $5 THEN
           $6::timestamptz
         ELSE NULL
       END,
       expires_at = CASE
         WHEN rate_limit_buckets.expires_at <= $3 THEN $4::timestamptz
         WHEN (rate_limit_buckets.attempt_count + 1) >= $5 THEN GREATEST(rate_limit_buckets.expires_at, $6::timestamptz)
         ELSE rate_limit_buckets.expires_at
       END,
       updated_at = $3
     RETURNING attempt_count, locked_until`,
    [
      bucketHash,
      input.scope,
      now,
      windowExpiresAt,
      input.maxAttemptsBeforeLock,
      lockedUntilCandidate,
    ]
  );

  const row = res.rows[0];
  const lockedMs = row?.locked_until ? new Date(row.locked_until).getTime() : 0;
  const isLocked = lockedMs > nowMs;

  return {
    allowed: !isLocked,
    attemptCount: row?.attempt_count ?? 1,
    ...(isLocked
      ? { retryAfterSeconds: Math.max(1, Math.ceil((lockedMs - nowMs) / 1000)) }
      : {}),
    storage: 'postgres',
  };
}

/**
 * Atomic quota enforcement for endpoints like POST /api/contact.
 * Allows up to maxRequests inside windowMs; locks/rejects on maxRequests + 1.
 */
export async function consumeRequestRateLimit(input: {
  scope: string;
  key: string;
  maxRequests: number;
  windowMs: number;
}): Promise<RateLimitConsumeResult> {
  const bucketHash = hashRateLimitKey(input.scope, input.key);
  const nowMs = Date.now();
  const now = new Date(nowMs);
  const windowExpiresAt = new Date(nowMs + input.windowMs);
  const pool = getDbPool();

  if (!pool) {
    const existing = memoryBuckets.get(bucketHash);
    if (!existing || existing.expiresAt <= nowMs) {
      memoryBuckets.set(bucketHash, {
        attemptCount: 1,
        windowStartedAt: nowMs,
        lockedUntil: null,
        expiresAt: windowExpiresAt.getTime(),
      });
      return {
        allowed: true,
        attemptCount: 1,
        storage: 'memory',
      };
    }

    const nextCount = existing.attemptCount + 1;
    const allowed = nextCount <= input.maxRequests;
    const lockedUntil = allowed ? null : existing.expiresAt;
    memoryBuckets.set(bucketHash, {
      attemptCount: nextCount,
      windowStartedAt: existing.windowStartedAt,
      lockedUntil,
      expiresAt: existing.expiresAt,
    });

    return {
      allowed,
      attemptCount: nextCount,
      ...(!allowed
        ? {
            retryAfterSeconds: Math.max(
              1,
              Math.ceil((existing.expiresAt - nowMs) / 1000)
            ),
          }
        : {}),
      storage: 'memory',
    };
  }

  const res = await pool.query<{
    attempt_count: number;
    expires_at: Date | string;
  }>(
    `INSERT INTO rate_limit_buckets (
       bucket_key_hash, scope, attempt_count, window_started_at, locked_until, expires_at, updated_at
     )
     VALUES ($1, $2, 1, $3, NULL, $4, $3)
     ON CONFLICT (bucket_key_hash) DO UPDATE SET
       attempt_count = CASE
         WHEN rate_limit_buckets.expires_at <= $3 THEN 1
         ELSE rate_limit_buckets.attempt_count + 1
       END,
       window_started_at = CASE
         WHEN rate_limit_buckets.expires_at <= $3 THEN $3
         ELSE rate_limit_buckets.window_started_at
       END,
       locked_until = CASE
         WHEN rate_limit_buckets.expires_at <= $3 THEN NULL
         WHEN (rate_limit_buckets.attempt_count + 1) > $5 THEN rate_limit_buckets.expires_at
         ELSE NULL
       END,
       expires_at = CASE
         WHEN rate_limit_buckets.expires_at <= $3 THEN $4
         ELSE rate_limit_buckets.expires_at
       END,
       updated_at = $3
     RETURNING attempt_count, expires_at`,
    [bucketHash, input.scope, now, windowExpiresAt, input.maxRequests]
  );

  const row = res.rows[0];
  const attemptCount = row?.attempt_count ?? 1;
  const expiresMs = row?.expires_at ? new Date(row.expires_at).getTime() : nowMs + input.windowMs;
  const allowed = attemptCount <= input.maxRequests;

  return {
    allowed,
    attemptCount,
    ...(!allowed
      ? { retryAfterSeconds: Math.max(1, Math.ceil((expiresMs - nowMs) / 1000)) }
      : {}),
    storage: 'postgres',
  };
}

export async function resetPersistentRateLimit(
  scope: string,
  key: string
): Promise<void> {
  const bucketHash = hashRateLimitKey(scope, key);
  memoryBuckets.delete(bucketHash);
  const pool = getDbPool();
  if (pool) {
    await pool.query('DELETE FROM rate_limit_buckets WHERE bucket_key_hash = $1', [
      bucketHash,
    ]);
  }
}

export function clearMemoryRateLimitsForTests(): void {
  memoryBuckets.clear();
}
