import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { AircraftContextSchema } from '@/modules/mass-balance/data/aircraft-context.schema'
import { syntheticFuelContext } from '../services/synthetic-fuel.fixture'
import { useElectricPlanning } from '../services/use-electric-planning'
import { useUnitPreferencesStore } from '@/modules/performance/stores/unit-preferences.store'
import { useFuelPlanning } from '../services/use-fuel-planning'
import { infoTerm } from '@/shared/i18n/info-terms'
import FuelEnduranceCard from './FuelEnduranceCard.vue'
import ElectricEnergyCard from './ElectricEnergyCard.vue'

describe('trip time helper in the fuel card', () => {
  beforeEach(() => setActivePinia(createPinia()))
  async function setup() {
    const store = useMassBalanceStore()
    store.loadProfile(AircraftContextSchema.parse(syntheticFuelContext()))
    const planning = useFuelPlanning()
    const wrapper = mount(FuelEnduranceCard, { props: { planning } })
    await wrapper.get('#fe-method').setValue('duration')
    return { store: planning, wrapper }
  }
  const result = (w: Awaited<ReturnType<typeof setup>>['wrapper']) => w.get('[data-testid="trip-time-result"]').text()
  const apply = (w: Awaited<ReturnType<typeof setup>>['wrapper']) => w.get('[data-testid="trip-time-apply"]').trigger('click')

  it('shows the rounded-up trip time but fills the duration only on apply', async () => {
    const { wrapper } = await setup()
    expect(result(wrapper)).toBe('Enter distance and ground speed.')
    expect(wrapper.get('[data-testid="trip-time-apply"]').attributes('disabled')).toBeDefined()
    await wrapper.get('#fe-helper-distance').setValue('101')
    await wrapper.get('#fe-helper-speed').setValue('120')
    expect(result(wrapper)).toBe('Trip time: 51 min (rounded up)')
    expect(wrapper.get<HTMLInputElement>('#fe-trip').element.value).toBe('')
    await apply(wrapper)
    expect(wrapper.get<HTMLInputElement>('#fe-trip').element.value).toBe('51')
  })

  it('is folded while empty and active once a distance or speed is filled', async () => {
    const { wrapper } = await setup()
    const fold = () => wrapper.get<HTMLDetailsElement>('details.advanced-section')
    expect(fold().get('summary').text()).toBe('Trip time from distance (optional)')
    expect(fold().element.open).toBe(false)
    await wrapper.get('#fe-helper-speed').setValue('100')
    expect(fold().element.open).toBe(true)
    expect(fold().get('summary').text()).toContain('active')
    expect(wrapper.get<HTMLInputElement>('#fe-trip').element.value).toBe('')
  })

  it('keeps the helper inputs when the duration is edited by hand', async () => {
    const { wrapper } = await setup()
    await wrapper.get('#fe-helper-distance').setValue('100')
    await wrapper.get('#fe-helper-speed').setValue('100')
    await apply(wrapper)
    await wrapper.get('#fe-trip').setValue('75')
    expect(wrapper.get<HTMLInputElement>('#fe-helper-distance').element.value).toBe('100')
    expect(wrapper.get<HTMLInputElement>('#fe-helper-speed').element.value).toBe('100')
  })

  it('converts units, accepts a decimal comma and treats empty as not zero', async () => {
    const { wrapper } = await setup()
    await wrapper.get('#fe-helper-distance').setValue('185,2')
    await wrapper.get('#fe-helper-speed').setValue('100')
    expect(result(wrapper)).toContain('Trip time: 112 min')
    await wrapper.get('select[aria-label="Trip distance unit"]').setValue('km')
    expect(result(wrapper)).toContain('Trip time: 60 min')
    await wrapper.get('select[aria-label="Planned ground speed unit"]').setValue('km/h')
    expect(result(wrapper)).toContain('Trip time: 112 min')
    await wrapper.get('#fe-helper-speed').setValue('')
    expect(result(wrapper)).toContain('Enter distance')
  })

  it('rejects zero speed, negative distance and ambiguous commas with the shared messages', async () => {
    const { wrapper, store } = await setup()
    await wrapper.get('#fe-helper-distance').setValue('10')
    await wrapper.get('#fe-helper-speed').setValue('0')
    expect(result(wrapper)).toContain('Enter distance')
    expect(store.validationNotifications.value.some(n => n.id === 'ERR-SYS-001' && n.message.includes('fuelEndurance.groundSpeed (OUT_OF_RANGE)'))).toBe(true)
    await wrapper.get('#fe-helper-speed').setValue('100')
    await wrapper.get('#fe-helper-distance').setValue('-1')
    expect(result(wrapper)).toContain('Enter distance')
    expect(store.validationNotifications.value.some(n => n.message.includes('fuelEndurance.tripDistance (NOT_A_NUMBER)'))).toBe(true)
    await wrapper.get('#fe-helper-distance').setValue('1,500')
    expect(result(wrapper)).toContain('Enter distance')
    expect(store.validationNotifications.value.some(n => n.message.includes('fuelEndurance.tripDistance (AMBIGUOUS_DECIMAL)'))).toBe(true)
  })

  it('lists distance and ground speed in the results only while they explain the duration', async () => {
    const { wrapper, store } = await setup()
    await wrapper.get('#fe-consumption').setValue('10')
    await wrapper.get('#fe-reserve').setValue('30')
    await wrapper.get('#fe-helper-distance').setValue('100')
    await wrapper.get('#fe-helper-speed').setValue('120')
    await apply(wrapper)
    const rows = () => Object.fromEntries(store.presentation.value.rows.map(r => [r.label, r.value]))
    expect(wrapper.get<HTMLInputElement>('#fe-trip').element.value).toBe('50')
    expect(rows()['Trip distance']).toBe('100 nm')
    expect(rows()['Ground speed']).toBe('120 kt')
    await wrapper.get('#fe-trip').setValue('55')
    expect(rows()['Trip distance']).toBeUndefined()
    expect(rows()['Ground speed']).toBeUndefined()
  })
})

describe('trip time helper in the electric card', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('applies explicitly, keeps inputs on manual edit, resets on aircraft change and lists values only when applied', async () => {
    const store = useMassBalanceStore()
    store.aircraft = { id: 'one', powertrain: 'electric', batteryPack: { usableEnergyKwh: 30, reserveFloorKwh: 5 } } as typeof store.aircraft
    const planning = useElectricPlanning()
    const wrapper = mount(ElectricEnergyCard, { props: { planning } })
    await wrapper.get('#energy-available').setValue('20')
    await wrapper.get('#energy-power').setValue('20')
    await wrapper.get('#energy-helper-distance').setValue('50')
    await wrapper.get('select[aria-label="Trip distance unit"]').setValue('km')
    await wrapper.get('#energy-helper-speed').setValue('50')
    await wrapper.get('select[aria-label="Planned ground speed unit"]').setValue('km/h')
    expect(wrapper.get('[data-testid="trip-time-result"]').text()).toContain('Trip time: 60 min')
    expect(planning.minutes.value).toBe('')
    await wrapper.get('[data-testid="trip-time-apply"]').trigger('click')
    expect(planning.minutes.value).toBe('60')
    expect(wrapper.text()).toContain('Trip distance50 km')
    expect(wrapper.text()).toContain('Ground speed50 km/h')
    await wrapper.get('#energy-trip').setValue('45')
    expect(planning.tripHelper.distance.value).toBe('50')
    expect(wrapper.text()).not.toContain('Trip distance50 km')
    store.aircraft = { ...store.aircraft!, id: 'two' }
    expect(planning.tripHelper.distance.value).toBe('')
    expect(planning.tripHelper.distanceUnit.value).toBe('nm')
  })
})

describe('trip time helper preferred units', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
  function setup() {
    useMassBalanceStore().loadProfile(AircraftContextSchema.parse(syntheticFuelContext()))
    const prefs = useUnitPreferencesStore()
    prefs.load()
    return prefs
  }
  it('starts empty entries in nm and kt, then in the saved preference', async () => {
    const prefs = setup()
    const planning = useFuelPlanning()
    expect(planning.tripHelper.distanceUnit.value).toBe('nm')
    expect(planning.tripHelper.speedUnit.value).toBe('kt')
    prefs.set('tripDistance', 'km')
    prefs.set('tripSpeed', 'm/s')
    expect(planning.tripHelper.distanceUnit.value).toBe('km')
    expect(planning.tripHelper.speedUnit.value).toBe('m/s')
  })
  it('keeps the unit of an entry with typed text and leaves the minutes unchanged', () => {
    const prefs = setup()
    const { tripHelper } = useFuelPlanning()
    tripHelper.distance.value = '100'
    tripHelper.speed.value = '100'
    const before = tripHelper.minutes.value
    prefs.set('tripDistance', 'mi')
    prefs.set('tripSpeed', 'mph')
    expect(tripHelper.distanceUnit.value).toBe('nm')
    expect(tripHelper.speedUnit.value).toBe('kt')
    expect(tripHelper.minutes.value).toBe(before)
  })
  it('keeps the saved units of a restored draft and applies the preference to an unsaved one', () => {
    const prefs = setup()
    prefs.set('tripDistance', 'km')
    const electric = useElectricPlanning()
    electric.tripHelper.restore({ distance: '50', distanceUnit: 'mi', speed: '100', speedUnit: 'mph' })
    expect(electric.tripHelper.distanceUnit.value).toBe('mi')
    expect(electric.tripHelper.speedUnit.value).toBe('mph')
    electric.tripHelper.restore()
    expect(electric.tripHelper.distanceUnit.value).toBe('km')
    expect(electric.tripHelper.speedUnit.value).toBe('kt')
  })
})

describe('trip time helper contextual help', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })
  const buttons = ['Trip distance info', 'Planned ground speed info', 'Apply trip time info']

  it.each(['en', 'de'] as const)('explains distance, ground speed and apply in %s', (locale) => {
    expect(infoTerm('tripDistance', locale).explanation).not.toBe('')
    expect(infoTerm('tripGroundSpeed', locale).explanation).not.toBe('')
    expect(infoTerm('tripTimeApply', locale).explanation).toMatch(locale === 'en' ? /No wind correction/ : /keine Windkorrektur/)
    expect(infoTerm('tripTimeApply', 'de').label).not.toBe(infoTerm('tripTimeApply', 'en').label)
  })

  it('offers a help button per control without changing the control labels', async () => {
    useMassBalanceStore().loadProfile(AircraftContextSchema.parse(syntheticFuelContext()))
    const wrapper = mount(FuelEnduranceCard, { props: { planning: useFuelPlanning() }, attachTo: document.body })
    await wrapper.get('#fe-method').setValue('duration')
    for (const name of buttons) {
      const button = wrapper.get(`button[aria-label="${name}"]`)
      await button.trigger('click')
      expect(button.attributes('aria-expanded')).toBe('true')
    }
    expect(wrapper.get('label[for="fe-helper-distance"]').text()).toBe('Trip distance (nm)')
    expect(wrapper.get('label[for="fe-helper-speed"]').text()).toBe('Planned ground speed (kt)')
    expect(wrapper.get('[data-testid="trip-time-apply"]').text()).toBe('Apply trip time to planned flight duration')
    wrapper.unmount()
  })
})
