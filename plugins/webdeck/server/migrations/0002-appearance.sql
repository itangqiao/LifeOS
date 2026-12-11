-- Additive migration; apply after 0001, preserving all existing rows and revisions.
BEGIN;
ALTER TABLE webdeck.board ADD COLUMN wallpaper text CHECK(wallpaper IS NULL OR length(wallpaper)<=682700);
ALTER TABLE webdeck.bookmark ADD COLUMN icon text CHECK(icon IS NULL OR length(icon)<=65568);
COMMIT;
