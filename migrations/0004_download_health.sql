-- Restore download-link health checks and user-reported broken resources.
-- Health is deliberately best-effort: UNKNOWN is the initial state and is
-- never treated as a broken link until an explicit check says DEAD.
ALTER TABLE download_links ADD COLUMN health TEXT NOT NULL DEFAULT 'UNKNOWN'
  CHECK (health IN ('UNKNOWN', 'OK', 'DEAD'));
ALTER TABLE download_links ADD COLUMN last_checked_at TEXT;
ALTER TABLE download_links ADD COLUMN last_check_error TEXT;

CREATE INDEX download_links_health_idx
  ON download_links(health, last_checked_at);

CREATE TABLE download_reports (
  id TEXT PRIMARY KEY,
  link_id TEXT NOT NULL REFERENCES download_links(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  reason TEXT,
  ip TEXT,
  user_agent TEXT,
  resolved INTEGER NOT NULL DEFAULT 0 CHECK (resolved IN (0, 1)),
  resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX download_reports_pending_idx
  ON download_reports(resolved, created_at DESC);
CREATE INDEX download_reports_link_idx
  ON download_reports(link_id, resolved, created_at DESC);
