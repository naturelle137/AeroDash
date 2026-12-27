import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { AircraftContextSchema } from '@/modules/mass-balance/data/aircraft-context.schema'
import { syntheticFuelContext } from '../services/synthetic-fuel.fixture'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import FuelEnduranceCard from './FuelEnduranceCard.vue'
import { useFuelPlanning } from '../services/use-fuel-planning'

beforeEach(() => localStorage.clear())

// The step states masses, CG and the fuel budget in its answer, not in the card. The card's
// calculation is read here from the rows it hands to the Briefing Pack, with the same rounding.
function mountPlanned() {
  const planning = useFuelPlanning()
  const wrapper = mount(FuelEnduranceCard, { props: { planning } })
  const row = (label: string) => planning.presentation.value.rows.find((entry) => entry.label === label)
  const value = (label: string) => row(label)?.value
  const values = () => ['Takeoff mass', 'Trip fuel burned', 'Estimated arrival mass', 'Usable fuel remaining on arrival']
    .map(value).filter((entry): entry is string => entry !== undefined)
  const cg = () => value('Estimated arrival CG')
  const hasArrival = () => wrapper.find('[data-testid="arrival-fuel"]').exists()
  return { planning, wrapper, row, value, values, cg, hasArrival }
}

describe('fuel plan with live M&B store', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
  async function setup() {
    const store = useMassBalanceStore()
    store.loadProfile(AircraftContextSchema.parse(syntheticFuelContext()))
    const mounted = mountPlanned()
    await mounted.wrapper.get('#fe-method').setValue('duration')
    return { store, ...mounted }
  }
  it('calculates endurance from current usable fuel and explicit flow (REQ-FE-002)', async () => {
    const { store, wrapper, value } = await setup()
    const results = () => wrapper.find('[aria-label="Fuel planning results"]')
    expect(results().exists()).toBe(false)
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('120')
    await wrapper.get('#fe-reserve').setValue('30')
    expect(value('Total endurance')).toBe('240.0 min')
    expect(value('Remaining after required fuel')).toBe('15.0 kg')
    store.updateStationWeight(0, 20)
    await nextTick()
    expect(results().text()).toContain('WARN-FE-001')
    store.updateStationWeight(0, NaN)
    await nextTick()
    expect(results().exists()).toBe(false)
    store.updateStationWeight(0, 50)
    await nextTick()
    expect(results().exists()).toBe(true)
    store.activeCategory = null
    await nextTick()
    expect(results().exists()).toBe(false)
    store.activeCategory = store.aircraft!.certificationCategories[0]!.category
    await nextTick()
    expect(results().exists()).toBe(true)
    const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
    store.loadProfile({ ...aircraft, id: 'different-aircraft' })
    await nextTick()
    expect(wrapper.get<HTMLSelectElement>('#fe-method').element.value).toBe('')
    expect(results().exists()).toBe(false)
    wrapper.unmount()
    const reopened = mount(FuelEnduranceCard)
    expect(reopened.find('[aria-label="Fuel planning results"]').exists()).toBe(false)
  })
  it('emits a schema notification only when trip plus reserve exceeds endurance and clears it on edits', async () => {
    const { store, wrapper } = await setup()
    const densityWarning = { id: 'WARN-FE-002', severity: 'WARNING' as const, message: 'Unknown fuel type', context: 'FuelEndurance.Density', persistent: false, dismissible: true }
    store.notifications = [densityWarning]
    const enduranceWarning = () => store.notifications.find((notification) => notification.id === 'WARN-FE-001')
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('210')
    await wrapper.get('#fe-reserve').setValue('30')
    expect(enduranceWarning()).toBeUndefined()
    await wrapper.get('#fe-trip').setValue('211')
    expect(enduranceWarning()).toMatchObject({ id: 'WARN-FE-001', severity: 'WARNING', context: 'FuelEndurance.Plan' })
    expect(store.notifications).toContainEqual(densityWarning)
    store.enterDemo()
    expect(store.isDemoActive).toBe(true)
    store.exitDemo()
    expect(enduranceWarning()).toBeDefined()
    expect(store.notifications).toContainEqual(densityWarning)
    await wrapper.get('#fe-trip').setValue('0')
    await wrapper.get('#fe-reserve').setValue('241')
    expect(enduranceWarning()).toBeDefined()
    await wrapper.get('#fe-reserve').setValue('30')
    expect(enduranceWarning()).toBeUndefined()
  })
  it('clears the notification for direct mode, invalid fuel, aircraft changes and view disposal', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(AircraftContextSchema.parse(syntheticFuelContext()))
    // The card owns its planning here, so unmounting it disposes the notification.
    const wrapper = mount(FuelEnduranceCard)
    await wrapper.get('#fe-method').setValue('duration')
    const warnings = () => store.notifications.filter(n => n.id === 'WARN-FE-001')
    const shortfall = async () => {
      await wrapper.get('#fe-consumption').setValue('10')
      await wrapper.get('#fe-trip').setValue('0')
      await wrapper.get('#fe-reserve').setValue('241')
      expect(warnings()).toHaveLength(1)
    }
    await shortfall()
    store.updateStationWeight(0, NaN)
    expect(warnings()).toHaveLength(0)
    store.updateStationWeight(0, 50)
    expect(warnings()).toHaveLength(1)
    await wrapper.get('#fe-method').setValue('direct')
    expect(warnings()).toHaveLength(0)
    await wrapper.get('#fe-method').setValue('duration')
    await shortfall()
    store.loadProfile({ ...AircraftContextSchema.parse(syntheticFuelContext()), id: 'different-aircraft' })
    expect(warnings()).toHaveLength(0)
    await wrapper.get('#fe-method').setValue('duration')
    await shortfall()
    wrapper.unmount()
    expect(warnings()).toHaveLength(0)
  })
  it('retains the shortfall warning through unrelated M&B recalculation and clears it on resolution or invalidation', async () => {
    const store = useMassBalanceStore()
    const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
    aircraft.status = 'draft'
    aircraft.loadPoints.push({ ...aircraft.loadPoints[0]!, name: 'Synthetic baggage', fuelTank: null })
    store.loadProfile(aircraft)
    const wrapper = mount(FuelEnduranceCard)
    await wrapper.get('#fe-method').setValue('duration')
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('211')
    await wrapper.get('#fe-reserve').setValue('30')
    const ids = () => store.notifications.map(n => n.id)
    expect(ids()).toContain('WARN-FE-001')
    store.updateStationWeight(1, 20)
    expect(ids()).toContain('WARN-FE-001')
    expect(ids()).toContain('WARN-AC-002')
    await wrapper.get('#fe-trip').setValue('200')
    expect(ids()).not.toContain('WARN-FE-001')
    expect(ids()).toContain('WARN-AC-002')
    await wrapper.get('#fe-trip').setValue('211')
    expect(ids()).toContain('WARN-FE-001')
    await wrapper.get('#fe-trip').setValue('')
    expect(ids()).not.toContain('WARN-FE-001')
    expect(ids()).toContain('WARN-AC-002')
    wrapper.unmount()
  })
  it('uses validated takeoff mass, retains unusable fuel and never changes the full-burn endpoint (REQ-FE-003, REQ-FE-005)', async () => {
    const store = useMassBalanceStore()
    const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
    aircraft.sourceUnit = 'kg'
    aircraft.weighingReports[0]!.basicEmptyMass = 560
    store.loadProfile(aircraft)
    const { wrapper, values, hasArrival } = mountPlanned()
    await wrapper.get('#fe-method').setValue('duration')
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('120')
    await wrapper.get('#fe-reserve').setValue('30')
    expect(values()).toEqual(['600.0 kg', '20.0 kg', '580.0 kg', '20.0 kg'])
    expect(store.lastResult!.landingCenterOfGravityPoint.mass).toBe(560)
    await wrapper.get('#fe-trip').setValue('0')
    expect(values()).toEqual(['600.0 kg', '0.0 kg', '600.0 kg', '40.0 kg'])
    await wrapper.get('#fe-trip').setValue('240')
    expect(values()).toEqual(['600.0 kg', '40.0 kg', '560.0 kg', '0.0 kg'])
    expect(wrapper.text()).toContain('WARN-FE-001')
    await wrapper.get('#fe-trip').setValue('241')
    expect(hasArrival()).toBe(false)
    expect(wrapper.text()).toContain('Trip fuel exceeds available usable fuel')
    expect(wrapper.text()).toContain('WARN-FE-001')
    await wrapper.get('#fe-trip').setValue('120')
    await wrapper.get('#fe-reserve').setValue('180')
    expect(values()).toEqual(['600.0 kg', '20.0 kg', '580.0 kg', '20.0 kg'])
    expect(wrapper.text()).toContain('WARN-FE-001')
    store.updateStationWeight(0, 60)
    await nextTick()
    expect(values()).toEqual(['610.0 kg', '20.0 kg', '590.0 kg', '30.0 kg'])
    store.lastResult = null
    await nextTick()
    expect(hasArrival()).toBe(false)
    expect(wrapper.text()).toContain('Valid current Mass & Balance loading is required')
  })
  it('shows the fuel remaining on arrival in the selected result mass unit, rounded down (REQ-SYS-051)', async () => {
    const store = useMassBalanceStore()
    const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
    aircraft.sourceUnit = 'kg'
    aircraft.weighingReports[0]!.basicEmptyMass = 560
    store.loadProfile(aircraft)
    useLoadedUnitPreferences().set('resultMass', 'lb')
    const wrapper = mount(FuelEnduranceCard)
    await wrapper.get('#fe-method').setValue('duration')
    const remaining = () => wrapper.get('[data-testid="arrival-fuel"] > span:first-child > strong').text()
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('120')
    await wrapper.get('#fe-reserve').setValue('30')
    // 20 kg = 44.09 lb, floored to 44.0, never up
    expect(remaining()).toBe('44.0 lb')
    useLoadedUnitPreferences().set('resultMass', 'kg')
    await nextTick()
    expect(remaining()).toBe('20.0 kg')
  })
  it.each(['duration', 'direct'])('uses category-filtered tanks in %s mode', async (method) => {
    const store = useMassBalanceStore()
    const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
    aircraft.sourceUnit = 'kg'
    aircraft.weighingReports[0]!.basicEmptyMass = 560
    const category = aircraft.certificationCategories[0]!
    aircraft.certificationCategories = [
      { ...category, category: 'Normal' },
      { ...category, category: 'Utility' },
    ]
    aircraft.loadPoints.push({
      ...aircraft.loadPoints[0]!,
      name: 'Normal-only tank',
      defaultQuantity: 30,
      allowableCategories: ['Normal'],
    })
    store.loadProfile(aircraft)
    const { wrapper, values, cg, hasArrival } = mountPlanned()
    await wrapper.get('#fe-method').setValue(method)
    if (method === 'direct') {
      await wrapper.get('#fe-direct-trip').setValue('20')
    } else {
      await wrapper.get('#fe-consumption').setValue('10')
      await wrapper.get('#fe-trip').setValue('120')
      await wrapper.get('#fe-reserve').setValue('30')
    }
    expect(values()).toEqual(['620.0 kg', '20.0 kg', '600.0 kg', '40.0 kg'])
    expect(cg()).toBeUndefined()
    expect(wrapper.text()).toContain('Choose an explicit named burn sequence')
    store.changeCertificationCategory('Utility')
    await nextTick()
    expect(values()).toEqual(['600.0 kg', '20.0 kg', '580.0 kg', '20.0 kg'])
    expect(cg()).toBeDefined()
    store.updateStationWeight(1, NaN)
    await nextTick()
    expect(values()).toEqual(['600.0 kg', '20.0 kg', '580.0 kg', '20.0 kg'])
    store.changeCertificationCategory('Normal')
    await nextTick()
    expect(hasArrival()).toBe(false)
  })
  it.each(['duration', 'direct'])(
    'invalidates arrival on non-fuel failures in %s mode',
    async (method) => {
      const store = useMassBalanceStore()
      const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
      aircraft.loadPoints.push({
        ...aircraft.loadPoints[0]!,
        name: 'Payload',
        fuelTank: null,
        defaultQuantity: 60,
      })
      store.loadProfile(aircraft)
      const { wrapper, value, hasArrival } = mountPlanned()
      await wrapper.get('#fe-method').setValue(method)
      if (method === 'direct') {
        await wrapper.get('#fe-direct-trip').setValue('10')
      } else {
        for (const id of ['consumption', 'trip', 'reserve'])
          await wrapper.get(`#fe-${id}`).setValue('10')
      }
      const mass = () => value('Estimated arrival mass')!
      const before = mass()
      store.updateStationWeight(1, 70)
      await nextTick()
      expect(mass()).not.toBe(before)
      for (const invalid of [NaN, -1, Infinity, 101]) {
        store.updateStationWeight(1, invalid)
        await nextTick()
        expect(hasArrival()).toBe(false)
        expect(wrapper.text()).toContain('Arrival estimate unavailable')
      }
      store.updateStationWeight(1, 60)
      await nextTick()
      expect(mass()).toBe(before)
      store.aircraft!.loadPoints[0]!.unit = 'unsupported'
      await nextTick()
      expect(hasArrival()).toBe(false)
      expect(wrapper.text()).toContain('unsupported fuel unit')
    },
  )
  it.each(['', '-1', 'NaN', 'Infinity', '0x10', '1e2', '9'.repeat(400)])(
    'invalidates a prior result for %s',
    async (raw) => {
      const { wrapper } = await setup()
      for (const id of ['consumption', 'trip', 'reserve'])
        await wrapper.get(`#fe-${id}`).setValue('10')
      expect(wrapper.find('[aria-label="Fuel planning results"]').exists()).toBe(true)
      await wrapper.get('#fe-trip').setValue(raw)
      expect(wrapper.find('[aria-label="Fuel planning results"]').exists()).toBe(false)
    },
  )
  it('dismisses the shortfall alert and shows it again when changed or recurring (REQ-UI-030)', async () => {
    const { store, wrapper } = await setup()
    const alert = () => wrapper.find('.dismissible-warning')
    const dismiss = () => alert().get('button').trigger('click')
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('0')
    await wrapper.get('#fe-reserve').setValue('300')
    expect(alert().attributes('role')).toBe('alert')
    expect(alert().get('strong').text()).toBe('WARNING')
    expect(alert().text()).toContain('WARN-FE-001')
    const notifications = JSON.stringify(store.notifications)
    const canExport = () => !store.hasErrorNotification && !store.hasCriticalNotification
    const gate = canExport()
    await dismiss()
    expect(alert().exists()).toBe(false)
    expect(JSON.stringify(store.notifications)).toBe(notifications)
    expect(canExport()).toBe(gate)
    expect(store.notifications.some(n => n.id === 'WARN-FE-001')).toBe(true)
    expect(wrapper.text()).toContain('reserve alone')
    await wrapper.get('#fe-reserve').setValue('360')
    expect(alert().exists()).toBe(true)
    await dismiss()
    await wrapper.get('#fe-reserve').setValue('30')
    await wrapper.get('#fe-reserve').setValue('360')
    expect(alert().exists()).toBe(true)
    await dismiss()
    wrapper.unmount()
  })
  it('shows each warning once and keeps the warned row marker (#1627)', async () => {
    const { store, wrapper, row } = await setup()
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('211')
    await wrapper.get('#fe-reserve').setValue('30')
    const text = wrapper.get('[aria-label="Fuel planning results"]').text()
    expect(text.split('WARN-FE-001')).toHaveLength(2)
    expect(row('Required fuel')!.warnings).toContainEqual(expect.stringContaining('WARN-FE-001'))
    expect(row('Fuel shortfall')!.warnings).toContainEqual(expect.stringContaining('WARN-FE-001'))
    expect(store.notifications.filter(n => n.id === 'WARN-FE-001')).toHaveLength(1)
    wrapper.unmount()
  })
  it('renders equality and reserve-only insufficiency without a success claim (REQ-FE-003)', async () => {
    const { wrapper } = await setup()
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('240')
    await wrapper.get('#fe-reserve').setValue('0')
    expect(wrapper.text()).toContain('Zero margin')
    expect(wrapper.text()).not.toContain('WARN-FE-001')
    await wrapper.get('#fe-trip').setValue('0')
    await wrapper.get('#fe-reserve').setValue('241')
    expect(wrapper.text()).toContain('reserve alone')
    expect(wrapper.text()).toContain('WARN-FE-001')
  })
  it('selects direct fuel without duration prerequisites and clears hidden inputs on switches', async () => {
    const { wrapper, values, hasArrival } = await setup()
    for (const id of ['consumption', 'trip', 'reserve'])
      await wrapper.get(`#fe-${id}`).setValue('10')
    await wrapper.get('#fe-method').setValue('direct')
    expect(hasArrival()).toBe(false)
    expect(wrapper.text()).toContain('explicit nonnegative Trip Fuel')
    expect(wrapper.find('#fe-consumption').exists()).toBe(false)
    await wrapper.get('#fe-direct-trip').setValue('20')
    expect(values()[3]).toBe('20.0 kg')
    for (const text of [
      'Total endurance',
      'Required reserve fuel',
      'WARN-FE-001',
      'Zero margin',
      'Margin =',
    ])
      expect(wrapper.text()).not.toContain(text)
    await wrapper.get('#fe-method').setValue('duration')
    expect(hasArrival()).toBe(false)
    expect(wrapper.get<HTMLInputElement>('#fe-consumption').element.value).toBe('')
    await wrapper.get('#fe-method').setValue('direct')
    expect(wrapper.get<HTMLInputElement>('#fe-direct-trip').element.value).toBe('')
    expect(hasArrival()).toBe(false)
  })
  it('direct zero/full fuel retains unusable mass, recomputes current loading and resets aircraft', async () => {
    const store = useMassBalanceStore()
    const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
    aircraft.sourceUnit = 'kg'
    aircraft.weighingReports[0]!.basicEmptyMass = 560
    store.loadProfile(aircraft)
    const { wrapper, values } = mountPlanned()
    expect(wrapper.get<HTMLSelectElement>('#fe-method').element.value).toBe('')
    await wrapper.get('#fe-method').setValue('direct')
    const input = wrapper.get('#fe-direct-trip')
    await input.setValue('0')
    expect(values()).toEqual(['600.0 kg', '0.0 kg', '600.0 kg', '40.0 kg'])
    await input.setValue('40')
    expect(values()).toEqual(['600.0 kg', '40.0 kg', '560.0 kg', '0.0 kg'])
    await input.setValue('40.001')
    expect(values()).toEqual([])
    expect(wrapper.text()).toContain('Trip fuel exceeds available usable fuel')
    await input.setValue('20')
    store.updateStationWeight(0, 60)
    await nextTick()
    expect(values()).toEqual(['610.0 kg', '20.0 kg', '590.0 kg', '30.0 kg'])
    store.activeCategory = null
    await nextTick()
    expect(values()).toEqual([])
    store.activeCategory = aircraft.certificationCategories[0]!.category
    await nextTick()
    expect(values()).toEqual(['610.0 kg', '20.0 kg', '590.0 kg', '30.0 kg'])
    store.lastResult = null
    await nextTick()
    expect(values()).toEqual([])
    expect(wrapper.text()).toContain('Valid current Mass & Balance loading is required')
    store.loadProfile({ ...aircraft, id: 'next' })
    await nextTick()
    expect(wrapper.get<HTMLSelectElement>('#fe-method').element.value).toBe('')
    await wrapper.get('#fe-method').setValue('direct')
    expect(wrapper.get<HTMLInputElement>('#fe-direct-trip').element.value).toBe('')
    wrapper.unmount()
    expect(mount(FuelEnduranceCard).get<HTMLSelectElement>('#fe-method').element.value).toBe('')
  })
  it.each(['', '-1', 'NaN', 'Infinity', '0x10', '1e2', '2kg', '9'.repeat(400)])(
    'direct mode rejects %s after a valid result',
    async (raw) => {
      const { wrapper } = await setup()
      await wrapper.get('#fe-method').setValue('direct')
      await wrapper.get('#fe-direct-trip').setValue('20')
      expect(wrapper.find('[data-testid="arrival-fuel"]').exists()).toBe(true)
      await wrapper.get('#fe-direct-trip').setValue(raw)
      expect(wrapper.find('[data-testid="arrival-fuel"]').exists()).toBe(false)
      expect(wrapper.text()).toContain('explicit nonnegative Trip Fuel')
    },
  )
  it('blocks direct planning for electric inventory', async () => {
    const { store, wrapper } = await setup()
    await wrapper.get('#fe-method').setValue('direct')
    await wrapper.get('#fe-direct-trip').setValue('20')
    store.aircraft!.powertrain = 'electric'
    await nextTick()
    expect(wrapper.find('[data-testid="arrival-fuel"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Combustion aircraft required')
    expect(wrapper.get('fieldset').attributes('disabled')).toBeDefined()
  })
  it.each(['duration', 'direct'])(
    'recomputes CG and retains mass for unsupported tanks in %s mode',
    async (method) => {
      const store = useMassBalanceStore()
      const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
      aircraft.sourceUnit = 'kg'
      aircraft.weighingReports[0]!.basicEmptyMass = 560
      aircraft.weighingReports[0]!.emptyCg = 2
      store.loadProfile(aircraft)
      const { wrapper, value, cg } = mountPlanned()
      await wrapper.get('#fe-method').setValue(method)
      if (method === 'direct') await wrapper.get('#fe-direct-trip').setValue('20')
      else {
        await wrapper.get('#fe-consumption').setValue('10')
        await wrapper.get('#fe-trip').setValue('120')
        await wrapper.get('#fe-reserve').setValue('30')
      }
      expect(cg()).toBe('1.966 m')
      // Existing M&B alerts remain in the store while this is arithmetic only.
      expect(store.hasCriticalNotification).toBe(true)
      store.updateStationWeight(0, 60)
      await nextTick()
      expect(cg()).toBe('1.949 m')
      store.resetPayload()
      await nextTick()
      expect(cg()).toBe('1.966 m')
      store.aircraft!.loadPoints[0]!.armLookup = [
        { massOrVolume: 0, moment: 0 },
        { massOrVolume: 100, moment: 100 },
      ]
      store.updateStationWeight(0, 50)
      await nextTick()
      expect(cg()).toBeUndefined()
      expect(wrapper.text()).toContain('both a fixed arm and a lookup table')
      expect(value('Estimated arrival mass')).toBe('580.0 kg')
      store.aircraft!.loadPoints[0]!.armLookup = []
      store.updateStationWeight(0, 50)
      await nextTick()
      expect(cg()).toBe('1.966 m')
      store.lastResult!.takeoffCenterOfGravityPoint.moment = NaN
      await nextTick()
      expect(cg()).toBeUndefined()
      expect(wrapper.text()).toContain('valid and consistent')
      await wrapper.get('#fe-method').setValue(method === 'direct' ? 'duration' : 'direct')
      expect(cg()).toBeUndefined()
    },
  )
  it.each([
    ['m', 1.0004, '1.000'], ['m', 1.0006, '1.001'], ['m', 2, '2.000'],
    ['in', 0.0254 * 40.004, '40.00'], ['in', 0.0254 * 40.006, '40.01'],
    ['ft', 0.3048 * 2.0004, '2.000'], ['ft', 0.3048 * 2.0006, '2.001'],
  ] as const)('shows the arrival CG in %s from the unrounded metre value (%s m -> %s)', (unit, m, expected) => {
    useLoadedUnitPreferences().set('resultArm', unit)
    expect(useFuelPlanning().arrivalCgDisplay(m)).toEqual({ value: expected, unit })
  })
  it('states the tank-load reason once and no burn path without an arrival estimate', async () => {
    const { store, wrapper } = await setup()
    const burnPath = () => wrapper.find('[data-testid="trip-path"]')
    expect(burnPath().exists()).toBe(false)
    store.updateStationWeight(0, NaN)
    await nextTick()
    expect(wrapper.text().split('enter a tank load').length - 1).toBe(1)
    store.updateStationWeight(0, 50)
    await nextTick()
    expect(burnPath().exists()).toBe(false)
  })
  it.each(['m', 'in', 'ft'] as const)('labels the briefing row with the %s arm selection', async (unit) => {
    const store = useMassBalanceStore()
    const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
    aircraft.sourceUnit = 'kg'
    aircraft.weighingReports[0]!.basicEmptyMass = 560
    aircraft.weighingReports[0]!.emptyCg = 2
    store.loadProfile(aircraft)
    useLoadedUnitPreferences().set('resultArm', unit)
    const planning = useFuelPlanning()
    const wrapper = mount(FuelEnduranceCard, { props: { planning } })
    await wrapper.get('#fe-method').setValue('direct')
    await wrapper.get('#fe-direct-trip').setValue('20')
    const cgM = (planning.arrivalCg.value as { arrivalCgM: number }).arrivalCgM
    const shown = planning.arrivalCgDisplay(cgM)
    const row = planning.presentation.value.rows.find(r => r.label === 'Estimated arrival CG')!
    expect(row.value).toBe(unit === 'm' ? `${cgM.toFixed(3)} m` : `${cgM.toFixed(3)} m (${shown.value} ${unit})`)
  })
  it('labels arrival CG in metres and separates arrival from the full-burn endpoint', async () => {
    const store = useMassBalanceStore()
    const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
    aircraft.sourceUnit = 'kg'
    aircraft.weighingReports[0]!.basicEmptyMass = 560
    aircraft.weighingReports[0]!.emptyCg = 2
    store.loadProfile(aircraft)
    const { wrapper, cg } = mountPlanned()
    await wrapper.get('#fe-method').setValue('direct')
    const boundary = 'Separate from the M&B all-usable-burned landing point'
    const text = () => wrapper.text().replace(/\s+/g, ' ')
    expect(cg()).toBeUndefined()
    await wrapper.get('#fe-direct-trip').setValue('20')
    expect(cg()).toMatch(/ m$/)
    expect(text()).toContain(boundary)
    // The single help fold keeps the boundary text regardless of the estimate.
    await wrapper.get('#fe-direct-trip').setValue('')
    expect(cg()).toBeUndefined()
    expect(text()).toContain(boundary)
  })
  it.each(['duration', 'direct'])(
    'requires a sequence and recomputes both orders in %s',
    async (method) => {
      const store = useMassBalanceStore()
      const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
      aircraft.sourceUnit = 'kg'
      aircraft.weighingReports[0]!.basicEmptyMass = 560
      aircraft.weighingReports[0]!.emptyCg = 1080 / 560
      aircraft.loadPoints[0]!.defaultQuantity = 30
      aircraft.loadPoints.push({ ...structuredClone(aircraft.loadPoints[0]!), name: 'B', arm: 3 })
      aircraft.loadPoints.forEach((tank, i) => {
        tank.fuelTank!.burnSequences = [
          { sequenceName: 'A first', ordinalPosition: i + 1 },
          { sequenceName: 'B first', ordinalPosition: 2 - i },
        ]
      })
      const category = aircraft.certificationCategories[0]!
      aircraft.certificationCategories = [
        { ...category, category: 'Normal' },
        { ...category, category: 'Utility' },
      ]
      store.loadProfile(aircraft)
      const { wrapper, value, cg } = mountPlanned()
      await wrapper.get('#fe-method').setValue(method)
      if (method === 'direct') await wrapper.get('#fe-direct-trip').setValue('30')
      else {
        await wrapper.get('#fe-consumption').setValue('30')
        await wrapper.get('#fe-trip').setValue('60')
        await wrapper.get('#fe-reserve').setValue('10')
      }
      // Both M&B paths start at takeoff, independently of the arrival selection.
      const waypoints = () => store.lastResult!.burnPaths!.flatMap((path) => path.points.slice(1, -1))
      expect(waypoints().map(({ label, mass, moment }) => [label, mass, moment])).toEqual([
        ['A first #1', 580, 1140],
        ['B first #1', 580, 1100],
      ])
      expect(cg()).toBeUndefined()
      expect(value('Estimated arrival mass')).toBe('570.0 kg')
      expect(wrapper.get<HTMLSelectElement>('#fe-sequence').element.value).toBe('')
      await wrapper.get('#fe-sequence').setValue('A first')
      expect(cg()).toBe('1.947 m')
      await wrapper.get('#fe-sequence').setValue('B first')
      expect(cg()).toBe('1.912 m')
      await wrapper.get('#fe-sequence').setValue('A first')
      expect(cg()).toBe('1.947 m')
      await wrapper.get('#fe-sequence').setValue('B first')
      expect(cg()).toBe('1.912 m')
      store.updateStationWeight(0, 40)
      await nextTick()
      expect(cg()).toBe('1.897 m')
      store.changeCertificationCategory('Utility')
      await nextTick()
      expect(cg()).toBeUndefined()
      expect(wrapper.get<HTMLSelectElement>('#fe-sequence').element.value).toBe('')
      await wrapper.get('#fe-sequence').setValue('A first')
      expect(cg()).toBeDefined()
      store.aircraft!.loadPoints[1]!.fuelTank!.burnSequences = []
      await nextTick()
      expect(cg()).toBeUndefined()
      expect(value('Estimated arrival mass')).toBe('580.0 kg')
      await wrapper.get('#fe-sequence').setValue('A first')
      expect(cg()).toBeUndefined()
      expect(wrapper.text()).toContain('distinct positive integer positions')
      wrapper.unmount()
      const reopened = mount(FuelEnduranceCard)
      expect(reopened.get<HTMLSelectElement>('#fe-sequence').element.value).toBe('')
    },
  )
  it.each(['duration', 'direct'])(
    'computes single lookup-tank arrival CG and resets or recovers in %s mode',
    async (method) => {
      // Synthetic nonlinear total-moment table, zero unusable fuel; not aircraft data.
      const store = useMassBalanceStore()
      const aircraft = AircraftContextSchema.parse(syntheticFuelContext())
      aircraft.sourceUnit = 'kg'
      aircraft.weighingReports[0]!.basicEmptyMass = 560
      aircraft.weighingReports[0]!.emptyCg = 2
      const tank = aircraft.loadPoints[0]!
      tank.arm = null
      tank.fuelTank!.unusableFuel = 0
      tank.allowableCategories = ['Normal']
      tank.armLookup = [
        { massOrVolume: 0, moment: 0 },
        { massOrVolume: 10, moment: 10 },
        { massOrVolume: 30, moment: 60 },
        { massOrVolume: 50, moment: 150 },
      ]
      aircraft.loadPoints.push({
        ...structuredClone(tank),
        name: 'Utility-only lookup tank',
        defaultQuantity: 0,
        allowableCategories: ['Utility'],
      })
      const category = aircraft.certificationCategories[0]!
      aircraft.certificationCategories = [
        { ...category, category: 'Normal' },
        { ...category, category: 'Utility' },
      ]
      store.loadProfile(aircraft)
      store.updateStationWeight(0, 50)
      const { wrapper, value, cg } = mountPlanned()
      await wrapper.get('#fe-method').setValue(method)
      if (method === 'direct') await wrapper.get('#fe-direct-trip').setValue('10')
      else {
        await wrapper.get('#fe-consumption').setValue('10')
        await wrapper.get('#fe-trip').setValue('60')
        await wrapper.get('#fe-reserve').setValue('30')
      }
      // Profile edits in place recalculate only on a loading change.
      const reload = async () => {
        store.updateStationWeight(0, 49)
        store.updateStationWeight(0, 50)
        await nextTick()
      }
      // (1270 − (150 − 105)) / 600
      expect(cg()).toBe('2.042 m')
      expect(value('Estimated arrival mass')).toBe('600.0 kg')
      store.updateStationWeight(0, 30)
      await nextTick()
      // (1180 − (60 − 35)) / 580
      expect(cg()).toBe('1.991 m')
      // M&B itself blocks a load beyond the table, so no arrival output remains.
      store.updateStationWeight(0, 60)
      await nextTick()
      expect(store.lastResult).toBeNull()
      expect(cg()).toBeUndefined()
      expect(wrapper.text()).toContain(
        'Arrival estimate unavailable: Valid current Mass & Balance loading is required.',
      )
      expect(wrapper.text()).not.toContain('610.0 kg')
      await reload()
      expect(cg()).toBe('2.042 m')
      store.aircraft!.loadPoints[0]!.fuelTank!.unusableFuel = 10
      await reload()
      expect(cg()).toBe('2.059 m')
      expect(value('Estimated arrival mass')).toBe('590.0 kg')
      store.aircraft!.loadPoints[0]!.fuelTank!.unusableFuel = 0
      store.aircraft!.loadPoints[0]!.armLookup.reverse()
      await reload()
      // Unsorted geometry now blocks M&B itself before any arrival estimate.
      expect(store.lastResult).toBeNull()
      expect(cg()).toBeUndefined()
      expect(wrapper.text()).toContain('Valid current Mass & Balance loading is required.')
      store.aircraft!.loadPoints[0]!.armLookup.reverse()
      await reload()
      expect(cg()).toBe('2.042 m')
      store.changeCertificationCategory('Utility')
      await nextTick()
      expect(cg()).toBeUndefined()
      store.changeCertificationCategory('Normal')
      await reload()
      expect(cg()).toBe('2.042 m')
      store.aircraft!.loadPoints[1]!.allowableCategories = ['Normal']
      await reload()
      expect(cg()).toBeUndefined()
      expect(wrapper.text()).toContain('explicit named burn sequence')
      store.aircraft!.loadPoints[1]!.allowableCategories = ['Utility']
      await reload()
      expect(cg()).toBe('2.042 m')
      await wrapper.get('#fe-method').setValue(method === 'direct' ? 'duration' : 'direct')
      expect(cg()).toBeUndefined()
    },
  )
  it('treats equivalent direct trip fuel in kg, lb, L and US gal alike and never reinterprets the number', async () => {
    const { wrapper, values } = await setup()
    await wrapper.get('#fe-method').setValue('direct')
    const arrival = async (value: string, unit: string) => {
      await wrapper.get('#fe-direct-trip').setValue(value)
      await wrapper.get('select[aria-label="Trip Fuel unit"]').setValue(unit)
      return values()
    }
    const kg = await arrival('7.2', 'kg')
    expect(kg).toHaveLength(4)
    expect(await arrival('7.2', 'L')).not.toEqual(kg)
    expect((wrapper.get('#fe-direct-trip').element as HTMLInputElement).value).toBe('7.2')
    expect(await arrival(String(7.2 / 0.72), 'L')).toEqual(kg)
    expect(await arrival(String(7.2 / 0.72 / 3.785411784), 'USG')).toEqual(kg)
    expect(await arrival(String(7.2 / 0.45359237), 'lb')).toEqual(kg)
    expect(wrapper.get('[data-testid="fuel-density-used"]').text()).toContain('0.72 kg/L')
  })
  it('states the density used only with a planning method and a single known density', async () => {
    const { store, wrapper } = await setup()
    const density = () => wrapper.find('[data-testid="fuel-density-used"]')
    await wrapper.get('#fe-method').setValue('')
    expect(density().exists()).toBe(false)
    await wrapper.get('#fe-method').setValue('direct')
    expect(density().text()).toMatch(/^Fuel density 0\.72 kg\/L .+$/)
    const ctx = syntheticFuelContext()
    ctx.loadPoints[0]!.fuelTank!.permissibleFuelTypes = ['AvGas 100LL', 'Jet A-1']
    store.loadProfile(AircraftContextSchema.parse(ctx))
    await nextTick()
    expect(density().exists()).toBe(false)
    expect(wrapper.find('[data-testid="fuel-volume-unavailable"]').exists()).toBe(true)
  })
  it('disables volume units without a single known density', async () => {
    const { store, wrapper } = await setup()
    const ctx = syntheticFuelContext()
    ctx.loadPoints[0]!.fuelTank!.permissibleFuelTypes = ['AvGas 100LL', 'Jet A-1']
    store.loadProfile(AircraftContextSchema.parse(ctx))
    await wrapper.get('#fe-method').setValue('direct')
    const options = wrapper.findAll('select[aria-label="Trip Fuel unit"] option')
    expect(options.filter((o: { element: Element }) => (o.element as HTMLOptionElement).disabled).map((o: { text(): string }) => o.text())).toEqual(['L', 'US gal'])
    expect(wrapper.get('[data-testid="fuel-volume-unavailable"]').text()).toContain('different densities')
  })
  it('shows fuel volumes only after the volume unit is chosen and restores the choice', async () => {
    const { wrapper, row } = await setup()
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('120')
    await wrapper.get('#fe-reserve').setValue('30')
    const remaining = () => wrapper.get('[data-testid="arrival-fuel"]').text()
    expect(remaining()).not.toMatch(/\(.* (L|US gal)\)/)
    expect(row('Trip fuel')!.volume).toBeUndefined()
    useLoadedUnitPreferences().set('fuelVolume', 'L')
    await nextTick()
    expect(remaining()).toMatch(/kg \(\d+\.\d L\)/)
    expect(row('Trip fuel')!.volume).toMatch(/^ \(\d+\.\d L\)$/)
    expect(row('Usable fuel')!.volume).toMatch(/L\)$/)
    useLoadedUnitPreferences().set('fuelVolume', 'USG')
    await nextTick()
    expect(row('Required reserve fuel')).toMatchObject({ value: '5.0 kg', volume: ' (1.9 US gal)' })
    wrapper.unmount()
    setActivePinia(createPinia())
    expect(useLoadedUnitPreferences().preferences.fuelVolume).toBe('USG')
    localStorage.clear()
  })
  it('gives an empty entry the chosen unit and keeps a typed unit; calculation is unchanged', async () => {
    const { wrapper } = await setup()
    const unit = () => wrapper.get<HTMLSelectElement>('select[aria-label="Planned average consumption unit"]').element.value
    expect(unit()).toBe('kg')
    useLoadedUnitPreferences().set('fuelVolume', 'USG')
    await nextTick()
    expect(unit()).toBe('USG')
    await wrapper.get('#fe-consumption').setValue('10')
    useLoadedUnitPreferences().set('fuelVolume', 'L')
    await nextTick()
    expect(unit()).toBe('USG')
    // 10 US gal/h of 0.72 kg/L fuel; the verdict does not depend on the display unit.
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })
})

describe('reserve and extra fuel in both planning methods (REQ-FE-059..061)', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
  // 40 kg usable fuel on board.
  async function direct(trip = '29') {
    const store = useMassBalanceStore()
    store.loadProfile(AircraftContextSchema.parse(syntheticFuelContext()))
    const mounted = mountPlanned()
    await mounted.wrapper.get('#fe-method').setValue('direct')
    await mounted.wrapper.get('#fe-direct-trip').setValue(trip)
    return { store, ...mounted }
  }

  it('states no required fuel and no surplus until a reserve is entered, and takes 0', async () => {
    const { wrapper, value, planning } = await direct()
    expect(planning.need.value).toBeNull()
    expect(value('Required fuel')).toBeUndefined()
    expect(value('Remaining after required fuel')).toBeUndefined()
    await wrapper.get('#fe-reserve').setValue('0')
    expect(value('Required fuel')).toBe('29.0 kg')
    expect(value('Remaining after required fuel')).toBe('11.0 kg')
  })

  it('asks for the consumption only for a time, and counts the time at that consumption', async () => {
    const { wrapper, value, planning } = await direct('20')
    expect(wrapper.find('#fe-consumption').exists()).toBe(false)
    await wrapper.get('#fe-reserve-kind').setValue('time')
    await wrapper.get('#fe-reserve').setValue('45')
    expect(planning.reserveAddend.value.status).toBe('needs-consumption')
    expect(planning.need.value).toBeNull()
    await wrapper.get('#fe-consumption').setValue('12')
    expect(value('Required reserve fuel')).toBe('9.0 kg')
    expect(value('Reserve duration')).toBe('45 min')
    expect(value('Required fuel')).toBe('29.0 kg')
  })

  it('never reads a fuel quantity as minutes when the kind changes', async () => {
    const { wrapper, planning } = await direct()
    await wrapper.get('#fe-reserve').setValue('10')
    await wrapper.get('#fe-reserve-kind').setValue('time')
    expect(planning.reserve.value).toBe('')
    await wrapper.get('#fe-extra').setValue('5')
    await wrapper.get('#fe-extra-kind').setValue('time')
    expect(planning.extra.value).toBe('')
  })

  it('adds the extra to the need and leaves the arrival mass and takeoff mass unchanged', async () => {
    const { store, wrapper, value, values } = await direct('20')
    await wrapper.get('#fe-reserve').setValue('10')
    const before = values()
    const takeoff = store.lastResult!.takeoffCenterOfGravityPoint.mass
    await wrapper.get('#fe-extra').setValue('4')
    expect(value('Extra fuel')).toBe('4.0 kg')
    expect(value('Required fuel')).toBe('34.0 kg')
    expect(value('Remaining after required fuel')).toBe('6.0 kg')
    expect(values()).toEqual(before)
    expect(store.lastResult!.takeoffCenterOfGravityPoint.mass).toBe(takeoff)
  })

  it('withholds the need for an unusable extra instead of leaving it out', async () => {
    const { wrapper, value, planning } = await direct()
    await wrapper.get('#fe-reserve').setValue('5')
    await wrapper.get('#fe-extra').setValue('abc')
    expect(planning.need.value).toBeNull()
    expect(value('Remaining after required fuel')).toBeUndefined()
  })

  it('counts the extra in a duration plan, as time at the planned consumption', async () => {
    const { wrapper, value } = await direct()
    await wrapper.get('#fe-method').setValue('duration')
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('120')
    await wrapper.get('#fe-reserve').setValue('30')
    await wrapper.get('#fe-extra-kind').setValue('time')
    await wrapper.get('#fe-extra').setValue('60')
    expect(value('Extra duration')).toBe('60 min')
    expect(value('Required fuel')).toBe('35.0 kg')
    expect(value('Remaining after required fuel')).toBe('5.0 kg')
  })

  it.each(['#fe-reserve', '#fe-extra'])('explains an ambiguous %s although the arrival estimate stands (REQ-FE-056)', async (field) => {
    const { wrapper, planning, hasArrival } = await direct()
    await wrapper.get('#fe-reserve').setValue('5')
    await wrapper.get(field).setValue('1,500')
    expect(hasArrival()).toBe(true)
    expect(planning.need.value).toBeNull()
    expect(wrapper.text()).toContain('ambiguous')
  })

  it('warns of a shortfall in the direct method too', async () => {
    const { store, wrapper, value } = await direct()
    const warned = () => store.notifications.some((n) => n.id === 'WARN-FE-001')
    await wrapper.get('#fe-reserve').setValue('11')
    expect(warned()).toBe(false)
    await wrapper.get('#fe-extra').setValue('1')
    expect(warned()).toBe(true)
    expect(value('Fuel shortfall')).toBe('1.0 kg')
  })
})

describe('fuel help fold', () => {
  it('renders one Fuel planning help with the suitability disclaimer', async () => {
    setActivePinia(createPinia())
    const wrapper = mount(FuelEnduranceCard)
    await wrapper.get('#fe-method').setValue('duration')
    expect(wrapper.findAll('details.input-help')).toHaveLength(1)
    expect(wrapper.get('details.input-help summary').attributes('aria-label')).toBe('Fuel planning help')
    expect(wrapper.get('details.input-help').text()).toContain('Does not determine operational or landing suitability.')
    expect(wrapper.get('details.input-help').text()).toContain('Endurance = usable kg')
  })

  it('shows the German help for both planning methods', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE')
    setActivePinia(createPinia())
    const wrapper = mount(FuelEnduranceCard)
    const help = () => wrapper.get('details.input-help')
    expect(help().get('summary').attributes('aria-label')).toBe('Kraftstoffplanung help')
    expect(help().findAll('li')).toHaveLength(6)
    expect(help().text()).toContain('ein vorgeschriebenes Minimum wird nicht vorgegeben.')
    await wrapper.get('#fe-method').setValue('duration')
    expect(help().findAll('li')).toHaveLength(6)
    expect(help().text()).toContain('Die Eignung für Betrieb oder Landung wird nicht beurteilt.')
    vi.restoreAllMocks()
  })
})

describe('conservative fuel display rounding', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('rounds trip, reserve and required fuel up, endurance and margin down, keeping entered inputs', async () => {
    const store = useMassBalanceStore()
    store.loadProfile(AircraftContextSchema.parse(syntheticFuelContext()))
    const { wrapper, value, planning } = mountPlanned()
    await wrapper.get('#fe-method').setValue('duration')
    await wrapper.get('#fe-consumption').setValue('7')
    await wrapper.get('#fe-trip').setValue('13')
    await wrapper.get('#fe-reserve').setValue('7')
    const rows = Object.fromEntries(planning.presentation.value.rows.map((entry) => [entry.label, entry.value]))
    // 40 kg usable: endurance 342.857 min, trip 1.5166 kg, reserve 0.8166 kg, required 2.3333 kg, margin 37.6666 kg
    expect(rows['Total endurance']).toBe('342.8 min')
    expect(rows['Trip fuel']).toBe('1.6 kg')
    expect(rows['Required reserve fuel']).toContain('0.9 kg')
    expect(rows['Required fuel']).toBe('2.4 kg')
    expect(rows['Remaining after required fuel']).toBe('37.6 kg')
    expect(value('Usable fuel')).toBe('40.0 kg')
  })
  it('shows a positive shortfall below 0.1 kg as <0.1 kg', async () => {
    useMassBalanceStore().loadProfile(AircraftContextSchema.parse(syntheticFuelContext()))
    const { wrapper, value } = mountPlanned()
    await wrapper.get('#fe-method').setValue('duration')
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-trip').setValue('239.99')
    await wrapper.get('#fe-reserve').setValue('0')
    expect(value('Fuel shortfall')).toBeUndefined()
    // 40 kg usable, required 40.0017 kg: a positive shortfall is never shown as 0.0
    await wrapper.get('#fe-trip').setValue('240.01')
    expect(value('Fuel shortfall')).toBe('<0.1 kg')
  })
})

describe('ambiguous fuel inputs', () => {
  it.each(['#fe-consumption', '#fe-trip', '#fe-reserve', '#fe-direct-trip'])('rejects %s and accepts unambiguous decimals', async (field) => {
    setActivePinia(createPinia())
    useMassBalanceStore().loadProfile(AircraftContextSchema.parse(syntheticFuelContext()))
    const wrapper = mount(FuelEnduranceCard)
    await wrapper.get('#fe-method').setValue(field === '#fe-direct-trip' ? 'direct' : 'duration')
    if (field !== '#fe-direct-trip') {
      await wrapper.get('#fe-consumption').setValue('10')
      await wrapper.get('#fe-trip').setValue('12')
      await wrapper.get('#fe-reserve').setValue('12')
    }
    await wrapper.get(field).setValue('1,200')
    expect(wrapper.text()).toContain('decimal separator or a thousands separator')
    expect(wrapper.find('[aria-label="Fuel planning results"]').exists()).toBe(false)
    for (const value of ['12,5', '12,50', '12.500']) {
      await wrapper.get(field).setValue(value)
      expect(wrapper.text()).not.toContain('decimal separator or a thousands separator')
      expect(wrapper.find('[aria-label="Fuel planning results"]').exists()).toBe(true)
    }
    wrapper.unmount()
  })
})
