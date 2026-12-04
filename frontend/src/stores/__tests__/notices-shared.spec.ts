import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useNotificationsStore } from '../notifications.store'
import { useSessionPersistenceStore } from '../session-persistence.store'
import { usePwaUpdateStore } from '../pwa-update.store'

vi.mock('virtual:pwa-register', () => ({ registerSW: vi.fn<() => () => void>() }))

describe('session-restore and update notices on the shared interface (REQ-SYS-007)', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('publishes, dismisses and re-publishes the session-restore notice as INFO', () => {
    const shared = useNotificationsStore()
    const session = useSessionPersistenceStore()
    shared.replace('massBalance', [{ id: 'W', severity: 'WARNING', message: 'w', persistent: false, dismissible: true }])

    localStorage.setItem('aerodash:session:payload', '{bad')
    session.restoreSession()
    expect(shared.byModule.session.map(n => [n.id, n.severity])).toEqual([['INFO-SYS-001', 'INFO']])
    expect(() => structuredClone(shared.byModule.session)).not.toThrow()
    expect(Object.isFrozen(shared.byModule.session[0])).toBe(true)

    session.dismissDropNotification()
    expect(shared.byModule.session).toEqual([])
    expect(shared.byModule.massBalance.map(n => n.id)).toEqual(['W'])

    localStorage.setItem('aerodash:session:payload', '{bad')
    session.restoreSession()
    expect(shared.byModule.session).toHaveLength(1)
    // a clean restore resolves a stale notice
    session.restoreSession()
    expect(shared.byModule.session).toEqual([])
  })

  it('publishes the update notice as INFO and removes it when applied', async () => {
    const shared = useNotificationsStore()
    const pwa = usePwaUpdateStore()
    const reload = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    pwa.setUpdateSW(reload)

    pwa.onNeedsRefresh()
    expect(shared.byModule.appUpdate.map(n => [n.id, n.severity])).toEqual([['INFO-SYS-001', 'INFO']])
    expect(() => structuredClone(shared.byModule.appUpdate)).not.toThrow()
    expect(shared.byModule.appUpdate[0]?.dismissible).toBe(true)
    pwa.dismissUpdate()
    expect(shared.byModule.appUpdate).toEqual([])
    expect(reload).not.toHaveBeenCalled()
    pwa.onNeedsRefresh()
    await pwa.applyUpdate()
    expect(shared.byModule.appUpdate).toEqual([])
    pwa.onNeedsRefresh()
    expect(shared.byModule.appUpdate).toHaveLength(1)
  })

  it('keeps INFO notices out of the warning summary selection', () => {
    const shared = useNotificationsStore()
    usePwaUpdateStore().onNeedsRefresh()
    shared.replace('fleet', [{ id: 'INFO-AC-001:test', severity: 'INFO', message: 'skipped', persistent: false, dismissible: true }])
    expect(shared.forModules(['massBalance', 'fuelEnergy', 'performance', 'wind'])).toEqual([])
  })
})
