import path from 'path';
import { fileURLToPath } from 'url';
import { closeDbPool, isDatabaseConfigured } from './client.ts';
import { bootstrapFirstSuperAdmin, countAdminUsers } from './repositories/adminRepository.ts';

const __filename = fileURLToPath(import.meta.url);

async function runBootstrap(): Promise<void> {
  if (!isDatabaseConfigured()) {
    console.error(
      '[Silly Farms UK] Cannot bootstrap SUPER_ADMIN: DATABASE_URL is not configured.'
    );
    process.exit(1);
  }

  const fullName = process.env.ADMIN_BOOTSTRAP_NAME?.trim() ?? '';
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim() ?? '';
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? '';

  if (!fullName || !email || !password) {
    console.error(
      '[Silly Farms UK] Missing ADMIN_BOOTSTRAP_NAME, ADMIN_BOOTSTRAP_EMAIL, or ADMIN_BOOTSTRAP_PASSWORD in server environment.'
    );
    process.exit(1);
  }

  const existingCount = await countAdminUsers();
  if (existingCount > 0) {
    console.error(
      '[Silly Farms UK] Bootstrap aborted: an administrator account already exists.'
    );
    process.exit(1);
  }

  const user = await bootstrapFirstSuperAdmin({
    fullName,
    email,
    password,
    ipAddress: 'cli-bootstrap',
  });

  console.log(
    `[Silly Farms UK] First SUPER_ADMIN created safely (id=${user.id}, email=${user.email}).`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runBootstrap()
    .then(async () => {
      await closeDbPool();
      process.exit(0);
    })
    .catch(async (err: unknown) => {
      console.error(
        '[Silly Farms UK] Bootstrap error:',
        err instanceof Error ? err.message : err
      );
      await closeDbPool();
      process.exit(1);
    });
}
