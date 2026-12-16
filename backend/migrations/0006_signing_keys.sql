-- Public Ed25519 keys with which organization signers authenticate aircraft exchange files.
-- A key is trusted only while its owner is an admin or fleet admin of the organization; removing
-- the membership or demoting the member ends trust without touching this table.
CREATE TABLE signing_keys (
  organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  key_id          text NOT NULL CHECK (key_id ~ '^[0-9a-f]{64}$'),
  public_key      text NOT NULL CHECK (public_key ~ '^[A-Za-z0-9_-]{43}$'),
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, key_id)
);
CREATE INDEX signing_keys_user_idx ON signing_keys (user_id);
