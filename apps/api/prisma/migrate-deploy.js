/* eslint-disable no-console */
// `prisma migrate deploy` takes a session-level advisory lock. Neon's pooled endpoint
// (host contains "-pooler", PgBouncer in transaction mode) cannot hold session locks reliably,
// so the lock times out with P1002 and the deploy crash-loops. Migrations therefore run on the
// direct endpoint: DIRECT_URL if set, otherwise DATABASE_URL with "-pooler" removed from the host.
// The running app keeps using the pooled DATABASE_URL.
const { spawnSync } = require('node:child_process');

const PRISMA_MIGRATE_LOCK_ID = 72707369; // the key Prisma Migrate passes to pg_advisory_lock

function directUrl(env) {
  if (env.DIRECT_URL) return env.DIRECT_URL;
  return (env.DATABASE_URL ?? '').replace(/-pooler(?=\.)/, '');
}

/**
 * Opt-in (RELEASE_MIGRATION_LOCK=1): inspect sessions holding Prisma's advisory lock.
 * Never terminate a backend automatically. A long-lived session is not proof that its
 * migration is safe to interrupt: PostgreSQL DDL may have committed statement-by-statement.
 * The normal migrate deploy command remains responsible for waiting on/retrying the lock.
 */
async function inspectMigrationLock(url) {
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const holders = await prisma.$queryRawUnsafe(
      `SELECT a.pid, a.state, a.wait_event_type, a.wait_event,
              EXTRACT(EPOCH FROM (now() - a.backend_start))::int AS age_s,
              left(a.query, 120) AS query
         FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
        WHERE l.locktype = 'advisory' AND l.classid = 0 AND l.objid = ${PRISMA_MIGRATE_LOCK_ID}
          AND l.granted AND a.pid <> pg_backend_pid()`,
    );
    if (holders.length === 0) {
      console.log('Migration lock: no other session holds it.');
      return;
    }
    for (const h of holders) {
      console.log(
        `Migration lock held by pid ${h.pid} state=${h.state} wait=${h.wait_event_type}/${h.wait_event} age=${h.age_s}s query=${JSON.stringify(h.query)}`,
      );
    }
    console.warn(
      'Migration lock: no sessions were terminated. Inspect the database and migration history before any manual intervention.',
    );
  } catch (error) {
    console.log(`Migration lock: inspection failed (${error instanceof Error ? error.message : error}); continuing with Prisma migration locking.`);
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const url = directUrl(process.env);
  try {
    console.log(`Migrations: connecting to ${new URL(url).host}`);
  } catch {
    console.log('Migrations: could not parse the database URL; passing it through unchanged.');
  }
  if (process.env.RELEASE_MIGRATION_LOCK === '1') await inspectMigrationLock(url);
  const result = spawnSync('npx', ['--no-install', 'prisma', 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
  process.exit(result.status ?? 1);
}

if (require.main === module) void main();

module.exports = { directUrl, inspectMigrationLock };
