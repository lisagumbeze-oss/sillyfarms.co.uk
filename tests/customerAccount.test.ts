import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { inArray, sql } from 'drizzle-orm';
import {
  closeDbPool,
  isDatabaseConfigured,
  requireDb,
  verifyDatabaseConnectivity,
} from '../server/db/client.ts';
import { runMigrations } from '../server/db/migrate.ts';
import {
  bootstrapFirstSuperAdmin,
  countAdminUsers,
  createAdminUserAccount,
} from '../server/db/repositories/adminRepository.ts';
import { auditLogs } from '../server/db/schema/audit.ts';
import { adminUsers } from '../server/db/schema/users.ts';
import { createApiApp } from '../server/index.ts';
import { FOOTER_LINK_GROUPS, PRIMARY_NAV_LINKS } from '../src/config/navigation.ts';

test('Navigation and storefront source files exclude customer account routes and UI', async () => {
  const allNavLinks = [
    ...PRIMARY_NAV_LINKS,
    ...FOOTER_LINK_GROUPS.flatMap((group) => group.links),
  ];
  assert.equal(
    allNavLinks.some((item) => item.to.startsWith('/account')),
    false,
    'Customer account links must not appear in header or footer navigation'
  );

  const headerSource = await fs.readFile(
    path.resolve(process.cwd(), 'src/components/layout/Header.tsx'),
    'utf8'
  );
  assert.equal(headerSource.includes('/account'), false);
  assert.equal(headerSource.includes('CustomerAuth'), false);

  const mobileNavSource = await fs.readFile(
    path.resolve(process.cwd(), 'src/components/layout/MobileNavigation.tsx'),
    'utf8'
  );
  assert.equal(mobileNavSource.includes('/account'), false);
  assert.equal(mobileNavSource.includes('CustomerAuth'), false);

  const routerSource = await fs.readFile(
    path.resolve(process.cwd(), 'src/app/router.tsx'),
    'utf8'
  );
  assert.equal(routerSource.includes('AccountDashboardPage'), false);
  assert.equal(routerSource.includes('AccountLoginPage'), false);
  assert.equal(routerSource.includes('AccountRegisterPage'), false);
  assert.equal(
    routerSource.includes('<Route path="/account" element={<Navigate to="/" replace />} />'),
    true
  );
});

const dbConfigured = isDatabaseConfigured();

test(
  'Prompt 11 Guest-Only Storefront Cleanup: account APIs removed, customer tables dropped, guest browsing active, checkout disabled, and admin auth isolated and intact',
  { skip: !dbConfigured ? 'DATABASE_URL is not configured in this environment.' : false },
  async () => {
    const conn = await verifyDatabaseConnectivity();
    assert.equal(conn.connected, true);
    await runMigrations();

    const db = requireDb();
    const prevCatalogueProvider = process.env.CATALOGUE_PROVIDER;
    process.env.CATALOGUE_PROVIDER = 'postgres';

    const app = createApiApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    const createdAdminIds: string[] = [];
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    try {
      // 1. Removed customer account API routes all return 404
      const removedEndpoints: Array<{ method: string; path: string }> = [
        { method: 'GET', path: '/api/account/status' },
        { method: 'GET', path: '/api/account/session' },
        { method: 'POST', path: '/api/account/register' },
        { method: 'POST', path: '/api/account/login' },
        { method: 'POST', path: '/api/account/verify-email' },
        { method: 'GET', path: '/api/account/me' },
        { method: 'POST', path: '/api/account/logout' },
        { method: 'POST', path: '/api/account/verification/resend' },
        { method: 'PATCH', path: '/api/account/profile' },
        { method: 'GET', path: '/api/account/addresses' },
      ];

      for (const endpoint of removedEndpoints) {
        const res = await fetch(`${baseUrl}${endpoint.path}`, {
          method: endpoint.method,
          headers: { 'Content-Type': 'application/json' },
          body:
            endpoint.method === 'GET'
              ? undefined
              : JSON.stringify({ email: 'guest@example.co.uk' }),
        });
        assert.equal(
          res.status,
          404,
          `Expected ${endpoint.method} ${endpoint.path} to return 404 after removal`
        );
      }

      // 2. Customer tables & enum types have been removed cleanly from PostgreSQL
      const tableCheck = await db.execute(sql`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN (
            'customer_users',
            'customer_sessions',
            'customer_email_verifications',
            'customer_addresses'
          )
      `);
      assert.equal(
        tableCheck.rows.length,
        0,
        'Customer database tables must be dropped by migration 0006'
      );

      // 3. Guest storefront browsing works without any customer authentication
      const storeConfigRes = await fetch(`${baseUrl}/api/store/config`);
      assert.equal(storeConfigRes.status, 200);
      const storeConfigJson = (await storeConfigRes.json()) as {
        previewMode: boolean;
        liveCheckoutEnabled: boolean;
      };
      assert.equal(storeConfigJson.previewMode, true);
      assert.equal(storeConfigJson.liveCheckoutEnabled, false);

      const guestProductsRes = await fetch(`${baseUrl}/api/catalogue/products`);
      assert.equal(guestProductsRes.status, 200);
      const guestCollectionsRes = await fetch(`${baseUrl}/api/catalogue/collections`);
      assert.equal(guestCollectionsRes.status, 200);
      const guestSearchRes = await fetch(`${baseUrl}/api/catalogue/search?q=Shirt`);
      assert.equal(guestSearchRes.status, 200);

      // Checkout stays strictly blocked in Preview Mode
      const checkoutRes = await fetch(`${baseUrl}/api/catalogue/checkout-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [] }),
      });
      assert.equal(checkoutRes.status, 403);

      // 4. Administrator authentication remains intact and ignores non-admin cookies
      const forgedCustomerCookieRes = await fetch(`${baseUrl}/api/admin/products`, {
        headers: { Cookie: 'sf_customer_session=forged-legacy-token' },
      });
      assert.equal(forgedCustomerCookieRes.status, 401);

      const existingAdmins = await countAdminUsers();
      const adminEmail = `p11.admin.${suffix}@sillyfarms.co.uk`;
      const adminPassword = 'Prompt11Admin!2026Strong';

      if (existingAdmins === 0) {
        const created = await bootstrapFirstSuperAdmin({
          fullName: 'Prompt11 Super Admin',
          email: adminEmail,
          password: adminPassword,
        });
        createdAdminIds.push(created.id);
      } else {
        const [actor] = await db.select().from(adminUsers).limit(1);
        const created = await createAdminUserAccount({
          fullName: 'Prompt11 Test Admin',
          email: adminEmail,
          password: adminPassword,
          role: 'SUPER_ADMIN',
          actorUserId: actor.id,
          actorEmail: 'test-runner',
        });
        createdAdminIds.push(created.id);
      }

      const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      assert.equal(loginRes.status, 200);
      const adminCookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0];
      assert.ok(adminCookie.startsWith('sf_admin_session='));

      const adminProductsRes = await fetch(
        `${baseUrl}/api/admin/products?page=1&pageSize=50`,
        { headers: { Cookie: adminCookie } }
      );
      assert.equal(adminProductsRes.status, 200);
      const adminProductsJson = (await adminProductsRes.json()) as {
        totalCount: number;
        items: Array<{ variantCount: number; category: string }>;
      };
      assert.equal(adminProductsJson.totalCount, 28);
      assert.equal(
        adminProductsJson.items.reduce((sum, item) => sum + item.variantCount, 0),
        37
      );
      assert.equal(
        adminProductsJson.items.filter((item) => item.category === 'Clothing').length,
        3
      );
    } finally {
      if (prevCatalogueProvider === undefined) delete process.env.CATALOGUE_PROVIDER;
      else process.env.CATALOGUE_PROVIDER = prevCatalogueProvider;

      try {
        const cleanupDb = requireDb();
        if (createdAdminIds.length > 0) {
          await cleanupDb
            .delete(auditLogs)
            .where(inArray(auditLogs.actorUserId, createdAdminIds));
          await cleanupDb
            .delete(adminUsers)
            .where(inArray(adminUsers.id, createdAdminIds));
        }
      } catch (cleanupErr) {
        console.warn('Prompt 11 guest-only cleanup warning:', cleanupErr);
      }

      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      await closeDbPool();
    }
  }
);
