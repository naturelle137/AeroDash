import { useAuthStore } from './auth.store'
import type { WorkspaceRole, WorkspaceSummary } from './workspace.store'

export type OrgRole = Exclude<WorkspaceRole, 'owner'>
export const ORG_ROLES: readonly OrgRole[] = ['admin', 'fleet_admin', 'member']

export interface OrgMember {
  userId: string
  email: string | null
  displayName: string | null
  role: OrgRole
}

export class OrgAdminError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'OrgAdminError'
  }
}

const MESSAGES: Record<string, string> = {
  last_admin: 'An organization needs at least one Admin. Nothing was changed.',
  user_not_found: 'No signed-up user has that email address. Ask them to sign in to AeroDash once, then try again.',
  ambiguous_user: 'More than one account has that email address. Nothing was added.',
  already_member: 'That person is already a member of this organization.',
  invalid_request: 'The entry is not valid. Check it and try again.',
  forbidden: 'Only an Admin of this organization can do that. Nothing was changed.',
  not_found: 'The organization or member no longer exists. The list was not changed.',
  unavailable: 'The server is not reachable. Nothing was changed.',
}

function failure(status: number, data: unknown): OrgAdminError {
  const raw = (data as { error?: unknown } | null)?.error
  const code =
    typeof raw === 'string' && raw in MESSAGES
      ? raw
      : status === 403
        ? 'forbidden'
        : status === 404
          ? 'not_found'
          : status === 400
            ? 'invalid_request'
            : 'unavailable'
  // The API answers 403/404 with its own codes for roles; the app words them the same way.
  return new OrgAdminError(code, MESSAGES[code]!)
}

async function call(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
  try {
    return await useAuthStore().apiCall(method, path, body)
  } catch {
    throw new OrgAdminError('unavailable', MESSAGES['unavailable']!)
  }
}

const members = (workspaceId: string) => `/workspaces/${encodeURIComponent(workspaceId)}/members`

/** The creator becomes Admin; the server answers with the new workspace. */
export async function createOrganization(name: string): Promise<WorkspaceSummary> {
  const { status, data } = await call('POST', '/organizations', { name: name.trim() })
  if (status !== 201) throw failure(status, data)
  return (data as { workspace: WorkspaceSummary }).workspace
}

export async function listMembers(workspaceId: string): Promise<OrgMember[]> {
  const { status, data } = await call('GET', members(workspaceId))
  if (status !== 200 || !Array.isArray(data)) throw failure(status, data)
  return data as OrgMember[]
}

export async function addMember(workspaceId: string, email: string, role: OrgRole): Promise<void> {
  const { status, data } = await call('POST', members(workspaceId), { email: email.trim(), role })
  if (status !== 201) throw failure(status, data)
}

export async function changeMemberRole(workspaceId: string, userId: string, role: OrgRole): Promise<void> {
  const { status, data } = await call('PATCH', `${members(workspaceId)}/${encodeURIComponent(userId)}`, { role })
  if (status !== 200) throw failure(status, data)
}

export async function removeMember(workspaceId: string, userId: string): Promise<void> {
  const { status, data } = await call('DELETE', `${members(workspaceId)}/${encodeURIComponent(userId)}`)
  if (status !== 204) throw failure(status, data)
}
