-- Additive migration; existing cards retain responsive default dimensions.
BEGIN;
ALTER TABLE webdeck.folder ADD COLUMN width integer CHECK(width BETWEEN 1 AND 4), ADD COLUMN height integer CHECK(height BETWEEN 1 AND 3);
ALTER TABLE webdeck.bookmark ADD COLUMN width integer CHECK(width BETWEEN 1 AND 4), ADD COLUMN height integer CHECK(height BETWEEN 1 AND 3);
COMMIT;
