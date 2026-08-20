-- Replace per-user notification fan-out with administrator-authored broadcasts.
-- Read state lives in a separate relation so one notification is shown to
-- every account while each user can dismiss it independently.
DROP TABLE IF EXISTS notifications;

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL DEFAULT 'SYSTEM' CHECK (type = 'SYSTEM'),
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX notifications_created_idx ON notifications(created_at DESC);

CREATE TABLE notification_reads (
  notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id, user_id)
);

CREATE INDEX notification_reads_user_idx ON notification_reads(user_id, read_at DESC);
