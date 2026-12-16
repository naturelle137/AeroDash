import type { Db } from '../orgs/access'

export interface ChangeRow {
  id: string
  version: number
  deleted: boolean
  profile: unknown
}

type Row = { id: string; version: number; deleted_at: Date | null; profile: unknown }
const toChange = (r: Row): ChangeRow => ({ id: r.id, version: r.version, deleted: r.deleted_at !== null, profile: r.deleted_at ? null : r.profile })

export const PAGE_SIZE = 500

/** Changes after the cursor in cursor order, including tombstones. */
export async function listChanges(db: Db, workspaceId: string, since: number) {
  const { rows } = await db.query<Row & { change_seq: string }>(
    `SELECT id, version, deleted_at, profile, change_seq FROM aircraft_profiles
      WHERE workspace_id = $1 AND change_seq > $2 ORDER BY change_seq LIMIT ${PAGE_SIZE + 1}`,
    [workspaceId, since],
  )
  const page = rows.slice(0, PAGE_SIZE)
  const last = page[page.length - 1]
  return {
    // Tombstones keep their position, so a device that was offline for weeks still sees the deletion.
    cursor: last ? Number(last.change_seq) : since,
    hasMore: rows.length > PAGE_SIZE,
    records: page.map(toChange),
  }
}

export async function currentRecord(db: Db, workspaceId: string, id: string): Promise<ChangeRow | null> {
  const { rows } = await db.query<Row>('SELECT id, version, deleted_at, profile FROM aircraft_profiles WHERE id = $1 AND workspace_id = $2', [id, workspaceId])
  return rows[0] ? toChange(rows[0]) : null
}

export type WriteResult =
  | { status: 'applied'; version: number }
  | { status: 'conflict'; current: ChangeRow | null }
  | { status: 'in_use' }

/** Inserts a record that does not exist yet; an existing row (also a tombstone) is a conflict. */
export async function insertRecord(db: Db, workspaceId: string, userId: string, id: string, profile: unknown): Promise<WriteResult> {
  const res = await db.query<{ version: number }>(
    `INSERT INTO aircraft_profiles (id, workspace_id, profile, created_by) VALUES ($1, $2, $3, $4)
     ON CONFLICT (id, workspace_id) DO NOTHING RETURNING version`,
    [id, workspaceId, JSON.stringify(profile), userId],
  )
  if (res.rows[0]) return { status: 'applied', version: res.rows[0].version }
  return { status: 'conflict', current: await currentRecord(db, workspaceId, id) }
}

/** Optimistic update: only succeeds against the version the writer last saw. Revives a tombstone. */
export async function updateRecord(db: Db, workspaceId: string, id: string, baseVersion: number, profile: unknown): Promise<WriteResult> {
  const res = await db.query<{ version: number }>(
    `UPDATE aircraft_profiles
        SET profile = $3, version = version + 1, deleted_at = NULL, updated_at = now(), change_seq = nextval('sync_change_seq')
      WHERE id = $1 AND workspace_id = $2 AND version = $4 RETURNING version`,
    [id, workspaceId, JSON.stringify(profile), baseVersion],
  )
  if (res.rows[0]) return { status: 'applied', version: res.rows[0].version }
  return { status: 'conflict', current: await currentRecord(db, workspaceId, id) }
}

/**
 * Turns a live record into a tombstone. Refused while flight plans still reference it, because
 * plans of other members must never disappear silently. Deleting a tombstone again is a no-op.
 * With no `baseVersion` the caller deletes unconditionally (the REST route).
 */
export async function tombstoneRecord(db: Db, workspaceId: string, id: string, baseVersion: number | null): Promise<WriteResult> {
  const res = await db.query<{ version: number }>(
    `UPDATE aircraft_profiles
        SET profile = '{}'::jsonb, version = version + 1, deleted_at = now(), updated_at = now(), change_seq = nextval('sync_change_seq')
      WHERE id = $1 AND workspace_id = $2 AND deleted_at IS NULL AND ($3::int IS NULL OR version = $3)
        AND NOT EXISTS (SELECT 1 FROM flight_plans f WHERE f.aircraft_id = $1 AND f.workspace_id = $2)
      RETURNING version`,
    [id, workspaceId, baseVersion],
  )
  if (res.rows[0]) return { status: 'applied', version: res.rows[0].version }
  const current = await currentRecord(db, workspaceId, id)
  if (current && !current.deleted && (baseVersion === null || current.version === baseVersion)) return { status: 'in_use' }
  if (current?.deleted) return { status: 'applied', version: current.version }
  return { status: 'conflict', current }
}

export async function audit(
  db: Db,
  workspaceId: string,
  userId: string,
  recordId: string,
  outcome: 'conflict' | 'rejected',
  rule: string,
  baseVersion: number,
  serverVersion: number | null,
): Promise<void> {
  await db.query(
    `INSERT INTO sync_audit (workspace_id, record_id, user_id, outcome, rule, base_version, server_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [workspaceId, recordId, userId, outcome, rule, baseVersion, serverVersion],
  )
}
