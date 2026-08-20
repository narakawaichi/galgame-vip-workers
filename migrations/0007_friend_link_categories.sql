-- Administrator-managed friend-link categories.
-- Existing friend_links.category values remain text so already published links
-- continue to render; new links are validated against this catalog.
CREATE TABLE friend_link_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX friend_link_categories_sort_idx
  ON friend_link_categories(sort_order DESC, name COLLATE NOCASE ASC);

INSERT INTO friend_link_categories (id, name, description, sort_order)
VALUES ('default-friend-links', '友情链接', '默认友情链接分类', 0)
ON CONFLICT(name) DO NOTHING;
