import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { AircraftProfileSchema, type AircraftProfile, type AircraftProfileUsualFuel } from '@/core/adapters/aircraft.schema'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { fleetRepository } from '@/modules/aircraft/services/fleet.repository'
import { mapFleetProfileToContext } from '@/modules/mass-balance/services/fleet-profile.mapper'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useElectricPlanning } from '../services/use-electric-planning'
import { useFuelPlanning, type FuelPlanning } from '../services/use-fuel-planning'
import { usePerformanceStep } from '@/modules/performance/composables/performance-step'
import { massSourceFromText } from '@/modules/performance/services/poh-inspection'
import { useFlightPrepDraft } from '@/shared/composables/useFlightPrepDraft'
import FuelEnduranceCard from './FuelEnduranceCard.vue'

vi.mock('@/modules/aircraft/services/fleet.repository', () => ({
  fleetRepository: { update: vi.fn<() => Promise<void>>().mockResolvedValue(undefined) },
}))

const ID = '6f1a1b52-2f0e-4a51-9d0e-5a2c6f4f7a11'
const KEY = 'aerodash:flightprep:draft'
const figure = <T extends object>(entry: T) => ({ ...entry, source: 'Synthetic test source' })
const USUAL: AircraftProfileUsualFuel = {
  method: figure({ value: 'duration' as const }),
  taxi: figure({ value: 4, unit: 'kg' as const }),
  consumption: figure({ value: 30, unit: 'kg' as const }),
  reserve: figure({ kind: 'time' as const, value: 45 }),
}

// Synthetic software fixture, not operational aircraft data.
function profile(usualFuel: AircraftProfileUsualFuel | undefined, status: 'draft' | 'verified' = 'draft', unusableFuel = 0): AircraftProfile {
  return AircraftProfileSchema.parse({
    id: ID, registration: 'D-EUSU', manufacturer: 'Synthetic', model: 'Usual fuel', icaoTypeDesignator: 'ZZZZ', sourceUnit: 'kg-m',
    referenceDatumDescription: 'Synthetic', referenceDatumLocation: 'Station 0', shareCode: null, status,
    weighingReports: [{ bem: 600, emptyCg: 2, weighingDate: '2025-01-01', validFrom: '2025-01-01' }],
    loadPoints: [
      { name: 'Pilot', kind: 'occupant', arm: 2.1, operationalLimit: null, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
      { name: 'Tank', kind: 'fuel', arm: 3, operationalLimit: 100, defaultQuantity: 0, unit: 'kg', allowableCategories: null,
        fuelTank: { unusableFuel, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
    ],
    certificationCategories: [{ category: 'Normal', mtom: 1000, maxZeroFuelMass: null, graphType: 'arm',
      envelope: [{ mass: 500, armOrMoment: 1 }, { mass: 1000, armOrMoment: 1 }, { mass: 1000, armOrMoment: 3 }, { mass: 500, armOrMoment: 3 }] }],
    ...(usualFuel ? { usualFuel } : {}),
  })
}

let open: (() => void) | undefined

/** A fresh app start on the same storage with this stored profile. */
async function start(stored: AircraftProfile) {
  open?.()
  setActivePinia(createPinia())
  const fleet = useFleetStore()
  fleet.profiles = [stored]
  const store = useMassBalanceStore()
  store.loadProfile(mapFleetProfileToContext(stored))
  let planning!: FuelPlanning
  let draft!: ReturnType<typeof useFlightPrepDraft>
  const wrapper = mount(defineComponent({
    setup() {
      planning = useFuelPlanning()
      const source = massSourceFromText('', 'test')
      const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: source, landing: source }))
      draft = useFlightPrepDraft(planning, step, useElectricPlanning())
      return () => h(FuelEnduranceCard, { planning })
    },
  }))
  open = () => { vi.advanceTimersByTime(400); wrapper.unmount(); open = undefined }
  await nextTick()
  await nextTick()
  const settle = async () => { await nextTick(); await nextTick(); vi.advanceTimersByTime(400) }
  const input = (id: string) => (wrapper.get(id).element as HTMLInputElement).value
  const marks = () => wrapper.findAll('[data-testid="from-aircraft"]').length
  return { fleet, store, planning, draft, wrapper, settle, input, marks }
}
const storedFuel = () => JSON.parse(localStorage.getItem(KEY) ?? '{"drafts":{}}').drafts[ID]?.fuel

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); vi.mocked(fleetRepository.update).mockClear() })
afterEach(() => { open?.(); vi.useRealTimers() })

describe('usual fuel figures of the aircraft', () => {
  it('starts a new preparation with them, marked with their source, without storing a preparation', async () => {
    const app = await start(profile(USUAL))
    await app.settle()
    expect(app.input('#fe-method')).toBe('duration')
    expect(app.input('#fe-consumption')).toBe('30')
    expect(app.input('#fe-reserve')).toBe('45')
    expect(app.input('#fe-taxi')).toBe('4')
    expect(app.marks()).toBe(4)
    expect(app.wrapper.text()).toContain('From the aircraft: Synthetic test source')
    expect(app.wrapper.find('[data-testid="save-usual-fuel"]').exists()).toBe(false)
    expect(storedFuel()).toBeUndefined()
  })

  it('shows a later profile change while nothing else was entered', async () => {
    await start(profile(USUAL))
    const app = await start(profile({ ...USUAL, consumption: figure({ value: 33, unit: 'kg' as const }) }))
    expect(app.input('#fe-consumption')).toBe('33')
  })

  it('keeps the entries of an existing preparation and never changes the profile with them', async () => {
    const first = await start(profile(USUAL))
    await first.wrapper.get('#fe-consumption').setValue('35')
    await first.settle()
    expect(first.marks()).toBe(3)
    expect(first.fleet.profiles[0]!.usualFuel).toEqual(USUAL)
    expect(fleetRepository.update).not.toHaveBeenCalled()
    const app = await start(profile({ ...USUAL, consumption: figure({ value: 33, unit: 'kg' as const }), taxi: figure({ value: 6, unit: 'kg' as const }) }))
    expect(app.input('#fe-consumption')).toBe('35')
    expect(app.input('#fe-taxi')).toBe('4')
  })

  it('keeps them once a load was entered', async () => {
    const first = await start(profile(USUAL))
    first.store.updateStationWeight(0, 80)
    await first.settle()
    expect(storedFuel()).toMatchObject({ method: 'duration', consumption: '30', reserve: '45', taxi: '4' })
    const app = await start(profile({ ...USUAL, consumption: figure({ value: 33, unit: 'kg' as const }) }))
    expect(app.input('#fe-consumption')).toBe('30')
  })

  it('does not count the unusable fuel of an untouched or reset tank as an entered load', async () => {
    const first = await start(profile(USUAL, 'draft', 11))
    await first.settle()
    expect(storedFuel()).toBeUndefined()
    first.store.resetPayload()
    first.draft.clearDraft()
    await first.settle()
    expect(first.store.stations[1]!.weight).toBe(11)
    expect(storedFuel()).toBeUndefined()
    const app = await start(profile({ ...USUAL, consumption: figure({ value: 33, unit: 'kg' as const }) }, 'draft', 11))
    expect(app.input('#fe-consumption')).toBe('33')
    expect(app.marks()).toBe(4)
  })

  it('keeps them once fuel above the unusable quantity was entered', async () => {
    const first = await start(profile(USUAL, 'draft', 11))
    first.store.updateStationWeight(1, 40)
    await first.settle()
    expect(storedFuel()).toMatchObject({ consumption: '30' })
  })

  it('keeps an emptied entry empty', async () => {
    const first = await start(profile(USUAL))
    await first.wrapper.get('#fe-taxi').setValue('')
    await first.settle()
    const app = await start(profile(USUAL))
    expect(app.input('#fe-taxi')).toBe('')
  })

  it('starts again with them after clearing the preparation', async () => {
    const app = await start(profile(USUAL))
    await app.wrapper.get('#fe-consumption').setValue('35')
    app.draft.clearDraft()
    await app.settle()
    expect(app.input('#fe-consumption')).toBe('30')
    expect(storedFuel()).toBeUndefined()
  })

  it('leaves an aircraft without them empty', async () => {
    const app = await start(profile(undefined))
    await app.settle()
    expect(app.input('#fe-method')).toBe('')
    // Without a method the taxi entry is not offered, so nothing was filled into it.
    expect(app.wrapper.find('#fe-taxi').exists()).toBe(false)
    expect(app.planning.taxi.value).toBe('')
    expect(app.marks()).toBe(0)
    await app.wrapper.get('#fe-method').setValue('duration')
    expect(app.input('#fe-consumption')).toBe('')
    expect(app.input('#fe-reserve')).toBe('')
  })

  it('takes a reserve amount of fuel into the direct method only, never converted to time', async () => {
    const usual = { reserve: figure({ kind: 'fuel' as const, value: 20, unit: 'lb' as const }) }
    const app = await start(profile(usual))
    await app.wrapper.get('#fe-method').setValue('duration')
    expect(app.input('#fe-reserve')).toBe('')
    await app.wrapper.get('#fe-method').setValue('direct')
    expect(app.input('#fe-reserve')).toBe('20')
    expect(app.planning.reserveUnit.value).toBe('lb')
    expect(app.marks()).toBe(1)
  })

  it('brings them back over changed entries and keeps the extra fuel (return flight)', async () => {
    const app = await start(profile(USUAL))
    await app.wrapper.get('#fe-method').setValue('direct')
    await app.wrapper.get('#fe-extra').setValue('7')
    await app.wrapper.get('#fe-taxi').setValue('9')
    app.planning.applyUsual()
    await nextTick()
    expect(app.input('#fe-method')).toBe('duration')
    expect(app.input('#fe-consumption')).toBe('30')
    expect(app.input('#fe-taxi')).toBe('4')
    expect(app.input('#fe-extra')).toBe('7')
  })

  it('saves the entries as usual values from the fuel step, keeping the source of unchanged ones', async () => {
    const app = await start(profile(USUAL))
    await app.wrapper.get('#fe-consumption').setValue('35')
    await app.wrapper.get('[data-testid="save-usual-fuel"]').trigger('click')
    await app.settle()
    const saved = app.fleet.profiles[0]!.usualFuel!
    expect(saved.consumption).toMatchObject({ value: 35, unit: 'kg' })
    expect(saved.consumption!.source).toMatch(/^Fuel step, \d{4}-\d{2}-\d{2}$/)
    expect(saved.taxi).toEqual(USUAL.taxi)
    expect(saved.reserve).toEqual(USUAL.reserve)
    expect(app.marks()).toBe(4)
    expect(app.wrapper.text()).toContain('Saved to the aircraft profile.')
  })

  it('turns a verified profile into a draft only after confirmation', async () => {
    const app = await start(profile(undefined, 'verified'))
    await app.wrapper.get('#fe-method').setValue('direct')
    await app.wrapper.get('#fe-reserve').setValue('15')
    const button = () => app.wrapper.get('[data-testid="save-usual-fuel"]')
    await button().trigger('click')
    expect(app.wrapper.text()).toContain('back to a draft')
    expect(fleetRepository.update).not.toHaveBeenCalled()
    await button().trigger('click')
    await app.settle()
    expect(app.fleet.profiles[0]).toMatchObject({ status: 'draft', usualFuel: { method: { value: 'direct' }, reserve: { kind: 'fuel', value: 15, unit: 'kg' } } })
    expect(app.store.aircraft!.status).toBe('draft')
    expect(app.input('#fe-reserve')).toBe('15')
  })

  it('does not save an unusable entry', async () => {
    const app = await start(profile(USUAL))
    await app.wrapper.get('#fe-consumption').setValue('0')
    expect(app.wrapper.get('[data-testid="save-usual-fuel"]').attributes('disabled')).toBeDefined()
  })
})
