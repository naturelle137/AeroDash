-- Per-record versions, deletion markers and a change cursor for polling synchronisation.
-- A deleted aircraft stays as a tombstone (profile emptied) so other devices learn of the deletion.
CREATE SEQUENCE sync_change_seq;

ALTER TABLE aircraft_profiles
  ADD COLUMN version    integer NOT NULL DEFAULT 1,
  ADD COLUMN deleted_at timestamptz,
  ADD COLUMN change_seq bigint  NOT NULL DEFAULT nextval('sync_change_seq');

-- A record id only needs to be unique within its workspace: the same exchange file may be imported by two users.
ALTER TABLE aircraft_profiles DROP CONSTRAINT aircraft_profiles_pkey;
CREATE INDEX aircraft_profiles_changes_idx ON aircraft_profiles (workspace_id, change_seq);

-- One row per conflict or rejection, so an overruled or refused change can be reconstructed.
CREATE TABLE sync_audit (
  id             bigserial PRIMARY KEY,
  workspace_id   uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  record_id      uuid NOT NULL,
  user_id        uuid REFERENCES users (id) ON DELETE SET NULL,
  outcome        text NOT NULL CHECK (outcome IN ('conflict', 'rejected')),
  rule           text NOT NULL,
  base_version   integer NOT NULL,
  server_version integer,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sync_audit_workspace_idx ON sync_audit (workspace_id, created_at);
