import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from './auth.store'
import OrganizationPanel from './OrganizationPanel.vue'
import { useWorkspaceStore, type WorkspaceRole, type WorkspaceSummary } from './workspace.store'

const ME = '00000000-0000-4000-8000-000000000001'
const OTHER = '00000000-0000-4000-8000-000000000002'
const ORG_ID = 'ws-org'

type Member = { userId: string; email: string | null; displayName: string | null; role: string }
type Call = { method: string; path: string; body?: unknown }

/** Server double: members of one organization with the last-Admin rule and the error codes of the API. */
function setup(role: WorkspaceRole = 'admin', opts: { failWith?: { status: number; error: string } | 'network' } = {}) {
  vi.stubEnv('VITE_SYNC_API_URL', 'https://sync.example.test')
  vi.stubEnv('VITE_OIDC_ISSUER', 'https://idp.example.test/realm')
  vi.stubEnv('VITE_OIDC_CLIENT_ID', 'aerodash-spa')
  setActivePinia(createPinia())
  const auth = useAuthStore()
  auth.status = 'signed-in'
  auth.account = { user: { id: ME, email: 'me@example.test', displayName: 'Me' }, workspace: { id: 'p', kind: 'personal', name: 'Personal workspace' } }
  const members: Member[] = [
    { userId: ME, email: 'me@example.test', displayName: 'Me', role: 'admin' },
    { userId: OTHER, email: 'other@example.test', displayName: null, role: 'member' },
  ]
  const orgs: WorkspaceSummary[] = [{ id: ORG_ID, kind: 'organization', name: 'Syn Flying Club', role }]
  const calls: Call[] = []
  let failNext = opts.failWith

  const reply = (status: number, data: unknown) => ({ status, data })
  auth.apiCall = (async (method: string, path: string, body?: unknown) => {
    calls.push({ method, path, body })
    if (failNext === 'network') throw new Error('offline')
    if (failNext && method !== 'GET') {
      const f = failNext
      failNext = undefined
      return reply(f.status, { error: f.error })
    }
    const admins = () => members.filter((m) => m.role === 'admin').length
    if (method === 'POST' && path === '/organizations') {
      const name = (body as { name: string }).name
      const ws: WorkspaceSummary = { id: 'ws-new', kind: 'organization', name, role: 'admin' }
      orgs.push(ws)
      return reply(201, { organizationId: 'o2', workspace: ws })
    }
    const m = /^\/workspaces\/([^/]+)\/members(?:\/([^/]+))?$/.exec(path)
    if (!m || !orgs.some((o) => o.id === m[1])) return reply(404, { error: 'not_found' })
    if (method === 'GET') return orgs.find((o) => o.id === m[1])!.role === 'admin' ? reply(200, members) : reply(403, { error: 'forbidden' })
    if (method === 'POST') {
      const b = body as { email: string; role: string }
      if (members.some((x) => x.email === b.email)) return reply(409, { error: 'already_member' })
      if (b.email !== 'new@example.test') return reply(404, { error: 'user_not_found' })
      members.push({ userId: '00000000-0000-4000-8000-000000000003', email: b.email, displayName: null, role: b.role })
      return reply(201, {})
    }
    const target = members.find((x) => x.userId === m[2])
    if (!target) return reply(404, { error: 'not_found' })
    if (method === 'PATCH') {
      if (target.role === 'admin' && admins() === 1 && (body as { role: string }).role !== 'admin') return reply(409, { error: 'last_admin' })
      target.role = (body as { role: string }).role
      return reply(200, {})
    }
    if (target.role === 'admin' && admins() === 1) return reply(409, { error: 'last_admin' })
    members.splice(members.indexOf(target), 1)
    return reply(204, null)
  }) as unknown as typeof auth.apiCall
  const listings = { count: 0 }
  auth.apiGet = (async (path: string) => {
    if (path !== '/workspaces') throw new Error(`unexpected ${path}`)
    listings.count++
    return [...orgs]
  }) as typeof auth.apiGet
  const workspaces = useWorkspaceStore()
  return { auth, calls, members, orgs, workspaces, listings }
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllEnvs())

async function mountPanel() {
  await flushPromises()
  const w = mount(OrganizationPanel)
  await flushPromises()
  return w
}
const rows = (w: Awaited<ReturnType<typeof mountPanel>>) => w.findAll('[data-testid="org-member"]')

describe('OrganizationPanel', () => {
  it('renders nothing and calls nothing while sync is not configured', async () => {
    vi.unstubAllEnvs()
    vi.stubEnv('VITE_SYNC_API_URL', '')
    vi.stubEnv('VITE_OIDC_ISSUER', '')
    vi.stubEnv('VITE_OIDC_CLIENT_ID', '')
    setActivePinia(createPinia())
    const auth = useAuthStore()
    auth.status = 'signed-in'
    auth.apiCall = vi.fn<() => Promise<void>>() as unknown as typeof auth.apiCall
    const w = await mountPanel()
    expect(w.find('[data-testid="org-panel"]').exists()).toBe(false)
    expect(auth.apiCall).not.toHaveBeenCalled()
  })

  it('is hidden while signed out', async () => {
    setup()
    useAuthStore().status = 'signed-out'
    expect((await mountPanel()).find('[data-testid="org-panel"]').exists()).toBe(false)
  })

  it('offers organization creation but no member controls to a non-Admin, and requests no member list', async () => {
    const { calls } = setup('member')
    const w = await mountPanel()
    expect(w.find('[data-testid="org-create"]').exists()).toBe(true)
    expect(w.find('[data-testid="org-members"]').exists()).toBe(false)
    expect(w.find('[data-testid="org-remove"]').exists()).toBe(false)
    expect(calls).toEqual([])
  })

  it('does the same for a Fleet Admin', async () => {
    setup('fleet_admin')
    expect((await mountPanel()).find('[data-testid="org-members"]').exists()).toBe(false)
  })

  it('shows the member list with roles to an Admin', async () => {
    setup()
    const w = await mountPanel()
    expect(rows(w)).toHaveLength(2)
    expect(rows(w)[0]!.text()).toContain('Me')
    expect((rows(w)[1]!.find('[data-testid="org-role"]').element as HTMLSelectElement).value).toBe('member')
    expect(rows(w)[1]!.text()).toContain('other@example.test')
  })

  it('creates an organization, trims the name and refreshes the workspaces', async () => {
    const { calls, listings } = setup('member')
    const w = await mountPanel()
    await w.find('[data-testid="org-name"]').setValue('  New Club  ')
    const before = listings.count
    await w.find('[data-testid="org-create"]').trigger('submit')
    await flushPromises()
    expect(calls[0]).toEqual({ method: 'POST', path: '/organizations', body: { name: 'New Club' } })
    expect(listings.count).toBeGreaterThan(before)
    expect(w.find('[data-testid="org-message"]').text()).toContain('New Club created')
    expect(w.find('[data-testid="org-members"]').exists()).toBe(true)
  })

  it('does not submit an empty organization name', async () => {
    const { calls } = setup('member')
    const w = await mountPanel()
    await w.find('[data-testid="org-name"]').setValue('   ')
    expect(w.find('[data-testid="org-create-submit"]').attributes('disabled')).toBeDefined()
    await w.find('[data-testid="org-create"]').trigger('submit')
    expect(calls).toEqual([])
  })

  it('adds a member by email with the chosen role', async () => {
    const { calls } = setup()
    const w = await mountPanel()
    await w.find('[data-testid="org-member-email"]').setValue(' new@example.test ')
    await w.find('[data-testid="org-member-role"]').setValue('fleet_admin')
    await w.find('[data-testid="org-add"]').trigger('submit')
    await flushPromises()
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ email: 'new@example.test', role: 'fleet_admin' })
    expect(rows(w)).toHaveLength(3)
  })

  it('shows a clear message for an unknown email and leaves the list unchanged', async () => {
    setup()
    const w = await mountPanel()
    await w.find('[data-testid="org-member-email"]').setValue('nobody@example.test')
    await w.find('[data-testid="org-add"]').trigger('submit')
    await flushPromises()
    expect(w.find('[role="alert"]').text()).toContain('No signed-up user')
    expect(rows(w)).toHaveLength(2)
  })

  it('changes a role', async () => {
    const { members } = setup()
    const w = await mountPanel()
    await rows(w)[1]!.find('[data-testid="org-role"]').setValue('fleet_admin')
    await flushPromises()
    expect(members[1]!.role).toBe('fleet_admin')
    expect(w.find('[data-testid="org-message"]').text()).toContain('Fleet Admin')
  })

  it('refuses to demote the last Admin: message shown, nothing changed, control reset', async () => {
    const { members } = setup()
    const w = await mountPanel()
    const select = rows(w)[0]!.find('[data-testid="org-role"]')
    await select.setValue('member')
    await flushPromises()
    expect(members[0]!.role).toBe('admin')
    expect(w.find('[role="alert"]').text()).toContain('at least one Admin')
    expect((select.element as HTMLSelectElement).value).toBe('admin')
  })

  it('refuses to remove the last Admin', async () => {
    const { members } = setup()
    const w = await mountPanel()
    await rows(w)[0]!.find('[data-testid="org-remove"]').trigger('click')
    await w.find('[data-testid="org-remove-confirm"]').trigger('click')
    await flushPromises()
    expect(members).toHaveLength(2)
    expect(w.find('[role="alert"]').text()).toContain('at least one Admin')
    expect(rows(w)).toHaveLength(2)
  })

  it('removes a member only after confirmation', async () => {
    const { calls, members } = setup()
    const w = await mountPanel()
    await rows(w)[1]!.find('[data-testid="org-remove"]').trigger('click')
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await w.find('[data-testid="org-remove-confirm"]').trigger('click')
    await flushPromises()
    expect(members.map((m) => m.userId)).toEqual([ME])
    expect(rows(w)).toHaveLength(1)
  })

  it.each([
    [403, 'forbidden', 'Only an Admin'],
    [404, 'not_found', 'no longer exists'],
  ])('shows %i answers and keeps the list', async (status, error, text) => {
    setup('admin', { failWith: { status, error } })
    const w = await mountPanel()
    await rows(w)[1]!.find('[data-testid="org-role"]').setValue('fleet_admin')
    await flushPromises()
    expect(w.find('[role="alert"]').text()).toContain(text)
    expect((rows(w)[1]!.find('[data-testid="org-role"]').element as HTMLSelectElement).value).toBe('member')
  })

  it('shows a network failure and keeps the list', async () => {
    const { auth } = setup()
    const w = await mountPanel()
    const original = auth.apiCall
    auth.apiCall = (async () => {
      throw new Error('offline')
    }) as typeof auth.apiCall
    await rows(w)[1]!.find('[data-testid="org-remove"]').trigger('click')
    await w.find('[data-testid="org-remove-confirm"]').trigger('click')
    await flushPromises()
    expect(w.find('[role="alert"]').text()).toContain('not reachable')
    expect(rows(w)).toHaveLength(2)
    auth.apiCall = original
  })

  it('refreshes workspace access when the Admin changes their own role', async () => {
    const { listings, members } = setup()
    members.push({ userId: '00000000-0000-4000-8000-000000000009', email: 'b@example.test', displayName: null, role: 'admin' })
    const w = await mountPanel()
    const before = listings.count
    await rows(w)[0]!.find('[data-testid="org-role"]').setValue('member')
    await flushPromises()
    expect(listings.count).toBeGreaterThan(before)
  })
})
