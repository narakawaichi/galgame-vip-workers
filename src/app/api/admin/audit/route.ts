import { err } from '@/lib/api';

/** Operation logs were removed; keep a deterministic 404 for stale bookmarks. */
export function GET() {
  return err('NOT_FOUND', '页面不存在', 404);
}

export function DELETE() {
  return err('NOT_FOUND', '页面不存在', 404);
}
