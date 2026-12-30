import { nextTick, watch } from 'vue'
import type { FlightPrepDraft } from '@/core/domain/flightprep-draft.schema'
import type { QnhUnit } from '@/core/logic/pressure-altitude'
import { plainCopy } from '@/shared/composables/useDemoScratch'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { resetQuantity, useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import type { ElectricPlanning } from '@/modules/fuel-endurance/services/use-electric-planning'
import type { FuelPlanning } from '@/modules/fuel-endurance/services/use-fuel-planning'
import type { PerformanceStep } from '@/modules/performance/composables/performance-step'
import { emptyCorrectionInputs, defaultSafetyFactors } from '@/modules/performance/services/corrected-distances'
import { emptyObstacleInput } from '@/modules/performance/services/obstacle-constraint'
import { OPERATIONS } from '@/core/logic/performance.correction-sources'
import { useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useFlightPrepDraftStore } from '@/stores/flightprep-draft.store'

type Fields = Pick<FlightPrepDraft, 'fuel' | 'electric' | 'weather' | 'weatherDetails' | 'performance'>

function collect(fuel: FuelPlanning, step: PerformanceStep, electric: ElectricPlanning, isElectric: boolean): Fields {
  const { pa } = step
  const weather = useWeatherInputsStore()
  return {
    weather: { temperature: weather.temperature, temperatureUnit: weather.temperatureUnit, ...(weather.sourceOf('temperature') ? { source: weather.sourceOf('temperature')! } : {}) },
    weatherDetails: { wind: { ...weather.wind }, windReference: weather.windReference, qnh: { ...weather.qnh }, sources: { ...(weather.sourceOf('wind') ? { wind: weather.sources.wind } : {}), ...(weather.sourceOf('qnh') ? { qnh: weather.sources.qnh } : {}) }, verified: { ...weather.verified } },
    fuel: isElectric ? { method: '', sequence: '', directTripFuel: '', consumption: '', trip: '', reserve: '' } : {
      method: fuel.method.value as Fields['fuel']['method'],
      sequence: fuel.sequence.value,
      directTripFuel: fuel.directTripFuel.value,
      directTripFuelUnit: fuel.directTripFuelUnit.value,
      consumption: fuel.consumption.value,
      consumptionUnit: fuel.consumptionUnit.value,
      trip: fuel.trip.value,
      tripHelper: fuel.tripHelper.entries(),
      reserve: fuel.reserve.value,
      // Written only when used, so a file without them stays readable by earlier versions.
      ...(fuel.taxi.value ? { taxi: fuel.taxi.value, taxiUnit: fuel.taxiUnit.value } : {}),
      ...(fuel.method.value === 'direct' && (fuel.reserve.value || fuel.reserveKind.value === 'time')
        ? { reserveKind: fuel.reserveKind.value, reserveUnit: fuel.reserveUnit.value } : {}),
      ...(fuel.extra.value ? { extra: fuel.extra.value, extraKind: fuel.extraKind.value, extraUnit: fuel.extraUnit.value } : {}),
    },
    ...(isElectric ? { electric: { available: electric.available.value, power: electric.power.value, minutes: electric.minutes.value, tripHelper: electric.tripHelper.entries(), reserveMinutes: electric.reserveMinutes.value } } : {}),
    performance: {
      temperature: step.temperature.value,
      temperatureUnit: step.temperatureUnit.value,
      pressureAltitude: {
        method: pa.method.value,
        direct: pa.direct.value,
        directUnit: pa.directUnit.value,
        qnh: pa.draft.qnh,
        qnhUnit: pa.draft.qnhUnit as QnhUnit,
        elevation: pa.draft.elevation,
        elevationUnit: pa.draft.elevationUnit as 'm' | 'ft',
      },
      corrections: {
        takeoff: { headwind: step.corrections.takeoff.headwind, slope: step.corrections.takeoff.slope },
        landing: { headwind: step.corrections.landing.headwind, slope: step.corrections.landing.slope },
      },
      safetyFactors: {
        takeoff: { ...step.safetyFactors.takeoff },
        landing: { ...step.safetyFactors.landing },
      },
      obstacle: { ...step.obstacle },
    },
  }
}

/** True when the pilot has entered nothing; units alone are preferences, not input. */
function isBlank(f: Fields): boolean {
  const { fuel, electric, weather, weatherDetails, performance: p } = f
  const blank = (...values: string[]) => values.every((v) => v === '')
  return (!weather || blank(weather.temperature)) && (!weatherDetails || blank(weatherDetails.wind.windDirection, weatherDetails.wind.windSpeed, weatherDetails.wind.gustSpeed, weatherDetails.qnh.qnh)) && (!electric || blank(electric.available, electric.power, electric.minutes, electric.tripHelper?.distance ?? '', electric.tripHelper?.speed ?? '', electric.reserveMinutes)) && blank(fuel.method, fuel.sequence, fuel.directTripFuel, fuel.consumption, fuel.trip, fuel.tripHelper?.distance ?? '', fuel.tripHelper?.speed ?? '', fuel.reserve, fuel.extra ?? '', fuel.taxi ?? '',
      p.temperature, p.pressureAltitude.method, p.pressureAltitude.direct, p.pressureAltitude.qnh, p.pressureAltitude.elevation,
      p.obstacle.height, p.obstacle.distance)
    && OPERATIONS.every((op) => blank(p.corrections[op].headwind, p.corrections[op].slope, p.safetyFactors[op].custom)
      && p.safetyFactors[op].preset === 'poh-afm')
}

/**
 * Autosaves the fuel and performance inputs per aircraft and restores them when
 * that aircraft is loaded. Restored text goes back through the ordinary input
 * validation; acknowledgements are never stored, and any restore changes the
 * inputs, which already invalidates a prior acknowledgement.
 */
export function useFlightPrepDraft(fuel: FuelPlanning, step: PerformanceStep, electric: ElectricPlanning) {
  const mb = useMassBalanceStore()
  const units = useLoadedUnitPreferences()
  const drafts = useFlightPrepDraftStore()

  function current(): FlightPrepDraft | null {
    // Never called with demo inputs: nothing is scheduled while a demo runs and starting one flushes first.
    if (!mb.aircraft) return null
    const fields = collect(fuel, step, electric, mb.aircraft?.powertrain === 'electric')
    return untouched(fields) ? null : { aircraftId: mb.aircraft.id, savedAt: new Date().toISOString(), ...fields }
  }

  /** True when a load differs from what loading or resetting leaves, so a preparation has begun. */
  const loadsChanged = () => mb.stations.some(({ index, weight }) => {
    const point = mb.aircraft?.loadPoints[index]
    return weight !== point?.defaultQuantity && weight !== resetQuantity(point)
  })

  /**
   * Nothing to keep. The aircraft's usual figures alone are no entry of the pilot; once a load or
   * any other entry is made they are kept with it, so a later profile change leaves them as they are.
   */
  function untouched(fields: Fields): boolean {
    const marked = fuel.fromAircraft.value
    if (!Object.values(marked).some(Boolean)) return isBlank(fields)
    const own = {
      ...fields.fuel,
      ...(marked.method ? { method: '' as const } : {}),
      ...(marked.taxi ? { taxi: '' } : {}),
      ...(marked.consumption ? { consumption: '' } : {}),
      ...(marked.reserve ? { reserve: '' } : {}),
    }
    return isBlank({ ...fields, fuel: own }) && !fuel.differsFromUsual() && !loadsChanged()
  }

  function apply(draft: FlightPrepDraft): void {
    const { fuel: f, performance: p } = draft
    // Method first: changing it clears the dependent fuel fields.
    const isElectric = mb.aircraft?.powertrain === 'electric'
    electric.available.value = isElectric ? draft.electric?.available ?? '' : ''
    electric.power.value = isElectric ? draft.electric?.power ?? '' : ''
    electric.minutes.value = isElectric ? draft.electric?.minutes ?? '' : ''
    electric.tripHelper.restore(isElectric ? draft.electric?.tripHelper : undefined)
    electric.reserveMinutes.value = isElectric ? draft.electric?.reserveMinutes ?? '' : ''
    fuel.method.value = isElectric ? '' : f.method
    fuel.sequence.value = !isElectric && fuel.sequences.value.includes(f.sequence) ? f.sequence : ''
    fuel.directTripFuel.value = isElectric ? '' : f.directTripFuel
    fuel.directTripFuelUnit.value = isElectric ? 'kg' : f.directTripFuelUnit ?? 'kg'
    fuel.consumption.value = isElectric ? '' : f.consumption
    fuel.consumptionUnit.value = isElectric ? 'kg' : f.consumptionUnit ?? 'kg'
    fuel.trip.value = isElectric ? '' : f.trip
    fuel.tripHelper.restore(isElectric ? undefined : f.tripHelper)
    fuel.taxi.value = isElectric ? '' : f.taxi ?? ''
    fuel.taxiUnit.value = isElectric ? 'kg' : f.taxiUnit ?? 'kg'
    // Kind before value: changing the kind clears the entry.
    fuel.reserveKind.value = isElectric ? 'fuel' : f.reserveKind ?? 'fuel'
    fuel.reserve.value = isElectric ? '' : f.reserve
    fuel.reserveUnit.value = isElectric ? 'kg' : f.reserveUnit ?? 'kg'
    fuel.extraKind.value = isElectric ? 'fuel' : f.extraKind ?? 'fuel'
    fuel.extra.value = isElectric ? '' : f.extra ?? ''
    fuel.extraUnit.value = isElectric ? 'kg' : f.extraUnit ?? 'kg'
    const weather = useWeatherInputsStore()
    weather.clear()
    if (draft.weather) {
      weather.temperature = draft.weather.temperature
      weather.temperatureUnit = draft.weather.temperatureUnit ?? '°C'
      if (draft.weather.source) weather.sources.temperature = { source: draft.weather.source, value: JSON.stringify([weather.temperature, weather.temperatureUnit]) }
      else delete weather.sources.temperature
    }
    if (draft.weatherDetails) {
      Object.assign(weather.wind, draft.weatherDetails.wind)
      weather.windReference = draft.weatherDetails.windReference ?? 'not-stated'
      Object.assign(weather.qnh, draft.weatherDetails.qnh)
      Object.assign(weather.sources, draft.weatherDetails.sources)
      for (const field of ['temperature', 'qnh', 'windDirection', 'windSpeed', 'gustSpeed'] as const) {
        const source = field === 'windDirection' || field === 'windSpeed' || field === 'gustSpeed' ? 'wind' : field
        if (draft.weatherDetails.verified[field] && (source === 'wind' ? weather.windFieldSource(field as 'windDirection' | 'windSpeed' | 'gustSpeed') : weather.sourceOf(source))) weather.verified[field] = true
      }
    }
    const { pa } = step
    step.temperature.value = p.temperature
    step.temperatureUnit.value = p.temperatureUnit ?? '°C'
    pa.method.value = p.pressureAltitude.method
    // Unit before text: a unit change converts the existing text.
    pa.directUnit.value = p.pressureAltitude.directUnit ?? 'ft'
    pa.direct.value = p.pressureAltitude.direct
    pa.draft.qnhUnit = p.pressureAltitude.qnhUnit
    pa.draft.qnh = p.pressureAltitude.qnh
    // Unit before text: a unit change converts the existing text.
    pa.draft.elevationUnit = p.pressureAltitude.elevationUnit
    pa.draft.elevation = p.pressureAltitude.elevation
    for (const op of OPERATIONS) {
      Object.assign(step.corrections[op], p.corrections[op], { windFactor: '', windSource: '' })
      Object.assign(step.safetyFactors[op], p.safetyFactors[op])
    }
    Object.assign(step.obstacle, p.obstacle)
    step.applyObstacleUnits()
  }

  /** Reset every covered input to its empty default; unit selectors follow the preferences. */
  function reset(): void {
    const { preferences } = units
    apply({
      aircraftId: '', savedAt: '',
      fuel: { method: '', sequence: '', directTripFuel: '', consumption: '', trip: '', reserve: '' },
      performance: {
        temperature: '',
        temperatureUnit: preferences.temperature,
        pressureAltitude: { method: '', direct: '', directUnit: preferences.pressureAltitude, qnh: '', qnhUnit: preferences.qnh, elevation: '', elevationUnit: preferences.fieldElevation },
        corrections: emptyCorrectionInputs(),
        safetyFactors: defaultSafetyFactors(),
        obstacle: emptyObstacleInput(),
      },
    })
    fuel.resetUnits()
    fuel.applyUsual()
    for (const op of OPERATIONS) Object.assign(step.corrections[op], { windAddend: '', surfaceFactor: '', surfaceAddend: '', surfaceSource: '', slopeFactor: '', slopeAddend: '', slopeSource: '' })
  }

  // After the loading code (profile, category, restored M&B session) has settled this tick.
  watch(() => mb.aircraft?.id, (id) => {
    drafts.cancelPendingSave()
    drafts.restored = null
    if (!id) return
    const draft = drafts.load(id)
    // Without a stored draft the previous aircraft's entries must not carry over.
    if (!draft) {
      reset()
      return
    }
    apply(draft)
    drafts.restored = { aircraftId: id, savedAt: draft.savedAt }
  }, { flush: 'post', immediate: true })

  // Entries typed just before switching belong to the aircraft they were typed for.
  watch(() => mb.aircraft?.id, () => drafts.flushPendingSave(), { flush: 'sync' })

  // Keep what was typed before the demo copy replaces the inputs; nothing is scheduled while it runs.
  watch(() => mb.isDemoActive, (active) => { if (active) drafts.flushPendingSave() }, { flush: 'sync' })

  watch(() => JSON.stringify([mb.aircraft?.id, loadsChanged(), collect(fuel, step, electric, mb.aircraft?.powertrain === 'electric')]), () => {
    const id = mb.aircraft?.id
    if (id && !mb.isDemoActive) drafts.scheduleSave(id, current())
  })

  /**
   * Everything this composable resets plus the performance entries that are not
   * drafted. The returned function puts it all back; one-off acknowledgements
   * are not part of it.
   */
  function capture(): () => Promise<void> {
    const weather = useWeatherInputsStore()
    const saved = plainCopy({
      fields: collect(fuel, step, electric, mb.aircraft?.powertrain === 'electric'),
      weather: { temperature: weather.temperature, temperatureUnit: weather.temperatureUnit, wind: weather.wind, windReference: weather.windReference, qnh: weather.qnh, sources: weather.sources, verified: weather.verified },
      configuration: step.manualConfiguration.value,
      corrections: step.corrections,
    })
    const pa = step.pa.snapshot()
    return async () => {
      apply({ aircraftId: '', savedAt: '', ...saved.fields })
      step.pa.restore(pa)
      // Values first: editing a field after its source is set would drop the source.
      weather.temperatureUnit = saved.weather.temperatureUnit
      weather.temperature = saved.weather.temperature
      Object.assign(weather.wind, saved.weather.wind)
      weather.windReference = saved.weather.windReference
      Object.assign(weather.qnh, saved.weather.qnh)
      weather.sources = saved.weather.sources
      weather.verified = saved.weather.verified
      // Last: changing any condition withdraws the pilot-entered factors.
      step.manualConfiguration.value = saved.configuration
      await nextTick()
      for (const op of OPERATIONS) Object.assign(step.corrections[op], saved.corrections[op])
    }
  }

  /** Confirmed destructive clear: stored draft and the inputs it filled. */
  function clearDraft(): void {
    if (mb.aircraft) drafts.clear(mb.aircraft.id)
    drafts.restored = null
    reset()
  }

  /** The entries as typed now, for a handover file. */
  function snapshotEntries(): Fields {
    const fields = collect(fuel, step, electric, mb.aircraft?.powertrain === 'electric')
    // Distance and ground speed travel only when they produced the duration.
    const unlessApplied = <T extends { tripHelper?: unknown }>(entries: T, applied: boolean): T => {
      const copy = { ...entries }
      if (!applied) delete copy.tripHelper
      return copy
    }
    const { weatherDetails: _weatherDetails, ...handoverFields } = fields
    return {
      ...handoverFields,
      fuel: unlessApplied(fields.fuel, fuel.tripHelper.applied.value),
      ...(fields.electric ? { electric: unlessApplied(fields.electric, electric.tripHelper.applied.value) } : {}),
    }
  }

  /** Put received entries into the inputs; the autosave then keeps them as this device's own draft. */
  function applyEntries(fields: Fields): void {
    apply({ aircraftId: '', savedAt: '', ...fields })
  }

  /** Every drafted entry as typed now. */
  function collectEntries(): Fields {
    return collect(fuel, step, electric, mb.aircraft?.powertrain === 'electric')
  }

  return { capture, clearDraft, snapshotEntries, applyEntries, collectEntries }
}
