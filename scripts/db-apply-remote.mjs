import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = join(projectRoot, 'migrations');
// Keep the default aligned with wrangler.example.jsonc while allowing forks
// to use a different D1 database without editing this script.
const database = process.env.D1_DATABASE_NAME?.trim() || 'galgame-vip';
const migrationTable = 'd1_migrations';
const pnpmCli =
  process.platform === 'win32'
    ? join(process.env.APPDATA ?? '', 'npm', 'node_modules', 'pnpm', 'bin', 'pnpm.mjs')
    : 'pnpm';
const pnpmCommand = process.platform === 'win32' ? process.execPath : pnpmCli;
const pnpmArgs = process.platform === 'win32' ? [pnpmCli] : [];

function runWrangler(args, capture = false) {
  const output = execFileSync(pnpmCommand, [...pnpmArgs, 'exec', 'wrangler', ...args], {
    cwd: projectRoot,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return capture ? output : '';
}

function appliedMigrations() {
  const raw = runWrangler(
    [
      'd1',
      'execute',
      database,
      '--remote',
      '--json',
      '--command',
      `SELECT name FROM "${migrationTable}" ORDER BY id;`,
    ],
    true,
  );
  const payload = JSON.parse(raw.trim());
  const rows = payload?.[0]?.results ?? [];
  return new Set(rows.map((row) => row.name).filter((name) => typeof name === 'string'));
}

const migrationTableFile = join(projectRoot, `.tmp-${migrationTable}-${process.pid}.sql`);
writeFileSync(
  migrationTableFile,
  `CREATE TABLE IF NOT EXISTS "${migrationTable}" (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);\n`,
  'utf8',
);
try {
  runWrangler(['d1', 'execute', database, '--remote', '--file', migrationTableFile, '--yes']);
} finally {
  rmSync(migrationTableFile, { force: true });
}

const applied = appliedMigrations();
const migrations = readdirSync(migrationsDir)
  .filter((file) => /^\d+[_-].+\.sql$/i.test(file))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const pending = migrations.filter((file) => !applied.has(file));

if (pending.length === 0) {
  console.log('No remote migrations to apply.');
  process.exit(0);
}

for (const migration of pending) {
  const sql = readFileSync(join(migrationsDir, migration), 'utf8');
  const escapedName = migration.replaceAll("'", "''");
  const tempPath = join(projectRoot, `.tmp-${basename(migration, '.sql')}-${process.pid}.sql`);
  writeFileSync(
    tempPath,
    `${sql.trimEnd()}\n\nINSERT INTO "${migrationTable}" (name) VALUES ('${escapedName}');\n`,
    'utf8',
  );
  try {
    console.log(`Applying remote migration ${migration}...`);
    runWrangler(['d1', 'execute', database, '--remote', '--file', tempPath, '--yes']);
  } finally {
    rmSync(tempPath, { force: true });
  }
}

console.log(`Applied ${pending.length} remote migration${pending.length === 1 ? '' : 's'}.`);
