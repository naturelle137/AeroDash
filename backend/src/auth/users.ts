import type { Pool } from 'pg'
import type { AuthIdentity } from './token-verifier'

export interface Account {
  user: { id: string; email: string | null; displayName: string | null }
  workspace: { id: string; kind: 'personal'; name: string }
}

/** Creates the user and personal workspace on first sign-in; later calls only refresh last_seen_at. Idempotent under races. */
export async function ensureAccount(pool: Pick<Pool, 'query'>, identity: AuthIdentity): Promise<Account> {
  const user = await pool.query<{ id: string; email: string | null; display_name: string | null }>(
    `INSERT INTO users (issuer, subject, email, display_name)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (issuer, subject) DO UPDATE
       SET last_seen_at = now(),
           email = COALESCE(EXCLUDED.email, users.email),
           display_name = COALESCE(EXCLUDED.display_name, users.display_name)
     RETURNING id, email, display_name`,
    [identity.issuer, identity.subject, identity.email, identity.displayName],
  )
  const u = user.rows[0]!
  await pool.query(
    `INSERT INTO workspaces (owner_user_id, kind, name)
     VALUES ($1, 'personal', 'Personal workspace')
     ON CONFLICT (owner_user_id) WHERE kind = 'personal' DO NOTHING`,
    [u.id],
  )
  const ws = await pool.query<{ id: string; name: string }>(
    `SELECT id, name FROM workspaces WHERE owner_user_id = $1 AND kind = 'personal'`,
    [u.id],
  )
  const w = ws.rows[0]!
  return {
    user: { id: u.id, email: u.email, displayName: u.display_name },
    workspace: { id: w.id, kind: 'personal', name: w.name },
  }
}
