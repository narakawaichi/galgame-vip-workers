-- Give tags the same optional, independently editable hero background as categories.
ALTER TABLE tags ADD COLUMN background_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS tags_background_media_idx ON tags(background_media_id);
