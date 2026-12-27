import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { AircraftContextSchema } from '@/modules/mass-balance/data/aircraft-context.schema'
import { syntheticFuelContext } from '@/modules/fuel-endurance/services/synthetic-fuel.fixture'
import { useFuelPlanning } from '@/modules/fuel-endurance/services/use-fuel-planning'
import { usePerformanceStep } from '@/modules/performance/composables/performance-step'
import { massSourceFromText } from '@/modules/performance/services/poh-inspection'
import { useElectricPlanning } from '@/modules/fuel-endurance/services/use-electric-planning'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useUnitPreferencesStore } from '@/modules/performance/stores/unit-preferences.store'
import { useFlightPrepDraftStore } from '@/stores/flightprep-draft.store'
import { useFlightPrepDraft } from '../useFlightPrepDraft'

const KEY = 'aerodash:flightprep:draft'

function harness() {
  let api!: { electric: ReturnType<typeof useElectricPlanning>; fuel: ReturnType<typeof useFuelPlanning>; step: ReturnType<typeof usePerformanceStep>; draft: ReturnType<typeof useFlightPrepDraft> }
  const wrapper = mount(defineComponent({
    setup() {
      const fuel = useFuelPlanning()
      const source = massSourceFromText('', 'test')
      const step = usePerformanceStep(() => ({ ready: true, notReadyReason: '', profile: null, category: null, takeoff: source, landing: source }))
      const electric = useElectricPlanning()
      api = { electric, fuel, step, draft: useFlightPrepDraft(fuel, step, electric) }
      return () => null
    },
  }))
  return { wrapper, api }
}

function load(id: string) {
  const store = useMassBalanceStore()
  store.loadProfile({ ...AircraftContextSchema.parse(syntheticFuelContext()), id })
  return store
}

describe('flight preparation draft', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  async function enterAndSave() {
    load('plane-a')
    const { api, wrapper } = harness()
    await nextTick()
    api.fuel.method.value = 'duration'
    api.fuel.consumption.value = '10'
    api.fuel.trip.value = '120'
    api.fuel.reserve.value = '30'
    api.step.temperature.value = '15'
    api.step.pa.method.value = 'direct'
    api.step.pa.direct.value = '1500'
    api.step.corrections.takeoff.headwind = '5'
    api.step.safetyFactors.landing.preset = 'custom'
    api.step.safetyFactors.landing.custom = '1.5'
    api.step.obstacle.height = '50'
    api.step.obstacle.heightUnit = 'm'
    api.step.obstacle.distance = '600'
    api.step.obstacle.distanceUnit = 'ft'
    api.step.manualConfiguration.value = 'basic'
    await nextTick()
    vi.advanceTimersByTime(400)
    wrapper.unmount()
  }

  it('writes an entry still waiting for the debounce when the page is left', async () => {
    await enterAndSave()
    setActivePinia(createPinia())
    load('plane-a')
    const { api, wrapper } = harness()
    await nextTick()
    api.step.temperature.value = '16'
    await nextTick()
    window.dispatchEvent(new Event('pagehide'))
    expect(JSON.parse(localStorage.getItem(KEY)!).drafts['plane-a'].performance.temperature).toBe('16')
    wrapper.unmount()
    useFlightPrepDraftStore().$dispose()
  })

  it('restores a saved fuel entry unit when the preferred volume unit differs', async () => {
    load('plane-a')
    const { api, wrapper } = harness()
    await nextTick()
    useUnitPreferencesStore().set('fuelVolume', 'L')
    api.fuel.method.value = 'duration'
    expect(api.fuel.consumptionUnit.value).toBe('L')
    const entries = api.draft.snapshotEntries()
    useUnitPreferencesStore().set('fuelVolume', 'USG')
    api.draft.applyEntries(entries)
    expect(api.fuel.consumptionUnit.value).toBe('L')
    wrapper.unmount()
  })

  it('round-trips both temperature units and restores older entries as Celsius', async () => {
    load('plane-a')
    const { api, wrapper } = harness()
    await nextTick()
    const weather = useWeatherInputsStore()
    weather.copyRetrieved('temperature', { temperature: '59', temperatureUnit: '°F' }, 'Synthetic forecast')
    api.step.temperature.value = '68'; api.step.temperatureUnit.value = '°F'
    await nextTick(); vi.advanceTimersByTime(400)
    const entries = api.draft.snapshotEntries()
    expect(entries.weather).toEqual({ temperature: '59', temperatureUnit: '°F', source: 'Synthetic forecast' })
    expect(entries.performance.temperatureUnit).toBe('°F')
    api.draft.applyEntries({ ...entries, weather: { temperature: '15' }, performance: { ...entries.performance, temperature: '20', temperatureUnit: undefined } })
    expect(weather.temperatureUnit).toBe('°C')
    expect(api.step.temperatureUnit.value).toBe('°C')
    api.draft.applyEntries(entries)
    expect(weather.temperatureUnit).toBe('°F')
    expect(weather.sourceOf('temperature')).toBe('Synthetic forecast')
    expect(api.step.temperatureUnit.value).toBe('°F')
    wrapper.unmount()
  })

  it('restores copied weather and independent verification per aircraft', async () => {
    load('plane-a')
    const first = harness()
    await nextTick()
    const weather = useWeatherInputsStore()
    weather.copyRetrieved('temperature', { temperature: '15' }, 'METAR TEST')
    weather.copyRetrieved('qnh', { qnh: '1013' }, 'METAR TEST')
    weather.copyRetrieved('wind', { wind: { direction: '180', speed: '10', unit: 'kt', gust: '20' } }, 'METAR TEST')
    Object.assign(weather.verified, { temperature: true, windSpeed: true })
    await nextTick(); vi.advanceTimersByTime(400)
    expect(first.api.draft.snapshotEntries()).not.toHaveProperty('weatherDetails')
    first.wrapper.unmount()
    setActivePinia(createPinia())
    load('plane-a')
    const second = harness()
    await nextTick()
    const restored = useWeatherInputsStore()
    expect(restored.sourceOf('qnh')).toBe('METAR TEST')
    expect(restored.sourceOf('wind')).toBe('METAR TEST')
    expect(restored.verified).toEqual({ temperature: true, windSpeed: true })
    restored.wind.windSpeed = '11'
    expect(restored.verified.windSpeed).toBeUndefined()
    expect(restored.verified.temperature).toBe(true)
    second.wrapper.unmount()
  })

  it('saves per aircraft and restores after a reload without acknowledgements', async () => {
    await enterAndSave()
    const stored = JSON.parse(localStorage.getItem(KEY)!)
    expect(Object.keys(stored.drafts)).toEqual(['plane-a'])
    expect(JSON.stringify(stored)).not.toContain('basic')

    setActivePinia(createPinia())
    load('plane-a')
    const { api } = harness()
    await nextTick()
    expect(api.fuel.method.value).toBe('duration')
    expect(api.fuel.consumption.value).toBe('10')
    expect(api.fuel.trip.value).toBe('120')
    expect(api.fuel.reserve.value).toBe('30')
    expect(api.step.temperature.value).toBe('15')
    expect(api.step.pa.direct.value).toBe('1500')
    expect(api.step.corrections.takeoff.headwind).toBe('5')
    expect(api.step.safetyFactors.landing.custom).toBe('1.5')
    expect(api.step.obstacle).toEqual({ height: '50', heightUnit: 'm', distance: '600', distanceUnit: 'ft' })
    expect(api.step.presentation.value.notifications.map(n => n.id)).not.toContain('WARN-PF-001')
    expect(api.step.presentation.value.inputs).toContainEqual({ label: 'Unverified obstacle constraint', value: '50 m above the runway at 600 ft from the runway' })
    expect(api.step.manualConfiguration.value).toBe('')
    expect(api.step.extrapolationAcknowledged.value).toBe(false)
    expect(useFlightPrepDraftStore().restored?.aircraftId).toBe('plane-a')
  })

  it('restores a temperature typed in Performance as the active override over Weather', async () => {
    await enterAndSave()
    setActivePinia(createPinia())
    useWeatherInputsStore().temperature = '5'
    load('plane-a')
    const { api, wrapper } = harness()
    await nextTick()
    expect(api.step.temperatureResolved.value).toMatchObject({ value: '15', source: 'manual' })
    expect(api.step.corrections.takeoff.headwind).toBe('5')
    wrapper.unmount()
  })

  it('restores direct fuel and an available sequence, and clears a sequence that is no longer available', async () => {
    const context = syntheticFuelContext()
    const tank = context.loadPoints[0]!
    tank.fuelTank!.burnSequences = [{ sequenceName: 'Main', ordinalPosition: 1 }]
    context.loadPoints.push({ ...structuredClone(tank), name: 'Second tank' })
    const profile = { ...AircraftContextSchema.parse(context), id: 'plane-a' }
    load('plane-a').loadProfile(profile)
    const first = harness()
    await nextTick()
    first.api.fuel.method.value = 'direct'
    first.api.fuel.directTripFuel.value = '12'
    first.api.fuel.sequence.value = 'Main'
    await nextTick()
    vi.advanceTimersByTime(400)
    first.wrapper.unmount()

    setActivePinia(createPinia())
    load('plane-a').loadProfile(profile)
    const restored = harness()
    await nextTick()
    expect(restored.api.fuel.method.value).toBe('direct')
    expect(restored.api.fuel.directTripFuel.value).toBe('12')
    expect(restored.api.fuel.sequence.value).toBe('Main')
    restored.wrapper.unmount()

    setActivePinia(createPinia())
    load('plane-a')
    const unavailable = harness()
    await nextTick()
    expect(unavailable.api.fuel.method.value).toBe('direct')
    expect(unavailable.api.fuel.directTripFuel.value).toBe('12')
    expect(unavailable.api.fuel.sequence.value).toBe('')
  })

  async function reopened() {
    setActivePinia(createPinia())
    load('plane-a')
    const restored = harness()
    await nextTick()
    return restored
  }

  it('restores a reserve time and an extra of a direct plan with their kinds and units', async () => {
    load('plane-a')
    const first = harness()
    await nextTick()
    first.api.fuel.method.value = 'direct'
    first.api.fuel.directTripFuel.value = '12'
    first.api.fuel.reserveKind.value = 'time'
    first.api.fuel.reserve.value = '45'
    first.api.fuel.consumption.value = '10'
    first.api.fuel.extra.value = '3'
    first.api.fuel.extraUnit.value = 'lb'
    await nextTick()
    vi.advanceTimersByTime(400)
    first.wrapper.unmount()

    const { api } = await reopened()
    expect([api.fuel.reserveKind.value, api.fuel.reserve.value, api.fuel.extraKind.value, api.fuel.extra.value, api.fuel.extraUnit.value])
      .toEqual(['time', '45', 'fuel', '3', 'lb'])
    expect(api.fuel.need.value?.reserveKg).toBeCloseTo(7.5)
  })

  it('restores the taxi fuel with its unit', async () => {
    load('plane-a')
    const first = harness()
    await nextTick()
    first.api.fuel.method.value = 'direct'
    first.api.fuel.taxi.value = '4'
    first.api.fuel.taxiUnit.value = 'lb'
    await nextTick()
    vi.advanceTimersByTime(400)
    first.wrapper.unmount()

    const { api } = await reopened()
    expect([api.fuel.taxi.value, api.fuel.taxiUnit.value]).toEqual(['4', 'lb'])
  })

  it('opens a direct draft saved without reserve or extra unchanged, and asks for the reserve', async () => {
    load('plane-a')
    const first = harness()
    await nextTick()
    first.api.fuel.method.value = 'direct'
    first.api.fuel.directTripFuel.value = '12'
    await nextTick()
    vi.advanceTimersByTime(400)
    first.wrapper.unmount()
    const stored = JSON.parse(localStorage.getItem(KEY)!)
    const fuelEntries = stored.drafts['plane-a'].fuel
    expect(Object.keys(fuelEntries).filter((key) => /^(taxi|extra|reserve(Kind|Unit))/.test(key))).toEqual([])

    const { api } = await reopened()
    expect(api.fuel.directTripFuel.value).toBe('12')
    expect(api.fuel.reserve.value).toBe('')
    expect(api.fuel.extra.value).toBe('')
    expect(api.fuel.reserveAddend.value.status).toBe('none')
    expect(api.fuel.need.value).toBeNull()
  })

  it('saves and restores the trip time helper, and hands it over only once applied', async () => {
    load('plane-a')
    const { api, wrapper } = harness()
    await nextTick()
    api.fuel.method.value = 'duration'
    const helper = api.fuel.tripHelper
    helper.distance.value = '185,2'
    helper.distanceUnit.value = 'km'
    helper.speed.value = '100'
    helper.speedUnit.value = 'kt'
    await nextTick(); vi.advanceTimersByTime(400)
    const entries = api.draft.snapshotEntries()
    expect(JSON.parse(localStorage.getItem(KEY)!).drafts['plane-a'].fuel.tripHelper).toEqual({ distance: '185,2', distanceUnit: 'km', speed: '100', speedUnit: 'kt' })
    expect(entries.fuel.tripHelper).toBeUndefined()
    helper.apply()
    expect(api.fuel.trip.value).toBe('60')
    expect(api.draft.snapshotEntries().fuel.tripHelper).toEqual({ distance: '185,2', distanceUnit: 'km', speed: '100', speedUnit: 'kt' })
    api.fuel.trip.value = '70'
    expect(api.draft.snapshotEntries().fuel.tripHelper).toBeUndefined()
    expect(helper.distance.value).toBe('185,2')
    await nextTick(); vi.advanceTimersByTime(400)
    wrapper.unmount()

    setActivePinia(createPinia())
    load('plane-a')
    const restored = harness().api
    await nextTick()
    expect(restored.fuel.trip.value).toBe('70')
    expect(restored.fuel.tripHelper.entries()).toEqual({ distance: '185,2', distanceUnit: 'km', speed: '100', speedUnit: 'kt' })
    restored.draft.clearDraft()
    expect(restored.fuel.tripHelper.entries()).toEqual({ distance: '', distanceUnit: 'nm', speed: '', speedUnit: 'kt' })
  })

  it('restores electric text per aircraft and clears it on discard', async () => {
    const store = load('plane-a')
    store.aircraft!.powertrain = 'electric'
    const { api } = harness()
    await nextTick()
    api.electric.available.value = '22,5'
    api.electric.power.value = 'invalid'
    api.electric.minutes.value = '40'
    api.electric.reserveMinutes.value = '10'
    await nextTick()
    vi.advanceTimersByTime(400)
    const saved = JSON.parse(localStorage.getItem(KEY)!).drafts['plane-a']
    expect(saved.electric).toEqual({ available: '22,5', power: 'invalid', minutes: '40', tripHelper: { distance: '', distanceUnit: 'nm', speed: '', speedUnit: 'kt' }, reserveMinutes: '10' })
    expect(api.electric.presentation.value.reason).not.toBeNull()
    load('plane-b')
    await nextTick()
    expect(api.electric.available.value).toBe('')
    expect(api.draft.snapshotEntries().electric).toBeUndefined()
    load('plane-a').aircraft!.powertrain = 'electric'
    await nextTick()
    expect(api.electric.power.value).toBe('invalid')
    api.draft.clearDraft()
    expect(api.electric.available.value).toBe('')
  })

  it('keeps electric entries out of a demo and restores them after discard', async () => {
    const store = load('plane-a')
    store.aircraft!.powertrain = 'electric'
    const { api } = harness()
    await nextTick()
    api.electric.available.value = '20'
    api.electric.power.value = '12'
    api.electric.minutes.value = '45'
    api.electric.reserveMinutes.value = '15'
    await nextTick()
    store.enterDemo()
    api.electric.available.value = '29'
    api.electric.power.value = '99'
    await nextTick()
    vi.advanceTimersByTime(400)
    expect(JSON.parse(localStorage.getItem(KEY)!).drafts['plane-a'].electric.available).toBe('20')
    store.exitDemo()
    await nextTick()
    vi.advanceTimersByTime(400)
    expect(api.electric.available.value).toBe('20')
    expect(api.electric.power.value).toBe('12')
    expect(JSON.parse(localStorage.getItem(KEY)!).drafts['plane-a'].electric).toEqual({ available: '20', power: '12', minutes: '45', tripHelper: { distance: '', distanceUnit: 'nm', speed: '', speedUnit: 'kt' }, reserveMinutes: '15' })
  })

  it('retains earlier aircraft drafts when more than 50 are saved', async () => {
    await enterAndSave()
    const store = useFlightPrepDraftStore()
    const draft = store.load('plane-a')!
    for (let i = 0; i < 50; i++) store.save({ ...draft, aircraftId: `plane-${i}` })
    expect(store.load('plane-a')).toEqual(draft)
  })

  it('does not restore another aircraft\'s draft', async () => {
    await enterAndSave()
    setActivePinia(createPinia())
    load('plane-b')
    const { api } = harness()
    await nextTick()
    expect(api.fuel.method.value).toBe('')
    expect(useFlightPrepDraftStore().restored).toBeNull()
  })

  it('drops an invalid or tampered entry instead of applying it', async () => {
    await enterAndSave()
    const stored = JSON.parse(localStorage.getItem(KEY)!)
    stored.drafts['plane-a'].performance.pressureAltitude.elevationUnit = 'furlong'
    localStorage.setItem(KEY, JSON.stringify(stored))
    setActivePinia(createPinia())
    load('plane-a')
    const { api } = harness()
    await nextTick()
    expect(api.step.temperature.value).toBe('')
    expect(useFlightPrepDraftStore().restored).toBeNull()
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{"drafts":{}}').drafts['plane-a']).toBeUndefined()
  })

  it('treats corrupt storage as no draft', async () => {
    localStorage.setItem(KEY, '{not json')
    load('plane-a')
    const { api } = harness()
    await nextTick()
    expect(api.fuel.method.value).toBe('')
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('keeps out-of-range restored text blocked by the normal validation', async () => {
    await enterAndSave()
    const stored = JSON.parse(localStorage.getItem(KEY)!)
    stored.drafts['plane-a'].performance.temperature = '9999'
    localStorage.setItem(KEY, JSON.stringify(stored))
    setActivePinia(createPinia())
    load('plane-a')
    const { api } = harness()
    await nextTick()
    expect(api.step.temperature.value).toBe('9999')
    expect(api.step.temperatureWarnings.value.length).toBeGreaterThan(0)
  })

  it('clears the stored draft and the inputs', async () => {
    await enterAndSave()
    setActivePinia(createPinia())
    load('plane-a')
    const { api } = harness()
    await nextTick()
    api.draft.clearDraft()
    await nextTick()
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(api.fuel.method.value).toBe('')
    expect(api.step.temperature.value).toBe('')
    expect(api.step.safetyFactors.landing.preset).toBe('poh-afm')
    expect(useFlightPrepDraftStore().restored).toBeNull()
    vi.advanceTimersByTime(400)
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('never writes while a demo copy is active', async () => {
    const store = load('plane-a')
    const { api } = harness()
    await nextTick()
    store.enterDemo()
    api.step.temperature.value = '20'
    await nextTick()
    vi.advanceTimersByTime(400)
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('does not copy the previous aircraft\'s entries into an aircraft without a draft', async () => {
    const store = load('plane-a')
    const { api } = harness()
    await nextTick()
    api.fuel.method.value = 'duration'
    api.fuel.consumption.value = '10'
    api.step.temperature.value = '15'
    api.step.safetyFactors.landing.preset = 'custom'
    api.step.obstacle.height = '50'
    await nextTick()
    vi.advanceTimersByTime(400)

    store.loadProfile({ ...AircraftContextSchema.parse(syntheticFuelContext()), id: 'plane-b' })
    await nextTick()
    expect(api.fuel.method.value).toBe('')
    expect(api.fuel.consumption.value).toBe('')
    expect(api.step.temperature.value).toBe('')
    expect(api.step.safetyFactors.landing.preset).toBe('poh-afm')
    expect(api.step.obstacle.height).toBe('')
    vi.advanceTimersByTime(400)
    const stored = JSON.parse(localStorage.getItem(KEY)!)
    expect(Object.keys(stored.drafts)).toEqual(['plane-a'])
  })

  it('keeps the saved draft when a demo starts, including edits still waiting to be saved', async () => {
    const store = load('plane-a')
    const { api } = harness()
    await nextTick()
    api.step.temperature.value = '15'
    await nextTick()
    // Demo starts inside the debounce window.
    store.enterDemo()
    api.step.temperature.value = '40'
    api.fuel.consumption.value = '99'
    await nextTick()
    vi.advanceTimersByTime(400)
    expect(JSON.parse(localStorage.getItem(KEY)!).drafts['plane-a'].performance.temperature).toBe('15')

    store.exitDemo()
    await nextTick()
    vi.advanceTimersByTime(400)
    const draft = JSON.parse(localStorage.getItem(KEY)!).drafts['plane-a']
    expect(api.step.temperature.value).toBe('15')
    expect(draft.performance.temperature).toBe('15')
    expect(draft.fuel.consumption).toBe('')
  })

  it('saves entries typed just before switching aircraft for the aircraft they belong to', async () => {
    const store = load('plane-a')
    const { api } = harness()
    await nextTick()
    api.step.temperature.value = '15'
    await nextTick()
    store.loadProfile({ ...AircraftContextSchema.parse(syntheticFuelContext()), id: 'plane-b' })
    await nextTick()
    expect(api.step.temperature.value).toBe('')

    store.loadProfile({ ...AircraftContextSchema.parse(syntheticFuelContext()), id: 'plane-a' })
    await nextTick()
    expect(api.step.temperature.value).toBe('15')
    expect(Object.keys(JSON.parse(localStorage.getItem(KEY)!).drafts)).toEqual(['plane-a'])
  })

  it('keeps empty obstacle entries in the preferred units after loading, restoring and clearing (REQ-SYS-051)', async () => {
    const prefs = useUnitPreferencesStore()
    prefs.set('fieldElevation', 'm'); prefs.set('runwayDistance', 'ft')
    const preferred = { height: '', heightUnit: 'm', distance: '', distanceUnit: 'ft' }
    load('plane-a')
    const { api, wrapper } = harness()
    await nextTick()
    expect(api.step.obstacle).toEqual(preferred)

    // A typed value keeps its unit; the empty one is saved with the preference of that moment.
    api.step.obstacle.distance = '600'
    await nextTick(); vi.advanceTimersByTime(400)
    load('plane-b')
    await nextTick()
    expect(api.step.obstacle).toEqual(preferred)

    prefs.set('fieldElevation', 'ft'); prefs.set('runwayDistance', 'm')
    load('plane-a')
    await nextTick()
    expect(api.step.obstacle).toEqual({ height: '', heightUnit: 'ft', distance: '600', distanceUnit: 'ft' })

    api.draft.clearDraft()
    expect(api.step.obstacle).toEqual({ height: '', heightUnit: 'ft', distance: '', distanceUnit: 'm' })
    wrapper.unmount()
  })
})
