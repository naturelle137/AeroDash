import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLocale } from '@/shared/i18n/locale'
import { useAuthStore } from './auth.store'
import OrganizationPanel from './OrganizationPanel.vue'
import SyncPanel from './SyncPanel.vue'
import WorkspaceSwitcher from './WorkspaceSwitcher.vue'
import { useWorkspaceStore } from './workspace.store'

vi.mock('@/modules/aircraft/services/fleet.repository', () => ({
  fleetRepository: {
    findAllWithDiagnostics: vi.fn<() => Promise<{ profiles: never[]; diagnostics: never[] }>>(async () => ({ profiles: [], diagnostics: [] })),
    findById: vi.fn<() => Promise<undefined>>(),
  },
}))

async function signedIn() {
  vi.stubEnv('VITE_SYNC_API_URL', 'https://sync.example.test')
  vi.stubEnv('VITE_OIDC_ISSUER', 'https://idp.example.test/realm')
  vi.stubEnv('VITE_OIDC_CLIENT_ID', 'aerodash-spa')
  const auth = useAuthStore()
  auth.status = 'signed-in'
  auth.account = { user: { id: 'u', email: null, displayName: null }, workspace: { id: 'p', kind: 'personal', name: 'Personal workspace' } }
  auth.apiGet = (async (path: string) =>
    path === '/workspaces' ? [{ id: 'o1', kind: 'organization', name: 'Club', role: 'admin' }] : { cursor: 0, hasMore: false, records: [] }) as typeof auth.apiGet
  auth.apiCall = (async () => ({ status: 200, data: [] })) as unknown as typeof auth.apiCall
  const ws = useWorkspaceStore()
  await ws.refresh()
  return ws
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  useLocale().setLocale('de')
})
afterEach(() => {
  useLocale().setLocale('en')
  vi.unstubAllEnvs()
})

describe('sync area in German', () => {
  it('words the organization panel in German', async () => {
    await signedIn()
    const w = mount(OrganizationPanel)
    await flushPromises()
    expect(w.get('#org-heading').text()).toBe('Organisationen')
    expect(w.text()).toContain('Organisation anlegen')
    expect(w.text()).toContain('Mitglied hinzufügen')
    expect(w.text()).not.toContain('Create organization')
  })

  it('words the sync panel in German', async () => {
    await signedIn()
    const w = mount(SyncPanel)
    expect(w.get('#sync-heading').text()).toBe('Synchronisierung')
    expect(w.text()).toContain('über alle meine Geräte synchronisieren')
    expect(w.text()).not.toContain('across my devices')
  })

  it('words the workspace switcher in German', async () => {
    await signedIn()
    const w = mount(WorkspaceSwitcher)
    expect(w.text()).toContain('Arbeitsbereich')
    expect(w.text()).toContain('Persönlicher Arbeitsbereich (dieses Gerät)')
    expect(w.text()).toContain('Club (Administrator)')
  })
})
