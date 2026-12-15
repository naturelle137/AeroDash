-- Users are identified by the OIDC (issuer, subject) pair; the identity provider stays configuration.
CREATE TABLE users (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer       text NOT NULL,
  subject      text NOT NULL,
  email        text,
  display_name text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (issuer, subject)
);

CREATE TABLE workspaces (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('personal')),
  name          text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- One personal workspace per user, so concurrent first sign-ins cannot create two.
CREATE UNIQUE INDEX workspaces_one_personal_per_user ON workspaces (owner_user_id) WHERE kind = 'personal';
