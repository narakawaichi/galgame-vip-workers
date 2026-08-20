-- Add the ordinary ARTICLE type without losing existing GAME / PHOTO content.
--
-- D1 keeps foreign-key enforcement enabled, so changing the CHECK constraints
-- requires rebuilding the two constrained parent tables and every relation
-- that points at them. The temporary graph below keeps all foreign keys valid
-- while rows are copied, then swaps the complete graph back to its canonical
-- table names.

CREATE TABLE categories_article_new (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  content_type TEXT NOT NULL CHECK (content_type IN ('ARTICLE', 'GAME', 'PHOTO')),
  description TEXT,
  cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  parent_id TEXT REFERENCES categories_article_new(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Insert roots first, then restore parent relations once every category exists.
INSERT INTO categories_article_new (
  id, slug, name, content_type, description, cover_media_id, parent_id,
  sort_order, created_at, updated_at
)
SELECT
  id, slug, name, content_type, description, cover_media_id, NULL,
  sort_order, created_at, updated_at
FROM categories;

UPDATE categories_article_new AS replacement
SET parent_id = (
  SELECT original.parent_id
  FROM categories AS original
  WHERE original.id = replacement.id
)
WHERE EXISTS (
  SELECT 1
  FROM categories AS original
  WHERE original.id = replacement.id AND original.parent_id IS NOT NULL
);

CREATE TABLE posts_article_new (
  id TEXT PRIMARY KEY,
  numeric_id INTEGER UNIQUE,
  post_type TEXT NOT NULL CHECK (post_type IN ('ARTICLE', 'GAME', 'PHOTO')),
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'PRIVATE', 'TRASH')),
  title TEXT NOT NULL,
  slug TEXT NOT NULL COLLATE NOCASE UNIQUE,
  excerpt TEXT,
  content_format TEXT NOT NULL DEFAULT 'HTML' CHECK (content_format IN ('HTML', 'MARKDOWN')),
  content_html TEXT NOT NULL DEFAULT '',
  content_markdown TEXT,
  content_plain TEXT NOT NULL DEFAULT '',
  cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  seo_title TEXT,
  seo_description TEXT,
  seo_keywords TEXT,
  allow_comments INTEGER NOT NULL DEFAULT 1 CHECK (allow_comments IN (0, 1)),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  nsfw INTEGER NOT NULL DEFAULT 0 CHECK (nsfw IN (0, 1)),
  published_at TEXT,
  scheduled_for TEXT,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  category_id TEXT REFERENCES categories_article_new(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);

INSERT INTO posts_article_new (
  id, numeric_id, post_type, status, title, slug, excerpt, content_format,
  content_html, content_markdown, content_plain, cover_media_id, seo_title,
  seo_description, seo_keywords, allow_comments, pinned, nsfw, published_at,
  scheduled_for, author_id, category_id, created_at, updated_at, deleted_at
)
SELECT
  id, numeric_id, post_type, status, title, slug, excerpt, content_format,
  content_html, content_markdown, content_plain, cover_media_id, seo_title,
  seo_description, seo_keywords, allow_comments, pinned, nsfw, published_at,
  scheduled_for, author_id, category_id, created_at, updated_at, deleted_at
FROM posts;

CREATE TABLE post_tags_article_new (
  post_id TEXT NOT NULL REFERENCES posts_article_new(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id, tag_id)
);

INSERT INTO post_tags_article_new (post_id, tag_id, created_at)
SELECT post_id, tag_id, created_at FROM post_tags;

CREATE TABLE post_images_article_new (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts_article_new(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  caption TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (post_id, media_id)
);

INSERT INTO post_images_article_new (id, post_id, media_id, caption, sort_order, created_at)
SELECT id, post_id, media_id, caption, sort_order, created_at FROM post_images;

CREATE TABLE game_posts_article_new (
  post_id TEXT PRIMARY KEY REFERENCES posts_article_new(id) ON DELETE CASCADE,
  steam_app_id INTEGER UNIQUE,
  developer TEXT,
  publisher TEXT,
  release_date TEXT,
  is_free INTEGER NOT NULL DEFAULT 0 CHECK (is_free IN (0, 1)),
  price_current TEXT,
  price_original TEXT,
  discount_percent INTEGER CHECK (discount_percent IS NULL OR (discount_percent >= 0 AND discount_percent <= 100)),
  short_description TEXT,
  about_the_game TEXT,
  pc_requirements_min TEXT,
  pc_requirements_rec TEXT,
  supported_languages_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(supported_languages_json)),
  genres_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(genres_json)),
  categories_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(categories_json)),
  metacritic_score INTEGER CHECK (metacritic_score IS NULL OR (metacritic_score >= 0 AND metacritic_score <= 100)),
  metacritic_url TEXT,
  header_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  capsule_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  background_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  website_url TEXT,
  steam_fetched_at TEXT,
  steam_raw_json TEXT CHECK (steam_raw_json IS NULL OR json_valid(steam_raw_json)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO game_posts_article_new (
  post_id, steam_app_id, developer, publisher, release_date, is_free,
  price_current, price_original, discount_percent, short_description,
  about_the_game, pc_requirements_min, pc_requirements_rec,
  supported_languages_json, genres_json, categories_json, metacritic_score,
  metacritic_url, header_media_id, capsule_media_id, background_media_id,
  website_url, steam_fetched_at, steam_raw_json, updated_at
)
SELECT
  post_id, steam_app_id, developer, publisher, release_date, is_free,
  price_current, price_original, discount_percent, short_description,
  about_the_game, pc_requirements_min, pc_requirements_rec,
  supported_languages_json, genres_json, categories_json, metacritic_score,
  metacritic_url, header_media_id, capsule_media_id, background_media_id,
  website_url, steam_fetched_at, steam_raw_json, updated_at
FROM game_posts;

CREATE TABLE game_trailers_article_new (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES game_posts_article_new(post_id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  poster_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  title TEXT,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (post_id, media_id)
);

INSERT INTO game_trailers_article_new (
  id, post_id, media_id, poster_media_id, title, description, sort_order,
  featured, created_at, updated_at
)
SELECT
  id, post_id, media_id, poster_media_id, title, description, sort_order,
  featured, created_at, updated_at
FROM game_trailers;

CREATE TABLE download_links_article_new (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts_article_new(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'GAME'
    CHECK (kind IN ('GAME', 'DLC', 'MOD', 'PATCH', 'OTHER')),
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  extraction_code TEXT,
  unzip_password TEXT,
  size_label TEXT,
  note TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  click_count INTEGER NOT NULL DEFAULT 0 CHECK (click_count >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO download_links_article_new (
  id, post_id, kind, label, url, extraction_code, unzip_password, size_label,
  note, sort_order, click_count, created_at, updated_at
)
SELECT
  id, post_id, kind, label, url, extraction_code, unzip_password, size_label,
  note, sort_order, click_count, created_at, updated_at
FROM download_links;

CREATE TABLE download_reports_article_new (
  id TEXT PRIMARY KEY,
  link_id TEXT NOT NULL REFERENCES download_links_article_new(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES posts_article_new(id) ON DELETE CASCADE,
  reason TEXT,
  ip TEXT,
  user_agent TEXT,
  resolved INTEGER NOT NULL DEFAULT 0 CHECK (resolved IN (0, 1)),
  resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO download_reports_article_new (
  id, link_id, post_id, reason, ip, user_agent, resolved, resolved_by,
  resolved_at, created_at, updated_at
)
SELECT
  id, link_id, post_id, reason, ip, user_agent, resolved, resolved_by,
  resolved_at, created_at, updated_at
FROM download_reports;

CREATE TABLE comments_article_new (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts_article_new(id) ON DELETE CASCADE,
  author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT,
  author_avatar_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  parent_id TEXT REFERENCES comments_article_new(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'APPROVED'
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'SPAM')),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  is_private INTEGER NOT NULL DEFAULT 0 CHECK (is_private IN (0, 1)),
  edited_at TEXT,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Restore comment nesting after every new row is present.
INSERT INTO comments_article_new (
  id, post_id, author_id, author_name, author_avatar_media_id, parent_id,
  content, status, pinned, is_private, edited_at, ip, user_agent, created_at
)
SELECT
  id, post_id, author_id, author_name, author_avatar_media_id, NULL,
  content, status, pinned, is_private, edited_at, ip, user_agent, created_at
FROM comments;

UPDATE comments_article_new AS replacement
SET parent_id = (
  SELECT original.parent_id
  FROM comments AS original
  WHERE original.id = replacement.id
)
WHERE EXISTS (
  SELECT 1
  FROM comments AS original
  WHERE original.id = replacement.id AND original.parent_id IS NOT NULL
);

CREATE TABLE menu_items_article_new (
  id TEXT PRIMARY KEY,
  menu_id TEXT NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES menu_items_article_new(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  link_type TEXT NOT NULL DEFAULT 'URL' CHECK (link_type IN ('URL', 'CATEGORY', 'PAGE', 'GROUP')),
  url TEXT,
  category_id TEXT REFERENCES categories_article_new(id) ON DELETE RESTRICT,
  page_id TEXT REFERENCES pages(id) ON DELETE RESTRICT,
  target_blank INTEGER NOT NULL DEFAULT 0 CHECK (target_blank IN (0, 1)),
  icon TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (
    (link_type = 'GROUP' AND url IS NULL AND category_id IS NULL AND page_id IS NULL AND target_blank = 0)
    OR (link_type = 'URL' AND url IS NOT NULL AND category_id IS NULL AND page_id IS NULL)
    OR (link_type = 'CATEGORY' AND url IS NULL AND category_id IS NOT NULL AND page_id IS NULL)
    OR (link_type = 'PAGE' AND url IS NULL AND category_id IS NULL AND page_id IS NOT NULL)
  )
);

INSERT INTO menu_items_article_new (
  id, menu_id, parent_id, label, link_type, url, category_id, page_id,
  target_blank, icon, sort_order, created_at, updated_at
)
SELECT
  id, menu_id, NULL, label, link_type, url, category_id, page_id,
  target_blank, icon, sort_order, created_at, updated_at
FROM menu_items;

UPDATE menu_items_article_new AS replacement
SET parent_id = (
  SELECT original.parent_id
  FROM menu_items AS original
  WHERE original.id = replacement.id
)
WHERE EXISTS (
  SELECT 1
  FROM menu_items AS original
  WHERE original.id = replacement.id AND original.parent_id IS NOT NULL
);

-- All copied child tables now point at the temporary parent graph, so dropping
-- the old graph cannot cascade through any preserved rows.
DROP TABLE game_trailers;
DROP TABLE download_reports;
-- Likes and favorites were removed from the Workers product. Their legacy
-- relation tables still reference posts in deployed databases, so drop them
-- before replacing the post table rather than retaining unused data.
DROP TABLE IF EXISTS post_likes;
DROP TABLE IF EXISTS post_favorites;
DROP TABLE post_tags;
DROP TABLE post_images;
DROP TABLE comments;
DROP TABLE download_links;
DROP TABLE game_posts;
DROP TABLE menu_items;
DROP TABLE posts;
DROP TABLE categories;

ALTER TABLE categories_article_new RENAME TO categories;
ALTER TABLE posts_article_new RENAME TO posts;
ALTER TABLE post_tags_article_new RENAME TO post_tags;
ALTER TABLE post_images_article_new RENAME TO post_images;
ALTER TABLE game_posts_article_new RENAME TO game_posts;
ALTER TABLE game_trailers_article_new RENAME TO game_trailers;
ALTER TABLE download_links_article_new RENAME TO download_links;
ALTER TABLE download_reports_article_new RENAME TO download_reports;
ALTER TABLE comments_article_new RENAME TO comments;
ALTER TABLE menu_items_article_new RENAME TO menu_items;

CREATE INDEX categories_type_sort_idx ON categories(content_type, sort_order, name);
CREATE INDEX categories_parent_idx ON categories(parent_id, sort_order);
CREATE INDEX posts_public_idx ON posts(post_type, status, pinned DESC, published_at DESC);
CREATE INDEX posts_author_idx ON posts(author_id, created_at DESC);
CREATE INDEX posts_category_idx ON posts(category_id, status, published_at DESC);
CREATE INDEX posts_schedule_idx ON posts(status, scheduled_for);
CREATE INDEX posts_active_idx ON posts(deleted_at, created_at DESC);
CREATE INDEX post_tags_tag_idx ON post_tags(tag_id, post_id);
CREATE INDEX post_images_post_idx ON post_images(post_id, sort_order, created_at);
CREATE INDEX game_trailers_post_idx ON game_trailers(post_id, sort_order);
CREATE INDEX download_links_post_idx ON download_links(post_id, sort_order);
CREATE INDEX download_reports_pending_idx ON download_reports(resolved, created_at DESC);
CREATE INDEX download_reports_link_idx ON download_reports(link_id, resolved, created_at DESC);
CREATE INDEX comments_post_idx ON comments(post_id, status, pinned DESC, created_at ASC);
CREATE INDEX comments_author_idx ON comments(author_id, created_at DESC);
CREATE INDEX comments_parent_idx ON comments(parent_id, created_at ASC);
CREATE INDEX menu_items_tree_idx ON menu_items(menu_id, parent_id, sort_order);

CREATE TRIGGER categories_validate_parent_insert
BEFORE INSERT ON categories
WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1
    FROM categories AS parent
    WHERE parent.id = NEW.parent_id
      AND parent.content_type = NEW.content_type
  ) THEN RAISE(ABORT, 'category parent must use the same content type') END;
END;

CREATE TRIGGER categories_validate_parent_update
BEFORE UPDATE OF parent_id, content_type ON categories
WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT CASE WHEN NEW.parent_id = NEW.id THEN RAISE(ABORT, 'category cannot parent itself') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1
    FROM categories AS parent
    WHERE parent.id = NEW.parent_id
      AND parent.content_type = NEW.content_type
  ) THEN RAISE(ABORT, 'category parent must use the same content type') END;
END;

CREATE TRIGGER posts_assign_numeric_id
AFTER INSERT ON posts
WHEN NEW.numeric_id IS NULL
BEGIN
  INSERT INTO post_numeric_sequence(value) VALUES (NULL);
  UPDATE posts
  SET numeric_id = (SELECT value FROM post_numeric_sequence ORDER BY value DESC LIMIT 1)
  WHERE rowid = NEW.rowid;
END;

CREATE TRIGGER posts_track_numeric_id
AFTER INSERT ON posts
WHEN NEW.numeric_id IS NOT NULL
BEGIN
  INSERT INTO post_numeric_sequence(value)
  SELECT NEW.numeric_id
  WHERE NEW.numeric_id > COALESCE((SELECT MAX(value) FROM post_numeric_sequence), 0);
END;

CREATE TRIGGER post_images_require_image_insert
BEFORE INSERT ON post_images
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM media_assets WHERE id = NEW.media_id AND media_kind = 'IMAGE'
  ) THEN RAISE(ABORT, 'post gallery media must be an image') END;
END;

CREATE TRIGGER post_images_require_image_update
BEFORE UPDATE OF media_id ON post_images
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM media_assets WHERE id = NEW.media_id AND media_kind = 'IMAGE'
  ) THEN RAISE(ABORT, 'post gallery media must be an image') END;
END;

CREATE TRIGGER game_posts_require_game_insert
BEFORE INSERT ON game_posts
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM posts WHERE id = NEW.post_id AND post_type = 'GAME'
  ) THEN RAISE(ABORT, 'game post extension requires a GAME post') END;
END;

CREATE TRIGGER posts_keep_game_type
BEFORE UPDATE OF post_type ON posts
WHEN EXISTS (SELECT 1 FROM game_posts WHERE post_id = OLD.id)
     AND NEW.post_type <> 'GAME'
BEGIN
  SELECT RAISE(ABORT, 'a post with game metadata must remain GAME');
END;

CREATE TRIGGER game_trailers_require_video_insert
BEFORE INSERT ON game_trailers
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM media_assets WHERE id = NEW.media_id AND media_kind = 'VIDEO'
  ) THEN RAISE(ABORT, 'game trailer media must be a video asset') END;
END;

CREATE TRIGGER game_trailers_require_video_update
BEFORE UPDATE OF media_id ON game_trailers
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM media_assets WHERE id = NEW.media_id AND media_kind = 'VIDEO'
  ) THEN RAISE(ABORT, 'game trailer media must be a video asset') END;
END;

CREATE TRIGGER comments_validate_parent_insert
BEFORE INSERT ON comments
WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM comments AS parent
    WHERE parent.id = NEW.parent_id
      AND parent.post_id = NEW.post_id
  ) THEN RAISE(ABORT, 'comment parent must belong to the same content item') END;
END;

CREATE TRIGGER comments_validate_parent_update
BEFORE UPDATE OF parent_id, post_id ON comments
WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT CASE WHEN NEW.parent_id = NEW.id THEN RAISE(ABORT, 'comment cannot parent itself') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM comments AS parent
    WHERE parent.id = NEW.parent_id
      AND parent.post_id = NEW.post_id
  ) THEN RAISE(ABORT, 'comment parent must belong to the same content item') END;
END;

CREATE TRIGGER menu_items_validate_parent_insert
BEFORE INSERT ON menu_items
WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM menu_items AS parent
    WHERE parent.id = NEW.parent_id
      AND parent.menu_id = NEW.menu_id
      AND parent.link_type = 'GROUP'
  ) THEN RAISE(ABORT, 'menu item parent must be a group in the same menu') END;
END;

CREATE TRIGGER menu_items_validate_parent_update
BEFORE UPDATE OF parent_id, menu_id ON menu_items
WHEN NEW.parent_id IS NOT NULL
BEGIN
  SELECT CASE WHEN NEW.parent_id = NEW.id THEN RAISE(ABORT, 'menu item cannot parent itself') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM menu_items AS parent
    WHERE parent.id = NEW.parent_id
      AND parent.menu_id = NEW.menu_id
      AND parent.link_type = 'GROUP'
  ) THEN RAISE(ABORT, 'menu item parent must be a group in the same menu') END;
END;

CREATE TRIGGER menu_items_group_must_remain_group
BEFORE UPDATE OF link_type ON menu_items
WHEN NEW.link_type <> 'GROUP'
 AND EXISTS (SELECT 1 FROM menu_items AS child WHERE child.parent_id = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'a menu item with children must remain a group');
END;
