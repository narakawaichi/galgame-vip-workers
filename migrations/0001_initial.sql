-- Galgame VIP Workers / D1 initial schema.
--
-- IDs are application generated UUID/ULID strings. Times are UTC TEXT values.
-- D1 uses SQLite, so booleans are INTEGER constrained to 0 or 1 and enum-like
-- values are protected with CHECK constraints instead of database enums.

PRAGMA foreign_keys = ON;

-- --------------------------------------------------------------------------
-- Identity, authentication, and permissions
-- --------------------------------------------------------------------------

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  numeric_id INTEGER UNIQUE,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  display_name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  email_verified_at TEXT,
  password_hash TEXT,
  avatar_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  banner_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  bio TEXT,
  role TEXT NOT NULL DEFAULT 'USER'
    CHECK (role IN ('SUPER_ADMIN', 'ADMIN', 'USER')),
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'BANNED', 'PENDING')),
  allow_nsfw INTEGER NOT NULL DEFAULT 0 CHECK (allow_nsfw IN (0, 1)),
  must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
  last_login_at TEXT,
  last_login_ip TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX users_role_status_idx ON users(role, status);
CREATE INDEX users_created_at_idx ON users(created_at DESC);

-- Preserve the reference project's public user number starting at 10000 while
-- keeping a Worker-friendly text primary key.
CREATE TABLE user_numeric_sequence (
  value INTEGER PRIMARY KEY AUTOINCREMENT
);

INSERT INTO user_numeric_sequence(value) VALUES (9999);

CREATE TRIGGER users_assign_numeric_id
AFTER INSERT ON users
WHEN NEW.numeric_id IS NULL
BEGIN
  INSERT INTO user_numeric_sequence(value) VALUES (NULL);
  UPDATE users
  SET numeric_id = (SELECT value FROM user_numeric_sequence ORDER BY value DESC LIMIT 1)
  WHERE rowid = NEW.rowid;
END;

CREATE TRIGGER users_track_numeric_id
AFTER INSERT ON users
WHEN NEW.numeric_id IS NOT NULL
BEGIN
  INSERT INTO user_numeric_sequence(value)
  SELECT NEW.numeric_id
  WHERE NEW.numeric_id > (SELECT MAX(value) FROM user_numeric_sequence);
END;

CREATE TABLE auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT,
  revoked_at TEXT,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX auth_sessions_user_idx ON auth_sessions(user_id, expires_at DESC);
CREATE INDEX auth_sessions_expiry_idx ON auth_sessions(expires_at);

-- One table covers email-login, registration verification, resets, and email changes.
CREATE TABLE auth_codes (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE,
  purpose TEXT NOT NULL
    CHECK (purpose IN ('LOGIN', 'REGISTER', 'RESET', 'VERIFY', 'CHANGE_EMAIL', 'CHANGE_PWD')),
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX auth_codes_lookup_idx ON auth_codes(email, purpose, created_at DESC);
CREATE INDEX auth_codes_expiry_idx ON auth_codes(expires_at);

CREATE TABLE oauth_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('STEAM')),
  provider_account_id TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  profile_json TEXT CHECK (profile_json IS NULL OR json_valid(profile_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (provider, provider_account_id)
);

CREATE INDEX oauth_accounts_user_idx ON oauth_accounts(user_id);

CREATE TABLE login_attempts (
  id TEXT PRIMARY KEY,
  ip TEXT NOT NULL,
  username_or_email TEXT,
  success INTEGER NOT NULL CHECK (success IN (0, 1)),
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX login_attempts_ip_idx ON login_attempts(ip, created_at DESC);
CREATE INDEX login_attempts_identity_idx ON login_attempts(username_or_email, created_at DESC);

CREATE TABLE ip_lockouts (
  ip TEXT PRIMARY KEY,
  locked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  reason TEXT
);

CREATE INDEX ip_lockouts_expiry_idx ON ip_lockouts(expires_at);

CREATE TABLE security_policy (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  max_failed_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_failed_attempts > 0),
  lockout_duration_seconds INTEGER NOT NULL DEFAULT 600 CHECK (lockout_duration_seconds >= 0),
  attempt_window_seconds INTEGER NOT NULL DEFAULT 900 CHECK (attempt_window_seconds > 0),
  public_rate_per_minute INTEGER NOT NULL DEFAULT 60 CHECK (public_rate_per_minute > 0),
  enable_turnstile INTEGER NOT NULL DEFAULT 0 CHECK (enable_turnstile IN (0, 1)),
  ip_allowlist TEXT NOT NULL DEFAULT '',
  ip_blocklist TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- --------------------------------------------------------------------------
-- Media metadata. Uploaded files live in R2; external image URLs are stored as
-- lightweight URL records and are never downloaded by the Worker.
-- --------------------------------------------------------------------------

CREATE TABLE media_assets (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  original_name TEXT NOT NULL,
  media_kind TEXT NOT NULL CHECK (media_kind IN ('IMAGE', 'VIDEO', 'AUDIO', 'FILE')),
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  width INTEGER CHECK (width IS NULL OR width > 0),
  height INTEGER CHECK (height IS NULL OR height > 0),
  storage_driver TEXT NOT NULL DEFAULT 'R2' CHECK (storage_driver IN ('R2', 'URL')),
  r2_bucket TEXT NOT NULL DEFAULT '',
  object_key TEXT NOT NULL UNIQUE,
  public_url TEXT,
  etag TEXT,
  alt_text TEXT,
  title TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata_json)),
  uploader_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);

CREATE INDEX media_assets_uploader_idx ON media_assets(uploader_id, created_at DESC);
CREATE INDEX media_assets_kind_idx ON media_assets(media_kind, created_at DESC);
CREATE INDEX media_assets_active_idx ON media_assets(deleted_at, created_at DESC);

-- --------------------------------------------------------------------------
-- Taxonomy and content. Content types deliberately exclude VIDEO.
-- --------------------------------------------------------------------------

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  content_type TEXT NOT NULL CHECK (content_type IN ('ARTICLE', 'GAME', 'PHOTO')),
  description TEXT,
  cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  parent_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX categories_type_sort_idx ON categories(content_type, sort_order, name);
CREATE INDEX categories_parent_idx ON categories(parent_id, sort_order);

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

CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX tags_name_idx ON tags(name);

CREATE TABLE posts (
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
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);

CREATE INDEX posts_public_idx ON posts(post_type, status, pinned DESC, published_at DESC);
CREATE INDEX posts_author_idx ON posts(author_id, created_at DESC);
CREATE INDEX posts_category_idx ON posts(category_id, status, published_at DESC);
CREATE INDEX posts_schedule_idx ON posts(status, scheduled_for);
CREATE INDEX posts_active_idx ON posts(deleted_at, created_at DESC);

CREATE TABLE post_numeric_sequence (
  value INTEGER PRIMARY KEY AUTOINCREMENT
);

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

CREATE TABLE post_tags (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id, tag_id)
);

CREATE INDEX post_tags_tag_idx ON post_tags(tag_id, post_id);

CREATE TABLE post_images (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  caption TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (post_id, media_id)
);

CREATE INDEX post_images_post_idx ON post_images(post_id, sort_order, created_at);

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

-- GAME-specific fields retain Steam metadata while PHOTO posts use post_images.
CREATE TABLE game_posts (
  post_id TEXT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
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

-- There is no VIDEO post type. Video media is only available as a GAME trailer.
CREATE TABLE game_trailers (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES game_posts(post_id) ON DELETE CASCADE,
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

CREATE INDEX game_trailers_post_idx ON game_trailers(post_id, sort_order);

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

CREATE TABLE download_links (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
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

CREATE INDEX download_links_post_idx ON download_links(post_id, sort_order);

-- --------------------------------------------------------------------------
-- Independent pages and revision history
-- --------------------------------------------------------------------------

CREATE TABLE pages (
  id TEXT PRIMARY KEY,
  numeric_id INTEGER UNIQUE,
  title TEXT NOT NULL,
  slug TEXT NOT NULL COLLATE NOCASE UNIQUE,
  excerpt TEXT,
  content_html TEXT NOT NULL DEFAULT '',
  content_plain TEXT NOT NULL DEFAULT '',
  cover_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'PUBLISHED', 'PRIVATE', 'TRASH')),
  seo_title TEXT,
  seo_description TEXT,
  seo_keywords TEXT,
  published_at TEXT,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);

CREATE INDEX pages_public_idx ON pages(status, published_at DESC);
CREATE INDEX pages_author_idx ON pages(author_id, created_at DESC);

CREATE TABLE page_numeric_sequence (
  value INTEGER PRIMARY KEY AUTOINCREMENT
);

CREATE TRIGGER pages_assign_numeric_id
AFTER INSERT ON pages
WHEN NEW.numeric_id IS NULL
BEGIN
  INSERT INTO page_numeric_sequence(value) VALUES (NULL);
  UPDATE pages
  SET numeric_id = (SELECT value FROM page_numeric_sequence ORDER BY value DESC LIMIT 1)
  WHERE rowid = NEW.rowid;
END;

CREATE TRIGGER pages_track_numeric_id
AFTER INSERT ON pages
WHEN NEW.numeric_id IS NOT NULL
BEGIN
  INSERT INTO page_numeric_sequence(value)
  SELECT NEW.numeric_id
  WHERE NEW.numeric_id > COALESCE((SELECT MAX(value) FROM page_numeric_sequence), 0);
END;

-- --------------------------------------------------------------------------
-- Discussion and notifications
-- --------------------------------------------------------------------------

CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT,
  author_avatar_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  parent_id TEXT REFERENCES comments(id) ON DELETE CASCADE,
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

CREATE INDEX comments_post_idx ON comments(post_id, status, pinned DESC, created_at ASC);
CREATE INDEX comments_author_idx ON comments(author_id, created_at DESC);
CREATE INDEX comments_parent_idx ON comments(parent_id, created_at ASC);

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

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type = 'SYSTEM'),
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX notifications_inbox_idx ON notifications(user_id, read_at, created_at DESC);

-- --------------------------------------------------------------------------
-- Navigation and visual layout
-- --------------------------------------------------------------------------

CREATE TABLE menus (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL UNIQUE CHECK (location IN ('PRIMARY', 'FOOTER', 'MOBILE', 'EXTRA')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE menu_items (
  id TEXT PRIMARY KEY,
  menu_id TEXT NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES menu_items(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  link_type TEXT NOT NULL DEFAULT 'URL' CHECK (link_type IN ('URL', 'CATEGORY', 'PAGE', 'GROUP')),
  url TEXT,
  category_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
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

CREATE INDEX menu_items_tree_idx ON menu_items(menu_id, parent_id, sort_order);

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

CREATE TABLE layout_blocks (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL DEFAULT 'home',
  block_type TEXT NOT NULL CHECK (
    block_type IN (
      'HERO', 'CATEGORY_SHOWCASE', 'RECENT_POSTS', 'ANNOUNCEMENT',
      'SLIDESHOW', 'CTA', 'CUSTOM_HTML'
    )
  ),
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  config_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(config_json)),
  style_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(style_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX layout_blocks_scope_idx ON layout_blocks(scope, enabled, sort_order);

-- --------------------------------------------------------------------------
-- Site, Cloudflare-aware service, Steam, and mail configuration. R2
-- credentials are intentionally absent: Workers accesses R2 through its binding.
-- --------------------------------------------------------------------------

CREATE TABLE site_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  site_url TEXT NOT NULL DEFAULT 'https://galgame.vip',
  site_name TEXT NOT NULL DEFAULT 'Galgame VIP',
  site_subtitle TEXT NOT NULL DEFAULT 'Galgame 游戏与写真收藏',
  logo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  favicon_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  home_background_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  login_background_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  theme_color TEXT NOT NULL DEFAULT '#7D66BE',
  footer_html TEXT,
  icp TEXT,
  enable_registration INTEGER NOT NULL DEFAULT 0 CHECK (enable_registration IN (0, 1)),
  require_email_verification INTEGER NOT NULL DEFAULT 0 CHECK (require_email_verification IN (0, 1)),
  enable_email_code_login INTEGER NOT NULL DEFAULT 0 CHECK (enable_email_code_login IN (0, 1)),
  enable_comments INTEGER NOT NULL DEFAULT 1 CHECK (enable_comments IN (0, 1)),
  comment_require_login INTEGER NOT NULL DEFAULT 1 CHECK (comment_require_login IN (0, 1)),
  comment_audit_mode TEXT NOT NULL DEFAULT 'AUTO' CHECK (comment_audit_mode IN ('AUTO', 'MANUAL', 'OFF')),
  nsfw_mode TEXT NOT NULL DEFAULT 'BLUR' CHECK (nsfw_mode IN ('BLUR', 'BLOCK', 'OFF')),
  public_page_size INTEGER NOT NULL DEFAULT 15 CHECK (public_page_size BETWEEN 1 AND 100),
  public_pagination_mode TEXT NOT NULL DEFAULT 'LINK' CHECK (public_pagination_mode IN ('LINK', 'LOAD_MORE')),
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  seo_keywords TEXT NOT NULL DEFAULT '',
  steam_login_enabled INTEGER NOT NULL DEFAULT 0 CHECK (steam_login_enabled IN (0, 1)),
  maintenance_mode INTEGER NOT NULL DEFAULT 0 CHECK (maintenance_mode IN (0, 1)),
  maintenance_message TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE r2_media_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  bucket_binding TEXT NOT NULL DEFAULT 'MEDIA_BUCKET',
  public_base_url TEXT,
  upload_prefix TEXT NOT NULL DEFAULT 'uploads/',
  max_upload_bytes INTEGER NOT NULL DEFAULT 52428800 CHECK (max_upload_bytes > 0),
  allowed_mime_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(allowed_mime_json)),
  default_cache_control TEXT NOT NULL DEFAULT 'public, max-age=31536000, immutable',
  serve_mode TEXT NOT NULL DEFAULT 'WORKER' CHECK (serve_mode IN ('WORKER', 'PUBLIC_DOMAIN')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE steam_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  api_key_cipher TEXT,
  api_key_iv TEXT,
  api_key_tag TEXT,
  language TEXT NOT NULL DEFAULT 'schinese',
  country_code TEXT NOT NULL DEFAULT 'CN',
  cache_ttl_seconds INTEGER NOT NULL DEFAULT 86400 CHECK (cache_ttl_seconds > 0),
  page_size INTEGER NOT NULL DEFAULT 9 CHECK (page_size BETWEEN 1 AND 100),
  pagination_mode TEXT NOT NULL DEFAULT 'LINK' CHECK (pagination_mode IN ('LINK', 'LOAD_MORE')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE mail_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  from_name TEXT NOT NULL DEFAULT 'Galgame VIP',
  from_email TEXT NOT NULL DEFAULT '',
  notify_email TEXT NOT NULL DEFAULT '',
  smtp_host TEXT NOT NULL DEFAULT 'smtp.qq.com',
  smtp_port INTEGER NOT NULL DEFAULT 465 CHECK (smtp_port BETWEEN 1 AND 65535),
  smtp_secure INTEGER NOT NULL DEFAULT 1 CHECK (smtp_secure IN (0, 1)),
  smtp_user TEXT NOT NULL DEFAULT '',
  smtp_pass_cipher TEXT,
  smtp_pass_iv TEXT,
  smtp_pass_tag TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Singleton configuration rows are present before the first administrator bootstraps.
INSERT INTO security_policy (id) VALUES (1);
INSERT INTO site_config (id) VALUES (1);
INSERT INTO r2_media_config (id) VALUES (1);
INSERT INTO steam_config (id) VALUES (1);
INSERT INTO mail_config (id) VALUES (1);
