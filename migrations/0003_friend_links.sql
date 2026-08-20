-- Restore the original friend-links feature for the Workers/D1 runtime.
-- Links are managed by administrators; public applications are stored as PENDING.
CREATE TABLE friend_links (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  logo_url TEXT,
  description TEXT,
  category TEXT NOT NULL DEFAULT '友情链接',
  email TEXT,
  status TEXT NOT NULL DEFAULT 'APPROVED'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  remark TEXT,
  ip TEXT,
  user_agent TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX friend_links_public_idx ON friend_links(status, sort_order DESC, created_at DESC);
CREATE INDEX friend_links_category_idx ON friend_links(category, status, sort_order DESC);

ALTER TABLE site_config ADD COLUMN enable_friend_apply INTEGER NOT NULL DEFAULT 1
  CHECK (enable_friend_apply IN (0, 1));
ALTER TABLE site_config ADD COLUMN friend_apply_notice TEXT NOT NULL DEFAULT '';
