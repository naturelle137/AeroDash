import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Pool } from 'pg'

export type Db = Pick<Pool, 'query'>
export type Role = 'owner' | 'admin' | 'fleet_admin' | 'member'
export type OrgRole = Exclude<Role, 'owner'>
export const ORG_ROLES: readonly OrgRole[] = ['admin', 'fleet_admin', 'member']

export type Operation = 'aircraft:read' | 'aircraft:write' | 'members:manage' | 'plans:own'

/** The single permission matrix; every route authorises through it. */
const ALLOWED: Record<Operation, readonly Role[]> = {
  'aircraft:read': ['owner', 'admin', 'fleet_admin', 'member'],
  'aircraft:write': ['owner', 'admin', 'fleet_admin'],
  'members:manage': ['admin'],
  'plans:own': ['owner', 'admin', 'fleet_admin', 'member'],
}

export const can = (role: Role, op: Operation): boolean => ALLOWED[op].includes(role)

export interface WorkspaceAccess {
  workspaceId: string
  kind: 'personal' | 'organization'
  organizationId: string | null
  role: Role
}

declare module 'fastify' {
  interface FastifyRequest {
    userId?: string
  }
}

/**
 * The caller's role in a workspace, derived only from ownership and memberships. Null when the
 * workspace does not exist or the caller has no role, so callers cannot tell the two apart.
 */
export async function workspaceAccess(db: Db, userId: string, workspaceId: string): Promise<WorkspaceAccess | null> {
  const { rows } = await db.query<{ kind: 'personal' | 'organization'; organization_id: string | null; owner_user_id: string | null; role: OrgRole | null }>(
    `SELECT w.kind, w.organization_id, w.owner_user_id, m.role
       FROM workspaces w
       LEFT JOIN memberships m ON m.organization_id = w.organization_id AND m.user_id = $1
      WHERE w.id = $2`,
    [userId, workspaceId],
  )
  const row = rows[0]
  if (!row) return null
  const role: Role | null = row.kind === 'personal' ? (row.owner_user_id === userId ? 'owner' : null) : row.role
  return role ? { workspaceId, kind: row.kind, organizationId: row.organization_id, role } : null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

/** 404 for unknown or foreign workspaces (no existence leak), 403 for a member lacking the operation. */
export async function authorize(
  db: Db,
  req: FastifyRequest,
  reply: FastifyReply,
  workspaceId: string,
  op: Operation,
): Promise<WorkspaceAccess | null> {
  const access = isUuid(workspaceId) ? await workspaceAccess(db, req.userId!, workspaceId) : null
  if (!access) {
    await reply.code(404).send({ error: 'not_found' })
    return null
  }
  if (!can(access.role, op)) {
    await reply.code(403).send({ error: 'forbidden' })
    return null
  }
  return access
}
