import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useAuthStore } from './auth.store'
import SyncPanel from './SyncPanel.vue'
import { useSyncPrivacyStore } from './sync-privacy.store'
import { useSyncStore } from './sync.store'

const WS = 'ws-personal'

vi.mock('@/modules/aircraft/services/fleet.repository', () => ({
  fleetRepository: {
    findAllWithDiagnostics: vi.fn<() => Promise<{ profiles: never[]; diagnostics: never[] }>>(async () => ({ profiles: [], diagnostics: [] })),
    findById: vi.fn<() => Promise<undefined>>(),
  },
}))

function signedIn() {
  const auth = useAuthStore()
  auth.status = 'signed-in'
  auth.account = { user: { id: 'u', email: null, displayName: null }, workspace: { id: WS, kind: 'personal', name: 'Personal workspace' } }
  auth.apiGet = (async () => ({ cursor: 0, hasMore: false, records: [] })) as typeof auth.apiGet
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('SyncPanel', () => {
  it('is hidden while signed out', () => {
    expect(mount(SyncPanel).find('[data-testid="sync-panel"]').exists()).toBe(false)
  })

  it('offers sync switched off with no extra data options', () => {
    signedIn()
    const w = mount(SyncPanel)
    expect((w.find('[data-testid="sync-enabled"]').element as HTMLInputElement).checked).toBe(false)
    expect(w.find('[data-testid="sync-passengers"]').exists()).toBe(false)
    expect(w.find('[data-testid="sync-upload-existing"]').exists()).toBe(false)
  })

  it('switching on reveals the opt-ins, both unchecked', async () => {
    signedIn()
    const w = mount(SyncPanel)
    await w.find('[data-testid="sync-enabled"]').setValue(true)
    await vi.waitFor(() => expect(useSyncPrivacyStore().prefsFor(WS).enabled).toBe(true))
    expect((w.find('[data-testid="sync-passengers"]').element as HTMLInputElement).checked).toBe(false)
    expect((w.find('[data-testid="sync-costs"]').element as HTMLInputElement).checked).toBe(false)
  })

  it('opting in to passenger names and costs is stored separately', async () => {
    signedIn()
    useSyncPrivacyStore().enable(WS, [])
    const w = mount(SyncPanel)
    await w.find('[data-testid="sync-costs"]').setValue(true)
    expect(useSyncPrivacyStore().prefsFor(WS)).toMatchObject({ includeCosts: true, includePassengers: false })
  })

  it('shows rejected records as an alert and conflicts as a status, each dismissible', async () => {
    signedIn()
    useNotificationsStore().replace('sync', [
      { id: 'SYNC_RECORD_REJECTED:a', severity: 'ERROR', message: 'Received aircraft D-EAAA was rejected.', persistent: true, dismissible: true },
      { id: 'SYNC_CONFLICT:b', severity: 'WARNING', message: 'Aircraft D-EBBB was edited on two devices.', persistent: false, dismissible: true },
    ])
    const w = mount(SyncPanel)
    expect(w.find('[role="alert"]').text()).toContain('D-EAAA')
    expect(w.find('[data-testid="sync-notices"] [role="status"]').text()).toContain('D-EBBB')
    await w.find('[role="alert"] button').trigger('click')
    expect(useNotificationsStore().forModules(['sync']).map((n) => n.id)).toEqual(['SYNC_CONFLICT:b'])
  })

  it('shows the held count and uploads only after the explicit action', async () => {
    signedIn()
    useSyncPrivacyStore().enable(WS, ['x'])
    const sync = useSyncStore()
    sync.heldCount = 2
    vi.spyOn(sync, 'refreshHeld').mockResolvedValue(undefined)
    const spy = vi.spyOn(sync, 'uploadExisting').mockImplementation(() => undefined)
    const w = mount(SyncPanel)
    expect(w.find('[data-testid="sync-held"]').text()).toContain('2 aircraft already on this device have not been uploaded')
    expect(spy).not.toHaveBeenCalled()
    await w.find('[data-testid="sync-upload-existing"]').trigger('click')
    expect(spy).toHaveBeenCalledOnce()
  })
})
