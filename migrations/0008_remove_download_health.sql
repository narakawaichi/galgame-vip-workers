-- User reports are the only resource-validity signal in the Workers build.
-- Remove the unused automatic-check metadata introduced before that decision.
DROP INDEX IF EXISTS download_links_health_idx;
ALTER TABLE download_links DROP COLUMN health;
ALTER TABLE download_links DROP COLUMN last_checked_at;
ALTER TABLE download_links DROP COLUMN last_check_error;
