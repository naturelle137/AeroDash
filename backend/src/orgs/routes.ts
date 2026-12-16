import type { FastifyInstance } from 'fastify'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { requireAuth } from '../auth/routes'
import type { TokenVerifier } from '../auth/token-verifier'
import { ensureAccount } from '../auth/users'
import { FlightPlanDataSchema } from '@aerodash/schema/flight-plan'
import { normalizeProfile } from '../sync/profile'
import { currentRecord, tombstoneRecord } from '../sync/store'
import { authorize, isUuid, ORG_ROLES, type Db, type OrgRole } from './access'
import { isStrongEd25519PublicKey } from './ed25519'

const RoleSchema = z.enum(ORG_ROLES as [OrgRole, ...OrgRole[]])
const OrgBody = z.object({ name: z.string().trim().min(1).max(120) })
const MemberBody = z.object({ email: z.string().trim().min(3).max(320), role: RoleSchema })
const RoleBody = z.object({ role: RoleSchema })
const PlanBody = z.object({
  aircraftId: z.uuid(),
  name: z.string().trim().min(1).max(200),
  data: FlightPlanDataSchema,
})

const SigningKeyBody = z.object({ publicKey: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })

/** The SHA-256 of the raw 32-byte key identifies it; null for off-curve, non-canonical or small-order keys. */
function ed25519KeyId(publicKey: string): string | null {
  const bytes = Buffer.from(publicKey, 'base64url')
  if (!isStrongEd25519PublicKey(bytes)) return null
  return createHash('sha256').update(bytes).digest('hex')
}

const PG_CHECK_VIOLATION = '23514'
const PG_FK_VIOLATION = '23503'
const pgCode = (err: unknown): string | undefined => (err as { code?: string } | null)?.code

export function registerOrgRoutes(app: FastifyInstance, db: Db, verifier: TokenVerifier): void {
  const preHandler = [
    requireAuth(verifier),
    async (req: import('fastify').FastifyRequest) => {
      req.userId = (await ensureAccount(db, req.identity!)).user.id
    },
  ]
  const opts = { preHandler }

  app.get('/workspaces', opts, async (req) => {
    const { rows } = await db.query<{ id: string; kind: string; name: string; organization_id: string | null; role: string }>(
      `SELECT w.id, w.kind, w.name, w.organization_id,
              CASE WHEN w.kind = 'personal' THEN 'owner' ELSE m.role END AS role
         FROM workspaces w
         LEFT JOIN memberships m ON m.organization_id = w.organization_id AND m.user_id = $1
        WHERE (w.kind = 'personal' AND w.owner_user_id = $1) OR m.user_id IS NOT NULL
        ORDER BY w.kind, w.name, w.id`,
      [req.userId],
    )
    return rows.map((r) => ({ id: r.id, kind: r.kind, name: r.name, organizationId: r.organization_id, role: r.role }))
  })

  app.post('/organizations', opts, async (req, reply) => {
    const body = OrgBody.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' })
    const { rows } = await db.query<{ organization_id: string; workspace_id: string }>(
      `WITH o AS (INSERT INTO organizations (name) VALUES ($1) RETURNING id),
            m AS (INSERT INTO memberships (organization_id, user_id, role) SELECT id, $2, 'admin' FROM o),
            w AS (INSERT INTO workspaces (kind, organization_id, name) SELECT 'organization', id, $1 FROM o RETURNING id)
       SELECT o.id AS organization_id, w.id AS workspace_id FROM o, w`,
      [body.data.name, req.userId],
    )
    const row = rows[0]!
    return reply.code(201).send({
      organizationId: row.organization_id,
      workspace: { id: row.workspace_id, kind: 'organization', name: body.data.name, organizationId: row.organization_id, role: 'admin' },
    })
  })

  // ─── Members (Admin only) ────────────────────────────────────────────────

  app.get<{ Params: { wid: string } }>('/workspaces/:wid/members', opts, async (req, reply) => {
    const access = await authorize(db, req, reply, req.params.wid, 'members:manage')
    if (!access) return
    const { rows } = await db.query<{ user_id: string; email: string | null; display_name: string | null; role: string }>(
      `SELECT m.user_id, u.email, u.display_name, m.role
         FROM memberships m JOIN users u ON u.id = m.user_id
        WHERE m.organization_id = $1 ORDER BY u.email NULLS LAST, m.user_id`,
      [access.organizationId],
    )
    return rows.map((r) => ({ userId: r.user_id, email: r.email, displayName: r.display_name, role: r.role }))
  })

  app.post<{ Params: { wid: string } }>('/workspaces/:wid/members', opts, async (req, reply) => {
    const access = await authorize(db, req, reply, req.params.wid, 'members:manage')
    if (!access) return
    const body = MemberBody.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' })
    const found = await db.query<{ id: string }>('SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 2', [body.data.email])
    if (found.rows.length === 0) return reply.code(404).send({ error: 'user_not_found' })
    if (found.rows.length > 1) return reply.code(409).send({ error: 'ambiguous_user' })
    const userId = found.rows[0]!.id
    const ins = await db.query(
      `INSERT INTO memberships (organization_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [access.organizationId, userId, body.data.role],
    )
    if (ins.rowCount === 0) return reply.code(409).send({ error: 'already_member' })
    return reply.code(201).send({ userId, role: body.data.role })
  })

  app.patch<{ Params: { wid: string; uid: string } }>('/workspaces/:wid/members/:uid', opts, async (req, reply) => {
    const access = await authorize(db, req, reply, req.params.wid, 'members:manage')
    if (!access) return
    const body = RoleBody.safeParse(req.body)
    if (!body.success || !isUuid(req.params.uid)) return reply.code(400).send({ error: 'invalid_request' })
    try {
      const res = await db.query('UPDATE memberships SET role = $3 WHERE organization_id = $1 AND user_id = $2', [
        access.organizationId,
        req.params.uid,
        body.data.role,
      ])
      if (res.rowCount === 0) return reply.code(404).send({ error: 'not_found' })
      return { userId: req.params.uid, role: body.data.role }
    } catch (err) {
      if (pgCode(err) === PG_CHECK_VIOLATION) return reply.code(409).send({ error: 'last_admin' })
      throw err
    }
  })

  app.delete<{ Params: { wid: string; uid: string } }>('/workspaces/:wid/members/:uid', opts, async (req, reply) => {
    const access = await authorize(db, req, reply, req.params.wid, 'members:manage')
    if (!access) return
    if (!isUuid(req.params.uid)) return reply.code(404).send({ error: 'not_found' })
    try {
      const res = await db.query('DELETE FROM memberships WHERE organization_id = $1 AND user_id = $2', [
        access.organizationId,
        req.params.uid,
      ])
      if (res.rowCount === 0) return reply.code(404).send({ error: 'not_found' })
      return reply.code(204).send()
    } catch (err) {
      if (pgCode(err) === PG_CHECK_VIOLATION) return reply.code(409).send({ error: 'last_admin' })
      throw err
    }
  })

  // ─── Signing keys (trust anchor of signed exchange files) ────────────────

  app.get<{ Params: { wid: string } }>('/workspaces/:wid/signing-keys', opts, async (req, reply) => {
    const access = await authorize(db, req, reply, req.params.wid, 'aircraft:read')
    if (!access) return
    if (!access.organizationId) return []
    const { rows } = await db.query<{ key_id: string; public_key: string; user_id: string; email: string | null; display_name: string | null; role: string }>(
      `SELECT k.key_id, k.public_key, k.user_id, u.email, u.display_name, m.role
         FROM signing_keys k
         JOIN memberships m ON m.organization_id = k.organization_id AND m.user_id = k.user_id
         JOIN users u ON u.id = k.user_id
        WHERE k.organization_id = $1 AND m.role IN ('admin', 'fleet_admin')
        ORDER BY k.created_at, k.key_id`,
      [access.organizationId],
    )
    return rows.map((r) => ({
      keyId: r.key_id,
      publicKey: r.public_key,
      signer: r.display_name ?? r.email ?? r.user_id,
      role: r.role,
    }))
  })

  app.post<{ Params: { wid: string } }>('/workspaces/:wid/signing-keys', opts, async (req, reply) => {
    const access = await authorize(db, req, reply, req.params.wid, 'aircraft:write')
    if (!access) return
    if (!access.organizationId) return reply.code(404).send({ error: 'not_found' })
    const body = SigningKeyBody.safeParse(req.body)
    const keyId = body.success ? ed25519KeyId(body.data.publicKey) : null
    if (!body.success || !keyId) return reply.code(400).send({ error: 'invalid_request' })
    const ins = await db.query(
      `INSERT INTO signing_keys (organization_id, user_id, key_id, public_key) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
      [access.organizationId, req.userId, keyId, body.data.publicKey],
    )
    if (ins.rowCount === 0) return reply.code(409).send({ error: 'key_exists' })
    return reply.code(201).send({ keyId, publicKey: body.data.publicKey })
  })

  /** A signer withdraws their own key; an admin may withdraw any key of the organization. */
  app.delete<{ Params: { wid: string; keyId: string } }>('/workspaces/:wid/signing-keys/:keyId', opts, async (req, reply) => {
    const access = await authorize(db, req, reply, req.params.wid, 'aircraft:write')
    if (!access?.organizationId) return
    if (!/^[0-9a-f]{64}$/.test(req.params.keyId)) return reply.code(404).send({ error: 'not_found' })
    const res = await db.query(
      `DELETE FROM signing_keys WHERE organization_id = $1 AND key_id = $2 AND ($3 OR user_id = $4)`,
      [access.organizationId, req.params.keyId, access.role === 'admin', req.userId],
    )
    return res.rowCount === 0 ? reply.code(404).send({ error: 'not_found' }) : reply.code(204).send()
  })

  // ─── Aircraft ────────────────────────────────────────────────────────────

  const parseProfile = (body: unknown, id: string, workspaceId: string) => normalizeProfile(body, id, workspaceId, 'rest')
  const invalidProfile = { error: 'invalid_profile' }

  app.get<{ Params: { wid: string } }>('/workspaces/:wid/aircraft', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'aircraft:read'))) return
    const { rows } = await db.query<{ profile: unknown }>(
      'SELECT profile FROM aircraft_profiles WHERE workspace_id = $1 AND deleted_at IS NULL ORDER BY created_at, id',
      [req.params.wid],
    )
    return rows.map((r) => r.profile)
  })

  app.get<{ Params: { wid: string; id: string } }>('/workspaces/:wid/aircraft/:id', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'aircraft:read'))) return
    const { rows } = isUuid(req.params.id)
      ? await db.query<{ profile: unknown }>('SELECT profile FROM aircraft_profiles WHERE id = $1 AND workspace_id = $2 AND deleted_at IS NULL', [req.params.id, req.params.wid])
      : { rows: [] }
    return rows[0] ? rows[0].profile : reply.code(404).send({ error: 'not_found' })
  })

  app.post<{ Params: { wid: string } }>('/workspaces/:wid/aircraft', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'aircraft:write'))) return
    const id = randomUUID()
    const profile = parseProfile(req.body, id, req.params.wid)
    if (!profile) return reply.code(422).send(invalidProfile)
    await db.query('INSERT INTO aircraft_profiles (id, workspace_id, profile, created_by) VALUES ($1, $2, $3, $4)', [
      id,
      req.params.wid,
      JSON.stringify(profile),
      req.userId,
    ])
    return reply.code(201).send(profile)
  })

  app.put<{ Params: { wid: string; id: string } }>('/workspaces/:wid/aircraft/:id', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'aircraft:write'))) return
    if (!isUuid(req.params.id)) return reply.code(404).send({ error: 'not_found' })
    const profile = parseProfile(req.body, req.params.id, req.params.wid)
    if (!profile) return reply.code(422).send(invalidProfile)
    const res = await db.query(
      `UPDATE aircraft_profiles
          SET profile = $3, version = version + 1, updated_at = now(), change_seq = nextval('sync_change_seq')
        WHERE id = $1 AND workspace_id = $2 AND deleted_at IS NULL`,
      [req.params.id, req.params.wid, JSON.stringify(profile)],
    )
    if (res.rowCount === 0) return reply.code(404).send({ error: 'not_found' })
    return reply.type('application/json').send(profile)
  })

  app.delete<{ Params: { wid: string; id: string } }>('/workspaces/:wid/aircraft/:id', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'aircraft:write'))) return
    if (!isUuid(req.params.id)) return reply.code(404).send({ error: 'not_found' })
    const current = await currentRecord(db, req.params.wid, req.params.id)
    if (!current || current.deleted) return reply.code(404).send({ error: 'not_found' })
    const res = await tombstoneRecord(db, req.params.wid, req.params.id, null)
    if (res.status === 'in_use') return reply.code(409).send({ error: 'aircraft_in_use' })
    return res.status === 'applied' ? reply.code(204).send() : reply.code(404).send({ error: 'not_found' })
  })

  // ─── Flight plans: always the caller's own ───────────────────────────────

  /** A deleted aircraft stays as a tombstone row, so the foreign key alone no longer proves it exists. */
  async function aircraftIsLive(workspaceId: string, aircraftId: string): Promise<boolean> {
    const { rows } = await db.query('SELECT 1 FROM aircraft_profiles WHERE id = $1 AND workspace_id = $2 AND deleted_at IS NULL', [aircraftId, workspaceId])
    return rows.length > 0
  }

  const planCols = 'id, aircraft_id, name, data, created_at, updated_at'
  const planOut = (r: { id: string; aircraft_id: string; name: string; data: unknown; created_at: Date; updated_at: Date }) => ({
    id: r.id,
    aircraftId: r.aircraft_id,
    name: r.name,
    data: r.data,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  })
  type PlanRow = Parameters<typeof planOut>[0]

  app.get<{ Params: { wid: string } }>('/workspaces/:wid/flight-plans', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'plans:own'))) return
    const { rows } = await db.query<PlanRow>(
      `SELECT ${planCols} FROM flight_plans WHERE workspace_id = $1 AND owner_user_id = $2 ORDER BY created_at, id`,
      [req.params.wid, req.userId],
    )
    return rows.map(planOut)
  })

  app.get<{ Params: { wid: string; id: string } }>('/workspaces/:wid/flight-plans/:id', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'plans:own'))) return
    const { rows } = isUuid(req.params.id)
      ? await db.query<PlanRow>(
          `SELECT ${planCols} FROM flight_plans WHERE id = $1 AND workspace_id = $2 AND owner_user_id = $3`,
          [req.params.id, req.params.wid, req.userId],
        )
      : { rows: [] as PlanRow[] }
    return rows[0] ? planOut(rows[0]) : reply.code(404).send({ error: 'not_found' })
  })

  app.post<{ Params: { wid: string } }>('/workspaces/:wid/flight-plans', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'plans:own'))) return
    const body = PlanBody.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' })
    if (!(await aircraftIsLive(req.params.wid, body.data.aircraftId))) return reply.code(422).send({ error: 'unknown_aircraft' })
    try {
      const { rows } = await db.query<PlanRow>(
        `INSERT INTO flight_plans (workspace_id, owner_user_id, aircraft_id, name, data)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${planCols}`,
        [req.params.wid, req.userId, body.data.aircraftId, body.data.name, JSON.stringify(body.data.data)],
      )
      return reply.code(201).send(planOut(rows[0]!))
    } catch (err) {
      // The composite key ties the plan to an aircraft of the same workspace.
      if (pgCode(err) === PG_FK_VIOLATION) return reply.code(422).send({ error: 'unknown_aircraft' })
      throw err
    }
  })

  app.put<{ Params: { wid: string; id: string } }>('/workspaces/:wid/flight-plans/:id', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'plans:own'))) return
    const body = PlanBody.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' })
    if (!isUuid(req.params.id)) return reply.code(404).send({ error: 'not_found' })
    if (!(await aircraftIsLive(req.params.wid, body.data.aircraftId))) return reply.code(422).send({ error: 'unknown_aircraft' })
    try {
      const { rows } = await db.query<PlanRow>(
        `UPDATE flight_plans SET aircraft_id = $4, name = $5, data = $6, updated_at = now()
          WHERE id = $1 AND workspace_id = $2 AND owner_user_id = $3 RETURNING ${planCols}`,
        [req.params.id, req.params.wid, req.userId, body.data.aircraftId, body.data.name, JSON.stringify(body.data.data)],
      )
      return rows[0] ? planOut(rows[0]) : reply.code(404).send({ error: 'not_found' })
    } catch (err) {
      if (pgCode(err) === PG_FK_VIOLATION) return reply.code(422).send({ error: 'unknown_aircraft' })
      throw err
    }
  })

  app.delete<{ Params: { wid: string; id: string } }>('/workspaces/:wid/flight-plans/:id', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'plans:own'))) return
    if (!isUuid(req.params.id)) return reply.code(404).send({ error: 'not_found' })
    const res = await db.query('DELETE FROM flight_plans WHERE id = $1 AND workspace_id = $2 AND owner_user_id = $3', [
      req.params.id,
      req.params.wid,
      req.userId,
    ])
    return res.rowCount === 0 ? reply.code(404).send({ error: 'not_found' }) : reply.code(204).send()
  })
}
