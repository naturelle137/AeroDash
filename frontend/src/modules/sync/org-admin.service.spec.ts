import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from './auth.store'
import { addMember, changeMemberRole, createOrganization, listMembers, OrgAdminError, removeMember } from './org-admin.service'

let apiCall: ReturnType<typeof vi.fn<(method: string, path: string, body?: unknown) => Promise<{ status: number; data: unknown }>>>

beforeEach(() => {
  setActivePinia(createPinia())
  apiCall = vi.fn<(method: string, path: string, body?: unknown) => Promise<{ status: number; data: unknown }>>()
  useAuthStore().apiCall = apiCall as unknown as ReturnType<typeof useAuthStore>['apiCall']
})

const code = async (p: Promise<unknown>) => ((await p.catch((e: unknown) => e)) as OrgAdminError).code

describe('org-admin.service', () => {
  it('sends the documented requests', async () => {
    apiCall.mockResolvedValue({ status: 200, data: [] })
    await listMembers('w 1')
    expect(apiCall).toHaveBeenLastCalledWith('GET', '/workspaces/w%201/members', undefined)
    apiCall.mockResolvedValue({ status: 201, data: {} })
    await addMember('w', ' a@example.test ', 'fleet_admin')
    expect(apiCall).toHaveBeenLastCalledWith('POST', '/workspaces/w/members', { email: 'a@example.test', role: 'fleet_admin' })
    apiCall.mockResolvedValue({ status: 200, data: {} })
    await changeMemberRole('w', 'u/1', 'member')
    expect(apiCall).toHaveBeenLastCalledWith('PATCH', '/workspaces/w/members/u%2F1', { role: 'member' })
    apiCall.mockResolvedValue({ status: 204, data: null })
    await removeMember('w', 'u')
    expect(apiCall).toHaveBeenLastCalledWith('DELETE', '/workspaces/w/members/u', undefined)
    apiCall.mockResolvedValue({ status: 201, data: { workspace: { id: 'x', kind: 'organization', name: 'N', role: 'admin' } } })
    expect((await createOrganization('  N ')).role).toBe('admin')
    expect(apiCall).toHaveBeenLastCalledWith('POST', '/organizations', { name: 'N' })
  })

  it.each([
    [409, 'last_admin', 'last_admin'],
    [404, 'user_not_found', 'user_not_found'],
    [409, 'already_member', 'already_member'],
    [403, 'forbidden', 'forbidden'],
    [404, 'not_found', 'not_found'],
    [403, undefined, 'forbidden'],
    [400, undefined, 'invalid_request'],
    [500, undefined, 'unavailable'],
    [409, 'something_new', 'unavailable'],
  ])('maps %i %s to %s', async (status, error, expected) => {
    apiCall.mockResolvedValue({ status, data: error ? { error } : null })
    expect(await code(removeMember('w', 'u'))).toBe(expected)
  })

  it('maps a network failure and a malformed list', async () => {
    apiCall.mockRejectedValue(new Error('offline'))
    expect(await code(listMembers('w'))).toBe('unavailable')
    apiCall.mockResolvedValue({ status: 200, data: { not: 'a list' } })
    expect(await code(listMembers('w'))).toBe('unavailable')
  })
})
