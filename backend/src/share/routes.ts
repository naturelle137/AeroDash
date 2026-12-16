import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { AircraftProfileSchema, minimiseForShare, SHARE_TTL_DEFAULT_DAYS, SHARE_TTL_MAX_DAYS } from '@aerodash/schema'
import { requireAuth } from '../auth/routes'
import type { TokenVerifier } from '../auth/token-verifier'
import { ensureAccount } from '../auth/users'
import { isUuid, type Db } from '../orgs/access'
import { formatShareCode, generateShareCode, hashShareCode, normaliseShareCode } from './code'

/** Active (not expired, not revoked) codes one account may hold, so publishing cannot fill the table. */
export const MAX_ACTIVE_SHARES = 20
/** Revoked and expired snapshots are removed this long after they lapse; the owner list and the "expired" answer need that short window. */
const PURGE_GRACE = '1 hour'

const PublishBody = z.object({
  profile: z.unknown(),
  ttlDays: z.number().int().min(1).max(SHARE_TTL_MAX_DAYS).default(SHARE_TTL_DEFAULT_DAYS),
})
const RedeemBody = z.object({ code: z.string().min(1).max(64) })

export interface ShareOptions {
  /** Code lookups per minute and client address: the guessing limit. */
  redeemRateLimitMax: number
}

/** Deletes lapsed snapshots; the server runs it hourly so none outlives the 24-hour retention in ADR-017. */
export async function purgeShares(db: Db): Promise<number> {
  const res = await db.query(
    `DELETE FROM share_snapshots
      WHERE expires_at < now() - interval '${PURGE_GRACE}' OR revoked_at < now() - interval '${PURGE_GRACE}'`,
  )
  return res.rowCount ?? 0
}

type Row = { id: string; label: string; created_at: Date; expires_at: Date; revoked_at: Date | null }
const statusOf = (r: Row, now = Date.now()) => (r.revoked_at ? 'revoked' : r.expires_at.getTime() <= now ? 'expired' : 'active')

export function registerShareRoutes(app: FastifyInstance, db: Db, verifier: TokenVerifier, { redeemRateLimitMax }: ShareOptions): void {
  const preHandler = [
    requireAuth(verifier),
    async (req: FastifyRequest) => {
      req.userId = (await ensureAccount(db, req.identity!)).user.id
    },
  ]
  const opts = { preHandler }

  app.post('/share-codes', opts, async (req, reply) => {
    const body = PublishBody.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' })
    const parsed = AircraftProfileSchema.safeParse(body.data.profile)
    if (!parsed.success) return reply.code(422).send({ error: 'invalid_profile' })
    const snapshot = minimiseForShare(parsed.data)
    const code = generateShareCode()
    const label = `${snapshot.registration} — ${snapshot.manufacturer} ${snapshot.model}`.slice(0, 200)
    const { rows } = await db.query<Row>(
      `INSERT INTO share_snapshots (token_hash, publisher_user_id, snapshot, label, expires_at)
       SELECT $1, $2, $3, $4, now() + make_interval(days => $5::int)
        WHERE (SELECT count(*) FROM share_snapshots
                WHERE publisher_user_id = $2 AND revoked_at IS NULL AND expires_at > now()) < ${MAX_ACTIVE_SHARES}
       RETURNING id, label, created_at, expires_at, revoked_at`,
      [hashShareCode(code), req.userId, JSON.stringify(snapshot), label, body.data.ttlDays],
    )
    const row = rows[0]
    if (!row) return reply.code(429).send({ error: 'too_many_share_codes' })
    return reply.code(201).send({
      id: row.id,
      code: formatShareCode(code),
      expiresAt: row.expires_at,
      profile: snapshot,
    })
  })

  app.get('/share-codes', opts, async (req) => {
    const { rows } = await db.query<Row>(
      'SELECT id, label, created_at, expires_at, revoked_at FROM share_snapshots WHERE publisher_user_id = $1 ORDER BY created_at DESC, id',
      [req.userId],
    )
    return rows.map((r) => ({ id: r.id, label: r.label, createdAt: r.created_at, expiresAt: r.expires_at, status: statusOf(r) }))
  })

  app.delete<{ Params: { id: string } }>('/share-codes/:id', opts, async (req, reply) => {
    if (!isUuid(req.params.id)) return reply.code(404).send({ error: 'not_found' })
    const res = await db.query(
      'UPDATE share_snapshots SET revoked_at = COALESCE(revoked_at, now()) WHERE id = $1 AND publisher_user_id = $2',
      [req.params.id, req.userId],
    )
    return res.rowCount === 0 ? reply.code(404).send({ error: 'not_found' }) : reply.code(204).send()
  })

  // POST, not GET: the code stays out of URLs, access logs and browser history.
  app.post('/share-codes/redeem', { ...opts, config: { rateLimit: { max: redeemRateLimitMax, timeWindow: '1 minute' } } }, async (req, reply) => {
    const body = RedeemBody.safeParse(req.body)
    const canonical = body.success ? normaliseShareCode(body.data.code) : null
    if (!canonical) return reply.code(400).send({ error: 'invalid_code' })
    const { rows } = await db.query<Row & { snapshot: unknown }>(
      'SELECT id, label, created_at, expires_at, revoked_at, snapshot FROM share_snapshots WHERE token_hash = $1',
      [hashShareCode(canonical)],
    )
    const row = rows[0]
    if (!row) return reply.code(404).send({ error: 'unknown_code' })
    const status = statusOf(row)
    if (status !== 'active') return reply.code(410).send({ error: status })
    // The stored snapshot is revalidated and minimised again: nothing read back from storage is trusted.
    const parsed = AircraftProfileSchema.safeParse(row.snapshot)
    if (!parsed.success) return reply.code(422).send({ error: 'invalid_payload' })
    return { profile: minimiseForShare(parsed.data) }
  })
}
