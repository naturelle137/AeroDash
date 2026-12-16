import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSyncPrivacyStore } from './sync-privacy.store'

const WS = 'ws-1'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('sync privacy preferences', () => {
  it('start with everything off', () => {
    expect(useSyncPrivacyStore().prefsFor(WS)).toEqual({ enabled: false, includePassengers: false, includeCosts: false, heldLocalIds: [] })
  })

  it('hold the records that exist when sync is switched on, until they are released', () => {
    const store = useSyncPrivacyStore()
    store.enable(WS, ['a', 'b'])
    expect(store.prefsFor(WS)).toMatchObject({ enabled: true, heldLocalIds: ['a', 'b'] })
    store.releaseHeld(WS)
    expect(store.prefsFor(WS).heldLocalIds).toEqual([])
  })

  it('keep each choice separate and per workspace', () => {
    const store = useSyncPrivacyStore()
    store.enable(WS, [])
    store.setIncludeCosts(WS, true)
    expect(store.prefsFor(WS)).toMatchObject({ includeCosts: true, includePassengers: false })
    expect(store.prefsFor('other').enabled).toBe(false)
    store.disable(WS)
    expect(store.prefsFor(WS)).toMatchObject({ enabled: false, includeCosts: true })
  })

  it('persist across a restart and drop held ids that no longer exist', () => {
    const store = useSyncPrivacyStore()
    store.enable(WS, ['a', 'b'])
    store.setIncludePassengers(WS, true)
    setActivePinia(createPinia())
    const again = useSyncPrivacyStore()
    expect(again.prefsFor(WS)).toMatchObject({ enabled: true, includePassengers: true, heldLocalIds: ['a', 'b'] })
    again.pruneHeld(WS, new Set(['b']))
    expect(again.prefsFor(WS).heldLocalIds).toEqual(['b'])
  })

  it('treat a damaged stored value as the defaults', () => {
    localStorage.setItem('aerodash:sync:privacy:v1', '{"ws-1":{"enabled":"yes","heldLocalIds":[1,"a"]}}')
    expect(useSyncPrivacyStore().prefsFor(WS)).toEqual({ enabled: false, includePassengers: false, includeCosts: false, heldLocalIds: ['a'] })
    localStorage.setItem('aerodash:sync:privacy:v1', 'not json')
    setActivePinia(createPinia())
    expect(useSyncPrivacyStore().prefsFor(WS).enabled).toBe(false)
  })
})
