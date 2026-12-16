-- Share codes: one published snapshot of one aircraft profile per row. Only the SHA-256 of the
-- code is stored; the code itself is shown to the publisher once and cannot be recovered.
CREATE TABLE share_snapshots (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash        bytea NOT NULL UNIQUE CHECK (length(token_hash) = 32),
  publisher_user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  snapshot          jsonb NOT NULL,
  label             text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL,
  revoked_at        timestamptz,
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '30 days')
);
CREATE INDEX share_snapshots_publisher_idx ON share_snapshots (publisher_user_id);
CREATE INDEX share_snapshots_expiry_idx ON share_snapshots (expires_at);
