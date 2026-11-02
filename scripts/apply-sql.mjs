
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const file = process.argv[2];
const dir = join(process.cwd(), '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject');
const f = readdirSync(dir).filter((x) => x.endsWith('.sqlite') && !x.startsWith('metadata'))[0];
const db = new DatabaseSync(join(dir, f));
db.exec('PRAGMA foreign_keys=OFF;');
db.exec(readFileSync(file, 'utf8'));
const one = (s) => db.prepare(s).get();
console.log('posts=' + one('SELECT COUNT(*) c FROM posts').c + ' game_posts=' + one('SELECT COUNT(*) c FROM game_posts').c +
  ' links=' + one('SELECT COUNT(*) c FROM download_links').c + ' media=' + one('SELECT COUNT(*) c FROM media_assets').c);
db.close();
