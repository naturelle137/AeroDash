import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { requireAuth } from '../auth/routes'
import type { TokenVerifier } from '../auth/token-verifier'
import { ensureAccount } from '../auth/users'
import { authorize, type Db, type WorkspaceAccess } from '../orgs/access'
import { normalizeProfile } from './profile'
import { audit, currentRecord, insertRecord, listChanges, tombstoneRecord, updateRecord, type ChangeRow, type WriteResult } from './store'

export const MAX_CHANGES_PER_PUSH = 50

const Since = z.object({ since: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0) })
const Push = z.object({
  changes: z
    .array(
      z.object({
        id: z.uuid(),
        /** 0 for a record the device created; otherwise the version the edit was based on. */
        baseVersion: z.number().int().min(0).max(2_000_000_000),
        deleted: z.boolean().optional(),
        profile: z.unknown().optional(),
      }),
    )
    .max(MAX_CHANGES_PER_PUSH),
})

type Result =
  | { id: string; status: 'applied'; version: number }
  | { id: string; status: 'conflict'; rule: string; version: number; deleted: boolean; profile: unknown }
  | { id: string; status: 'rejected'; reason: string }

/**
 * Polling synchronisation of one workspace's aircraft. Writes are optimistic: a change applies only
 * against the version the device last saw. In an organization workspace a mismatch is always
 * resolved for the stored record (organization wins); the device receives that record and keeps it.
 * In a personal workspace the device receives the stored record and merges with its own base.
 */
export function registerSyncRoutes(app: FastifyInstance, db: Db, verifier: TokenVerifier): void {
  const opts = {
    preHandler: [
      requireAuth(verifier),
      async (req: FastifyRequest) => {
        req.userId = (await ensureAccount(db, req.identity!)).user.id
      },
    ],
  }

  app.get<{ Params: { wid: string } }>('/workspaces/:wid/sync', opts, async (req, reply) => {
    if (!(await authorize(db, req, reply, req.params.wid, 'aircraft:read'))) return
    const q = Since.safeParse(req.query)
    if (!q.success) return reply.code(400).send({ error: 'invalid_request' })
    return listChanges(db, req.params.wid, q.data.since)
  })

  app.post<{ Params: { wid: string } }>('/workspaces/:wid/sync', opts, async (req, reply) => {
    const access = await authorize(db, req, reply, req.params.wid, 'aircraft:write')
    if (!access) return
    const body = Push.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' })
    const results: Result[] = []
    for (const change of body.data.changes) {
      try {
        results.push(await applyChange(db, access, req.userId!, change))
      } catch (err) {
        req.log.error({ err }, 'sync change failed')
        results.push({ id: change.id, status: 'rejected', reason: 'server_error' })
      }
    }
    // No cursor: other devices may have written in between, so the device keeps the one from its last pull.
    return { results }
  })
}

async function applyChange(
  db: Db,
  access: WorkspaceAccess,
  userId: string,
  change: { id: string; baseVersion: number; deleted?: boolean | undefined; profile?: unknown },
): Promise<Result> {
  const { workspaceId } = access
  const scope = access.kind
  const reject = async (reason: string): Promise<Result> => {
    await audit(db, workspaceId, userId, change.id, 'rejected', reason, change.baseVersion, null)
    return { id: change.id, status: 'rejected', reason }
  }

  let outcome: WriteResult
  if (change.deleted) {
    if (change.baseVersion === 0) return reject('invalid_change')
    outcome = await tombstoneRecord(db, workspaceId, change.id, change.baseVersion)
  } else {
    // The record is revalidated against the canonical schema on every write, whatever the client claims.
    const claimed = (change.profile as { id?: unknown } | null | undefined)?.id
    const profile = claimed === change.id ? normalizeProfile(change.profile, change.id, workspaceId, scope) : null
    if (!profile) return reject('invalid_profile')
    outcome =
      change.baseVersion === 0
        ? await insertRecord(db, workspaceId, userId, change.id, profile)
        : await updateRecord(db, workspaceId, change.id, change.baseVersion, profile)
  }

  if (outcome.status === 'applied') return { id: change.id, status: 'applied', version: outcome.version }
  if (outcome.status === 'in_use') return reject('aircraft_in_use')
  const current: ChangeRow | null = outcome.current ?? (await currentRecord(db, workspaceId, change.id))
  if (!current) return reject('unknown_record')
  const rule = scope === 'organization' ? 'organization-wins' : 'version-mismatch'
  await audit(db, workspaceId, userId, change.id, 'conflict', rule, change.baseVersion, current.version)
  return { id: change.id, status: 'conflict', rule, version: current.version, deleted: current.deleted, profile: current.profile }
}
