/* eslint-disable no-console */
// Never auto-mark failed Prisma migrations as rolled back.
// PostgreSQL does not guarantee that an entire Prisma migration file is atomic unless
// the SQL explicitly wraps its statements in BEGIN/COMMIT. A partial DDL application
// can make an automatic retry fail or leave constraints/triggers in an unsafe state.
// This startup check therefore fails closed and requires an operator to inspect the
// schema/history before using `prisma migrate resolve`.
const { PrismaClient } = require('@prisma/client');

function isFailedMigration(row) {
  return !!row && !row.finished_at && !row.rolled_back_at;
}

async function main() {
  const prisma = new PrismaClient();
  try {
    let rows;
    try {
      rows = await prisma.$queryRawUnsafe(
        `SELECT migration_name, started_at, logs
           FROM "_prisma_migrations"
          WHERE finished_at IS NULL AND rolled_back_at IS NULL
          ORDER BY started_at`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (error?.code === '42P01' || (message.includes('_prisma_migrations') && message.includes('does not exist'))) {
        console.log('Migration check: migration history not present yet (fresh database).');
        return;
      }
      throw error;
    }

    const failed = rows.filter(isFailedMigration);
    if (failed.length === 0) {
      console.log('Migration check: no failed migrations.');
      return;
    }

    const names = failed.map((row) => row.migration_name);
    console.error('Migration check: unresolved failed migration(s):');
    for (const row of failed) {
      console.error(`- ${row.migration_name} (started ${row.started_at?.toISOString?.() ?? 'unknown'})`);
      if (row.logs) console.error(String(row.logs).slice(0, 2000));
    }
    throw new Error(
      'Refusing to auto-resolve failed migrations. Inspect the database schema and _prisma_migrations first. ' +
      'Only after confirming whether each migration partially applied should an operator use ' +
      '`prisma migrate resolve --rolled-back <migration_name>` or restore/reset a disposable database. ' +
      `Unresolved: ${names.join(', ')}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = { isFailedMigration, main };

if (require.main === module) {
  main().catch((error) => {
    console.error('Migration check failed:', error);
    process.exit(1);
  });
}
