-- Organizations, memberships and workspace-scoped aircraft and flight plans.
-- Access is decided only by memberships; the ownerId text inside imported profiles is never consulted.
CREATE TABLE organizations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role            text NOT NULL CHECK (role IN ('admin', 'fleet_admin', 'member')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX memberships_user_idx ON memberships (user_id);

ALTER TABLE workspaces DROP CONSTRAINT workspaces_kind_check;
ALTER TABLE workspaces ALTER COLUMN owner_user_id DROP NOT NULL;
ALTER TABLE workspaces ADD COLUMN organization_id uuid UNIQUE REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE workspaces ADD CONSTRAINT workspaces_shape CHECK (
  (kind = 'personal' AND owner_user_id IS NOT NULL AND organization_id IS NULL)
  OR (kind = 'organization' AND owner_user_id IS NULL AND organization_id IS NOT NULL)
);

-- An organization always keeps one admin. The organization row is locked first so two concurrent
-- demotions cannot both succeed. Cascades (user erasure, organization removal) are exempt.
CREATE FUNCTION memberships_keep_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF OLD.role = 'admin' AND (TG_OP = 'DELETE' OR NEW.role <> 'admin') THEN
    PERFORM 1 FROM organizations WHERE id = OLD.organization_id FOR NO KEY UPDATE;
    IF NOT EXISTS (
      SELECT 1 FROM memberships
      WHERE organization_id = OLD.organization_id AND role = 'admin' AND user_id <> OLD.user_id
    ) THEN
      RAISE EXCEPTION 'organization needs at least one admin' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER memberships_keep_admin BEFORE UPDATE OR DELETE ON memberships
  FOR EACH ROW EXECUTE FUNCTION memberships_keep_admin();

CREATE TABLE aircraft_profiles (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  profile      jsonb NOT NULL,
  created_by   uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id)
);
CREATE INDEX aircraft_profiles_workspace_idx ON aircraft_profiles (workspace_id);

-- Flight plans belong to one user and one workspace; the aircraft must live in the same workspace.
-- Deleting an aircraft that still has plans is refused (RESTRICT): plans of other members are never removed silently.
CREATE TABLE flight_plans (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  owner_user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  aircraft_id   uuid NOT NULL,
  name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  data          jsonb NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (aircraft_id, workspace_id) REFERENCES aircraft_profiles (id, workspace_id) ON DELETE RESTRICT
);
CREATE INDEX flight_plans_owner_idx ON flight_plans (workspace_id, owner_user_id);
