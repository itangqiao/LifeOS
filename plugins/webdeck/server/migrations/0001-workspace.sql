-- Apply once by the operator/migration owner to a dedicated webdeck database.
-- webdeck_runtime must be a pre-created restricted LOGIN role. Never use Worker credentials.
BEGIN;
CREATE SCHEMA webdeck AUTHORIZATION CURRENT_USER;
REVOKE ALL ON SCHEMA webdeck FROM PUBLIC;
GRANT USAGE ON SCHEMA webdeck TO webdeck_runtime;
CREATE TABLE webdeck.workspace (
 owner_id uuid PRIMARY KEY,
 revision bigint NOT NULL DEFAULT 0 CHECK(revision BETWEEN 0 AND 9007199254740990)
);
CREATE TABLE webdeck.board (
 owner_id uuid NOT NULL REFERENCES webdeck.workspace(owner_id) ON DELETE CASCADE,
 id uuid NOT NULL, name text NOT NULL CHECK(length(name) BETWEEN 1 AND 160),
 position integer NOT NULL CHECK(position BETWEEN 0 AND 1000000),
 PRIMARY KEY(owner_id,id)
);
CREATE TABLE webdeck.folder (
 owner_id uuid NOT NULL, board_id uuid NOT NULL, id uuid NOT NULL, parent_id uuid,
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 160), position integer NOT NULL CHECK(position BETWEEN 0 AND 1000000),
 PRIMARY KEY(owner_id,id), UNIQUE(owner_id,board_id,id),
 FOREIGN KEY(owner_id,board_id) REFERENCES webdeck.board(owner_id,id) ON DELETE CASCADE,
 FOREIGN KEY(owner_id,board_id,parent_id) REFERENCES webdeck.folder(owner_id,board_id,id) DEFERRABLE INITIALLY DEFERRED,
 CHECK(parent_id IS DISTINCT FROM id)
);
CREATE TABLE webdeck.bookmark (
 owner_id uuid NOT NULL, board_id uuid NOT NULL, id uuid NOT NULL, folder_id uuid,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 160), url text NOT NULL CHECK(length(url) BETWEEN 1 AND 2048),
 position integer NOT NULL CHECK(position BETWEEN 0 AND 1000000),
 PRIMARY KEY(owner_id,id),
 FOREIGN KEY(owner_id,board_id) REFERENCES webdeck.board(owner_id,id) ON DELETE CASCADE,
 FOREIGN KEY(owner_id,board_id,folder_id) REFERENCES webdeck.folder(owner_id,board_id,id) DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE webdeck.receipt (
 owner_id uuid NOT NULL REFERENCES webdeck.workspace(owner_id) ON DELETE CASCADE,
 operation_id uuid NOT NULL, digest text NOT NULL CHECK(digest ~ '^[0-9a-f]{64}$'),
 revision bigint NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740990),
 PRIMARY KEY(owner_id,operation_id)
);
ALTER TABLE webdeck.workspace ENABLE ROW LEVEL SECURITY;
ALTER TABLE webdeck.board ENABLE ROW LEVEL SECURITY;
ALTER TABLE webdeck.folder ENABLE ROW LEVEL SECURITY;
ALTER TABLE webdeck.bookmark ENABLE ROW LEVEL SECURITY;
ALTER TABLE webdeck.receipt ENABLE ROW LEVEL SECURITY;
CREATE POLICY workspace_owner ON webdeck.workspace TO webdeck_runtime USING(owner_id = nullif(current_setting('webdeck.owner_id',true),'')::uuid) WITH CHECK(owner_id = nullif(current_setting('webdeck.owner_id',true),'')::uuid);
CREATE POLICY board_owner ON webdeck.board TO webdeck_runtime USING(owner_id = nullif(current_setting('webdeck.owner_id',true),'')::uuid) WITH CHECK(owner_id = nullif(current_setting('webdeck.owner_id',true),'')::uuid);
CREATE POLICY folder_owner ON webdeck.folder TO webdeck_runtime USING(owner_id = nullif(current_setting('webdeck.owner_id',true),'')::uuid) WITH CHECK(owner_id = nullif(current_setting('webdeck.owner_id',true),'')::uuid);
CREATE POLICY bookmark_owner ON webdeck.bookmark TO webdeck_runtime USING(owner_id = nullif(current_setting('webdeck.owner_id',true),'')::uuid) WITH CHECK(owner_id = nullif(current_setting('webdeck.owner_id',true),'')::uuid);
CREATE POLICY receipt_owner ON webdeck.receipt TO webdeck_runtime USING(owner_id = nullif(current_setting('webdeck.owner_id',true),'')::uuid) WITH CHECK(owner_id = nullif(current_setting('webdeck.owner_id',true),'')::uuid);
GRANT SELECT, UPDATE(revision) ON webdeck.workspace TO webdeck_runtime;
GRANT SELECT, INSERT, DELETE ON webdeck.board,webdeck.folder,webdeck.bookmark TO webdeck_runtime;
GRANT SELECT, INSERT ON webdeck.receipt TO webdeck_runtime;
COMMIT;
