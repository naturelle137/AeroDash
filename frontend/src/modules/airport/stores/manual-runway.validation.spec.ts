import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useActiveAircraftStore } from '@/modules/aircraft/stores/active-aircraft.store'
import { useManualRunwayStore } from './manual-runway.store'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
const notices = () => useNotificationsStore().byModule.runwayInput
const VALID = { aerodrome: 'TEST', designator: '18', toraUnit: 'm', tora: '800', lda: '800', ldaUnit: 'm', fieldElevation: '0', fieldElevationUnit: 'm', surfaceType: 'paved', surfaceCondition: 'dry' }

function setup() {
  const store = useManualRunwayStore()
  store.load()
  Object.assign(store.draft, VALID)
  return store
}

describe('manual runway validation notification', () => {
  it('emits nothing before a save attempt, even for untouched empty fields', () => {
    useManualRunwayStore().load()
    expect(notices()).toEqual([])
    const store = setup()
    store.draft.tora = '-5'
    expect(notices()).toEqual([])
  })
  it.each([
    ['missing', { tora: '' }, 'runway.tora (MISSING)'],
    ['non-finite', { tora: 'Infinity' }, 'runway.tora (NOT_FINITE)'],
    ['ambiguous', { tora: '1,500' }, 'runway.tora (AMBIGUOUS)'],
    ['out of range', { tora: '-5' }, 'runway.tora (OUT_OF_RANGE)'],
    ['heading out of range', { heading: '400' }, 'runway.heading (OUT_OF_RANGE)'],
  ])('reports %s input once, without the value', (_n, change, expected) => {
    const store = setup()
    Object.assign(store.draft, change)
    expect(store.save()).toBe(false)
    expect(notices()).toEqual([expect.objectContaining({ id: 'ERR-SYS-001', severity: 'ERROR', context: 'Runway.Validation', message: `Invalid input: ${expected}` })])
    expect(useNotificationsStore().byModule.windInput).toEqual([])
  })
  it('is removed by correction, clearing, runway selection and aircraft switch', () => {
    const store = setup()
    store.draft.tora = '-5'
    store.save()
    expect(notices()).toHaveLength(1)
    store.draft.tora = '800'
    expect(notices()).toEqual([])

    store.draft.tora = '-5'
    store.save()
    store.clear()
    expect(notices()).toEqual([])

    Object.assign(store.draft, VALID)
    expect(store.save()).toBe(true)
    const record = store.saved!
    store.draft.tora = '-5'
    store.save()
    expect(notices()).toHaveLength(1)
    store.selectRecent(record)
    expect(notices()).toEqual([])

    store.draft.tora = '-5'
    store.save()
    useActiveAircraftStore().activeProfile = { registration: 'D-AAAA' } as never
    useActiveAircraftStore().activeProfile = { registration: 'D-BBBB' } as never
    expect(notices()).toEqual([])
  })
})
