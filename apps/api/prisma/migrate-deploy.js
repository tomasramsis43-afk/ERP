/* eslint-disable no-console */
// `prisma migrate deploy` takes a session-level advisory lock. Neon's pooled endpoint
// (host contains "-pooler", PgBouncer in transaction mode) cannot hold session locks reliably,
// so the lock times out with P1002 and the deploy crash-loops. Migrations therefore run on the
// direct endpoint: DIRECT_URL if set, otherwise DATABASE_URL with "-pooler" removed from the host.
// The running app keeps using the pooled DATABASE_URL.
const { spawnSync } = require('node:child_process');

function directUrl(env) {
  if (env.DIRECT_URL) return env.DIRECT_URL;
  return (env.DATABASE_URL ?? '').replace(/-pooler(?=\.)/, '');
}

if (require.main === module) {
  const url = directUrl(process.env);
  try {
    console.log(`Migrations: connecting to ${new URL(url).host}`);
  } catch {
    console.log('Migrations: could not parse the database URL; passing it through unchanged.');
  }
  const result = spawnSync('npx', ['--no-install', 'prisma', 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
  process.exit(result.status ?? 1);
}

module.exports = { directUrl };
