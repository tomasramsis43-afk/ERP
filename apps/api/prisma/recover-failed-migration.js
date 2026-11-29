/* eslint-disable no-console */
// Prisma records a failed migration in _prisma_migrations. A failure inside 0026
// happened before any DDL was committed (PostgreSQL rolls the whole migration
// back), so the safe recovery is to mark that single attempt as rolled back and
// let `migrate deploy` apply the corrected migration file on the next start.
// Runs before every deploy; does nothing when the database is healthy.
const { PrismaClient } = require('@prisma/client');
const { execFileSync } = require('node:child_process');

const FAILED_MIGRATION = process.env.RECOVER_MIGRATION_NAME ?? '0026_tenant_isolation';

async function main() {
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT migration_name, finished_at, rolled_back_at, success
         FROM _prisma_migrations WHERE migration_name = $1`,
      FAILED_MIGRATION,
    );
    const failed = rows.find((row) => !row.finished_at && !row.rolled_back_at && !row.success);
    if (!failed) {
      console.log(`Migration recovery: ${FAILED_MIGRATION} is not in a failed state.`);
      return;
    }
    console.log(`Migration recovery: marking ${FAILED_MIGRATION} as rolled back so the corrected migration can be reapplied.`);
    execFileSync('npx', ['--no-install', 'prisma', 'migrate', 'resolve', '--rolled-back', FAILED_MIGRATION], {
      stdio: 'inherit',
      env: process.env,
    });
  } catch (error) {
    // A fresh database has no migration table yet; deploy will create it.
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('_prisma_migrations') || message.includes('relation') || message.includes('does not exist')) {
      console.log('Migration recovery: migration history not present yet (fresh database).');
      return;
    }
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Migration recovery failed:', error);
  process.exit(1);
});
