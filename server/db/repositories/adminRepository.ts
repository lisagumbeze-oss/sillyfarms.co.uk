import { count, desc, eq } from 'drizzle-orm';
import { hashPassword, validatePasswordStrength } from '../../auth/password.ts';
import type { AdminRole } from '../../auth/rbac.ts';
import { generateSessionTokens, hashToken } from '../../auth/session.ts';
import { requireDb } from '../client.ts';
import type { AppDatabase } from '../client.ts';
import { auditLogs } from '../schema/audit.ts';
import { adminSessions } from '../schema/sessions.ts';
import { adminUsers } from '../schema/users.ts';

export interface SafeAdminUser {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly role: AdminRole;
  readonly accountStatus: 'ACTIVE' | 'SUSPENDED' | 'INVITED';
  readonly emailVerifiedAt: Date | null;
  readonly lastLoginAt: Date | null;
  readonly createdAt: Date;
}

function toSafeAdminUser(row: typeof adminUsers.$inferSelect): SafeAdminUser {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    role: row.role,
    accountStatus: row.accountStatus,
    emailVerifiedAt: row.emailVerifiedAt,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
  };
}

export async function appendAuditLog(
  txOrDb: AppDatabase | Parameters<Parameters<AppDatabase['transaction']>[0]>[0],
  entry: {
    actorUserId?: string | null;
    actorEmail?: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    details?: Record<string, unknown>;
    ipAddress?: string | null;
  }
): Promise<void> {
  await txOrDb.insert(auditLogs).values({
    actorUserId: entry.actorUserId ?? null,
    actorEmail: entry.actorEmail ?? null,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId ?? null,
    detailsJson: entry.details ?? {},
    ipAddress: entry.ipAddress ?? null,
  });
}

export async function requireDbSafeAudit(entry: {
  actorUserId?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    const db = requireDb();
    await appendAuditLog(db, entry);
  } catch {
    // Do not mask authentication errors if audit insert cannot reach DB
  }
}

export async function rotateSessionCsrfToken(sessionId: string): Promise<string> {
  const db = requireDb();
  const tokens = generateSessionTokens();
  await db
    .update(adminSessions)
    .set({ csrfTokenHash: tokens.csrfTokenHash, lastActivityAt: new Date() })
    .where(eq(adminSessions.id, sessionId));
  return tokens.rawCsrfToken;
}

export async function countAdminUsers(): Promise<number> {
  const db = requireDb();
  const [row] = await db.select({ value: count() }).from(adminUsers);
  return Number(row?.value ?? 0);
}

export async function findAdminUserByEmail(email: string) {
  const db = requireDb();
  const normalized = email.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.email, normalized))
    .limit(1);
  return user ?? null;
}

export async function bootstrapFirstSuperAdmin(input: {
  fullName: string;
  email: string;
  password: string;
  ipAddress?: string | null;
}): Promise<SafeAdminUser> {
  const db = requireDb();
  const strength = validatePasswordStrength(input.password);
  if (!strength.valid) {
    const err = new Error(strength.reason ?? 'Weak password.') as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const passwordHash = hashPassword(input.password);

  return db.transaction(async (tx) => {
    const [existingCount] = await tx.select({ value: count() }).from(adminUsers);
    if (Number(existingCount?.value ?? 0) > 0) {
      const err = new Error(
        'Admin bootstrap is locked because an administrator account already exists.'
      ) as Error & { status?: number };
      err.status = 409;
      throw err;
    }

    const [created] = await tx
      .insert(adminUsers)
      .values({
        fullName: input.fullName.trim(),
        email: normalizedEmail,
        passwordHash,
        role: 'SUPER_ADMIN',
        accountStatus: 'ACTIVE',
        emailVerifiedAt: new Date(),
      })
      .returning();

    await appendAuditLog(tx, {
      actorUserId: created.id,
      actorEmail: created.email,
      action: 'SUPER_ADMIN_BOOTSTRAPPED',
      targetType: 'admin_user',
      targetId: created.id,
      details: { role: created.role },
      ipAddress: input.ipAddress ?? null,
    });

    return toSafeAdminUser(created);
  });
}

export async function createAdminSession(input: {
  adminUserId: string;
  email: string;
  ipAddress?: string | null;
}): Promise<{ rawSessionToken: string; rawCsrfToken: string; expiresAt: Date }> {
  const db = requireDb();
  const tokens = generateSessionTokens();

  await db.transaction(async (tx) => {
    await tx.insert(adminSessions).values({
      adminUserId: input.adminUserId,
      sessionTokenHash: tokens.sessionTokenHash,
      csrfTokenHash: tokens.csrfTokenHash,
      expiresAt: tokens.expiresAt,
    });

    await tx
      .update(adminUsers)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(adminUsers.id, input.adminUserId));

    await appendAuditLog(tx, {
      actorUserId: input.adminUserId,
      actorEmail: input.email,
      action: 'ADMIN_LOGIN',
      targetType: 'admin_session',
      targetId: input.adminUserId,
      details: { expiresAt: tokens.expiresAt.toISOString() },
      ipAddress: input.ipAddress ?? null,
    });
  });

  return {
    rawSessionToken: tokens.rawSessionToken,
    rawCsrfToken: tokens.rawCsrfToken,
    expiresAt: tokens.expiresAt,
  };
}

export async function findActiveSession(rawSessionToken: string): Promise<{
  session: typeof adminSessions.$inferSelect;
  user: SafeAdminUser;
} | null> {
  const db = requireDb();
  const tokenHash = hashToken(rawSessionToken);

  const [session] = await db
    .select()
    .from(adminSessions)
    .where(eq(adminSessions.sessionTokenHash, tokenHash))
    .limit(1);

  if (!session) {
    return null;
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    await db.delete(adminSessions).where(eq(adminSessions.id, session.id));
    return null;
  }

  const [userRow] = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.id, session.adminUserId))
    .limit(1);

  if (!userRow || userRow.accountStatus !== 'ACTIVE') {
    return null;
  }

  await db
    .update(adminSessions)
    .set({ lastActivityAt: new Date() })
    .where(eq(adminSessions.id, session.id));

  return {
    session,
    user: toSafeAdminUser(userRow),
  };
}

export async function invalidateSession(input: {
  sessionId: string;
  adminUserId: string;
  email: string;
  ipAddress?: string | null;
}): Promise<void> {
  const db = requireDb();
  await db.transaction(async (tx) => {
    await tx.delete(adminSessions).where(eq(adminSessions.id, input.sessionId));
    await appendAuditLog(tx, {
      actorUserId: input.adminUserId,
      actorEmail: input.email,
      action: 'ADMIN_LOGOUT',
      targetType: 'admin_session',
      targetId: input.sessionId,
      ipAddress: input.ipAddress ?? null,
    });
  });
}

export async function listAdminUsers(): Promise<readonly SafeAdminUser[]> {
  const db = requireDb();
  const rows = await db
    .select()
    .from(adminUsers)
    .orderBy(desc(adminUsers.createdAt));
  return rows.map(toSafeAdminUser);
}

export async function createAdminUserAccount(input: {
  fullName: string;
  email: string;
  password: string;
  role: AdminRole;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}): Promise<SafeAdminUser> {
  const db = requireDb();
  const strength = validatePasswordStrength(input.password);
  if (!strength.valid) {
    const err = new Error(strength.reason ?? 'Weak password.') as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const passwordHash = hashPassword(input.password);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: adminUsers.id })
      .from(adminUsers)
      .where(eq(adminUsers.email, normalizedEmail))
      .limit(1);

    if (existing) {
      const err = new Error('An administrator with that email already exists.') as Error & {
        status?: number;
      };
      err.status = 409;
      throw err;
    }

    const [created] = await tx
      .insert(adminUsers)
      .values({
        fullName: input.fullName.trim(),
        email: normalizedEmail,
        passwordHash,
        role: input.role,
        accountStatus: 'ACTIVE',
      })
      .returning();

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'ADMIN_USER_CREATED',
      targetType: 'admin_user',
      targetId: created.id,
      details: { targetEmail: created.email, role: created.role },
      ipAddress: input.ipAddress ?? null,
    });

    return toSafeAdminUser(created);
  });
}

export async function updateAdminUserRole(input: {
  targetUserId: string;
  newRole: AdminRole;
  accountStatus?: 'ACTIVE' | 'SUSPENDED';
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}): Promise<SafeAdminUser> {
  const db = requireDb();

  return db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.id, input.targetUserId))
      .limit(1);

    if (!target) {
      const err = new Error('Administrator account not found.') as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    const [updated] = await tx
      .update(adminUsers)
      .set({
        role: input.newRole,
        accountStatus: input.accountStatus ?? target.accountStatus,
        updatedAt: new Date(),
      })
      .where(eq(adminUsers.id, input.targetUserId))
      .returning();

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'ADMIN_ROLE_CHANGED',
      targetType: 'admin_user',
      targetId: updated.id,
      details: {
        previousRole: target.role,
        newRole: updated.role,
        accountStatus: updated.accountStatus,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return toSafeAdminUser(updated);
  });
}

export async function listAuditLogs(options: {
  page?: number;
  pageSize?: number;
  action?: string;
}) {
  const db = requireDb();
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const whereClause = options.action
    ? eq(auditLogs.action, options.action)
    : undefined;

  const [totalRow] = await db
    .select({ value: count() })
    .from(auditLogs)
    .where(whereClause);

  const items = await db
    .select()
    .from(auditLogs)
    .where(whereClause)
    .orderBy(desc(auditLogs.createdAt))
    .limit(pageSize)
    .offset(offset);

  return {
    items,
    totalCount: Number(totalRow?.value ?? 0),
    page,
    pageSize,
  };
}
