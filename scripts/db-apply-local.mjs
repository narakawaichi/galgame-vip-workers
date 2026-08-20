import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Match the public template, but let a fork use its own D1 name without a
// platform-specific package.json shell expression.
const database = process.env.D1_DATABASE_NAME?.trim() || 'galgame-vip';
const pnpmCli =
  process.platform === 'win32'
    ? join(process.env.APPDATA ?? '', 'npm', 'node_modules', 'pnpm', 'bin', 'pnpm.mjs')
    : 'pnpm';
const pnpmCommand = process.platform === 'win32' ? process.execPath : pnpmCli;
const pnpmArgs = process.platform === 'win32' ? [pnpmCli] : [];

execFileSync(
  pnpmCommand,
  [...pnpmArgs, 'exec', 'wrangler', 'd1', 'migrations', 'apply', database, '--local'],
  {
    cwd: projectRoot,
    stdio: 'inherit',
    env: { ...process.env, NO_COLOR: '1' },
  },
);
