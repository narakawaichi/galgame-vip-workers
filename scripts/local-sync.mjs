/**
 * 把 `.local-d1/dump.sql`（从线上 D1 导出的完整快照）灌进本地 D1。
 *
 * 为什么不直接用 `wrangler d1 execute --local --file`：
 *   D1 的导出文件是按「表名字母序」写 CREATE TABLE 的，users 表里又 FOREIGN KEY
 *   引用了排在后面的 media_assets，D1 本地执行时会直接报 no such table。
 *   这里改用 Node 自带的 node:sqlite 直接开库文件，先关外键检查再整体执行。
 *
 * 用法：node scripts/local-sync.mjs
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dumpPath = join(process.cwd(), '.local-d1', 'dump.sql');
if (!existsSync(dumpPath)) {
  console.error('找不到 .local-d1/dump.sql，请先运行：');
  console.error('  npx wrangler d1 export galgame-vip --remote --output=.local-d1/dump.sql');
  process.exit(1);
}

const dir = join(process.cwd(), '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject');
if (!existsSync(dir)) {
  console.error('本地 D1 还没创建，请先运行一次：npx wrangler d1 execute galgame-vip --local --command "SELECT 1"');
  process.exit(1);
}
const files = readdirSync(dir).filter((f) => f.endsWith('.sqlite') && !f.startsWith('metadata'));
if (files.length === 0) {
  console.error('本地 D1 数据库文件不存在');
  process.exit(1);
}

const db = new DatabaseSync(join(dir, files[0]));
db.exec('PRAGMA foreign_keys=OFF;');
db.exec('PRAGMA defer_foreign_keys=TRUE;');
db.exec(readFileSync(dumpPath, 'utf8'));

const one = (sql) => db.prepare(sql).get();
console.log('  文章 ' + one('SELECT COUNT(*) AS c FROM posts').c +
  ' 篇 / 用户 ' + one('SELECT COUNT(*) AS c FROM users').c +
  ' 个 / 媒体 ' + one('SELECT COUNT(*) AS c FROM media_assets').c + ' 个');
const site = one('SELECT site_name FROM site_config LIMIT 1');
if (site?.site_name) console.log('  站点名：' + site.site_name);
db.close();
