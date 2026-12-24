import { computed, nextTick, ref, type Ref } from 'vue'
import type { FlightPrepDraft } from '@/core/domain/flightprep-draft.schema'
import type { WindComponentInput } from '@/core/logic/wind-components'
import { returnTankLoads } from '@/modules/fuel-endurance/services/return-tank-loads'
import type { FuelPlanning } from '@/modules/fuel-endurance/services/use-fuel-planning'
import { loadReturnSlot, saveReturnSlot, type ReturnSlot } from '@/modules/flight-plan/services/return-slot.repository'
import { libraryKey } from '@/modules/flight-plan/services/aerodrome-summary'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useDestinationWeatherStore, useWeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { emptyCorrectionInputs } from '@/modules/performance/services/corrected-distances'
import { emptyObstacleInput } from '@/modules/performance/services/obstacle-constraint'

type Entries = Omit<FlightPrepDraft, 'aircraftId' | 'savedAt'>

export interface ReturnFlightDeps {
  fuelPlanning: FuelPlanning
  collectEntries: () => Entries
  applyEntries: (entries: Entries) => void
  windInput: Ref<WindComponentInput>
  emptyWind: () => WindComponentInput
  /** Drops what only belongs to the aerodromes and reports of the preparation being left. */
  resetTransient: () => void
}

/**
 * Plans the flight back from a completed preparation and switches between the two directions.
 * The direction not on screen is stored whole, so neither is lost by a reload.
 */
export function useReturnFlight(deps: ReturnFlightDeps) {
  const mb = useMassBalanceStore()
  const flightPlan = useFlightPlanStore()
  const runways = useManualRunwayStore()
  const slot = ref<ReturnSlot | null>(loadReturnSlot())
  const status = ref<'mbp.return.done' | 'mbp.return.switched' | 'mbp.return.failed' | 'mbp.return.restoreFailed' | null>(null)

  const loads = computed(() => {
    const arrival = deps.fuelPlanning.arrival.value
    return arrival?.ok ? returnTankLoads(mb.aircraft, mb.activeCategory, mb.stations, arrival.tripFuelKg, deps.fuelPlanning.sequence.value) : null
  })
  /** The route on screen already is the stored outbound flight reversed: planning again would replace the outbound. */
  function flyingBack(): boolean {
    const stored = slot.value
    if (stored?.holds !== 'outbound' || stored.session.aircraftId !== mb.aircraft?.id) return false
    const { departure, destination } = flightPlan
    return !!departure && !!destination && !!stored.plan.destination
      && libraryKey(departure.runway) === libraryKey(stored.plan.destination) && libraryKey(destination.runway) === libraryKey(stored.departure)
  }
  const offered = computed(() => !!mb.aircraft && mb.aircraft.powertrain !== 'electric' && !mb.isDemoActive
    && !flightPlan.local && !!flightPlan.departure && !!flightPlan.destination && !!deps.fuelPlanning.arrival.value?.ok
    && !flyingBack())
  const runwayBusy = () => !!(runways.editingLibrary || runways.enteringLeg || runways.hasUnsavedChanges)
  // Read only while the action is offered: the view must not follow every runway keystroke otherwise.
  const blocker = computed(() => {
    if (!offered.value) return null
    if (runwayBusy()) return 'mbp.return.runwayEdit' as const
    return loads.value && !loads.value.ok && loads.value.reason === 'sequence' ? 'mbp.return.sequence' as const : null
  })
  const asked = ref(false)
  /** The stored preparation the pilot is being asked to give up for a new return flight, if any. */
  const replacing = computed(() => asked.value && offered.value && !blocker.value ? slot.value : null)
  /** The stored direction of the loaded aircraft, if any. */
  const other = computed(() => !mb.isDemoActive && slot.value && slot.value.session.aircraftId === mb.aircraft?.id ? slot.value : null)

  function current(holds: ReturnSlot['holds']): ReturnSlot | null {
    const departure = flightPlan.departure
    if (!mb.aircraft || !mb.activeCategory || !departure) return null
    const savedAt = new Date().toISOString()
    return {
      version: 1,
      holds,
      departure: { aerodrome: departure.runway.aerodrome, designator: departure.runway.designator },
      plan: flightPlan.snapshot(),
      session: {
        version: 1, aircraftId: mb.aircraft.id, activeCategory: mb.activeCategory, savedAt,
        stations: mb.stations.map((s) => ({ index: s.index, weight: s.weight, touched: s.touched, verified: s.verified, ...(s.imported ? { imported: true } : {}), ...(s.estimated ? { estimated: true } : {}) })),
      },
      entries: { aircraftId: mb.aircraft.id, savedAt, ...deps.collectEntries() },
      wind: { ...deps.windInput.value },
    }
  }

  function store(next: ReturnSlot | null): boolean {
    if (!next || !saveReturnSlot(next)) return false
    slot.value = next
    return true
  }

  async function setWind(wind: WindComponentInput): Promise<void> {
    deps.windInput.value = { ...wind }
    await nextTick()
    // Changing direction or speed drops the gust, so it goes back last.
    deps.windInput.value.gustSpeed = wind.gustSpeed
  }

  /** Planning stores the preparation on screen over the stored one, so that needs `replace`. */
  async function planReturn(replace = false): Promise<void> {
    status.value = null
    const tankLoads = loads.value
    if (!offered.value || blocker.value || !tankLoads?.ok) return
    asked.value = !!slot.value && !replace
    if (asked.value) return
    const previous = slot.value
    const outbound = current('outbound')
    const entries = deps.collectEntries()
    // Read before the swap empties the destination: retrieved values keep their source as departure values.
    const arrivalWeather = useDestinationWeatherStore()
    const temperatureSource = arrivalWeather.sourceOf('temperature')
    const sources = {
      ...(arrivalWeather.sourceOf('wind') ? { wind: { ...arrivalWeather.sources.wind! } } : {}),
      ...(arrivalWeather.sourceOf('qnh') ? { qnh: { ...arrivalWeather.sources.qnh! } } : {}),
    }
    // The outbound preparation is stored before anything is replaced.
    if (!store(outbound)) { status.value = 'mbp.return.failed'; return }
    if (!flightPlan.planReturn()) {
      saveReturnSlot(previous)
      slot.value = previous
      status.value = 'mbp.return.failed'
      return
    }
    const weather = useWeatherInputsStore()
    deps.resetTransient()
    const { performance } = entries
    // Temperature, pressure altitude, runway corrections and obstacle belong to the aerodrome left behind.
    deps.applyEntries({
      ...entries,
      weather: { temperature: weather.temperature, temperatureUnit: weather.temperatureUnit, ...(temperatureSource ? { source: temperatureSource } : {}) },
      weatherDetails: { wind: { ...weather.wind }, windReference: weather.windReference, qnh: { ...weather.qnh }, sources, verified: {} },
      performance: {
        ...performance,
        temperature: '',
        pressureAltitude: { ...performance.pressureAltitude, method: '', direct: '', qnh: '', elevation: '' },
        corrections: emptyCorrectionInputs(),
        obstacle: emptyObstacleInput(),
      },
    })
    await setWind(deps.emptyWind())
    mb.setEstimatedLoads(tankLoads.loads)
    status.value = 'mbp.return.done'
  }

  /** Opens the stored direction and stores the one on screen in its place. */
  async function switchDirection(): Promise<void> {
    status.value = null
    asked.value = false
    const target = other.value
    if (!target || runwayBusy()) { status.value = 'mbp.return.restoreFailed'; return }
    const runway = flightPlan.library.find((record) => libraryKey(record.runway) === libraryKey(target.departure))
    const leaving = current(target.holds === 'outbound' ? 'return' : 'outbound')
    if (!runway || !store(leaving)) { status.value = 'mbp.return.restoreFailed'; return }
    flightPlan.selectDeparture(runway)
    if (!flightPlan.departure || libraryKey(flightPlan.departure.runway) !== libraryKey(target.departure)) {
      store(target)
      status.value = 'mbp.return.restoreFailed'
      return
    }
    deps.resetTransient()
    flightPlan.restore(target.plan)
    mb.applyRestoredSession(target.session)
    const { aircraftId: _aircraftId, savedAt: _savedAt, ...entries } = target.entries
    deps.applyEntries(entries)
    await setWind(target.wind)
    status.value = 'mbp.return.switched'
  }

  /** Removes the stored direction; returns the function that puts it back. */
  function discard(): () => void {
    const previous = slot.value
    saveReturnSlot(null)
    slot.value = null
    status.value = null
    asked.value = false
    return () => { if (previous) store(previous) }
  }

  function keep(): void {
    asked.value = false
  }

  return { offered, blocker, other, status, replacing, planReturn, keep, switchDirection, discard }
}
