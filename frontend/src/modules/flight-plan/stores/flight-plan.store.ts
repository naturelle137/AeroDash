import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { isSameAerodromeIdentity } from '@/core/logic/aerodrome-library'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { useAlternateWeatherStore, useDestinationWeatherStore, useWeatherInputsStore, type WeatherInputsStore } from '@/modules/weather/stores/weather-inputs.store'
import { loadFlightPlan, saveFlightPlan, type AerodromeRefValue, type LegConditions, type StoredFlightPlan } from '../services/flight-plan.repository'
import { libraryKey } from '../services/aerodrome-summary'
import { plannedTimes } from '../services/planned-times'
import { translate } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'

export type Leg = 'departure' | 'destination' | 'alternate'

function readConditions(store: WeatherInputsStore): LegConditions {
  const sources = Object.fromEntries((['wind', 'temperature', 'qnh'] as const).flatMap((field) => store.sourceOf(field) ? [[field, { ...store.sources[field]! }]] : []))
  return { temperature: store.temperature, temperatureUnit: store.temperatureUnit, wind: { ...store.wind }, windReference: store.effectiveWindReference, qnh: { ...store.qnh }, ...(Object.keys(sources).length ? { sources } : {}) }
}
function writeConditions(store: WeatherInputsStore, conditions: LegConditions): void {
  store.clear()
  store.temperatureUnit = conditions.temperatureUnit
  store.temperature = conditions.temperature
  // Unit first, gust last: a wind edit withdraws the gust.
  Object.assign(store.qnh, conditions.qnh)
  store.setWind(conditions.wind)
  store.windReference = conditions.windReference ?? 'not-stated'
  // Last: a later edit of a value drops its source. Copied, so a stored snapshot is never changed through the store.
  Object.assign(store.sources, Object.fromEntries(Object.entries(conditions.sources ?? {}).map(([field, note]) => [field, { ...note }])))
}

/**
 * The flight's aerodromes. The departure is the active saved runway, so a preparation made before this
 * store existed keeps its departure. Destination and alternate are references into the saved
 * runways (the aerodrome library); conditions of every aerodrome are entered once, in its own weather inputs.
 */
export const useFlightPlanStore = defineStore('flightPlan', () => {
  const runways = useManualRunwayStore()
  if (!runways.loaded) runways.load()
  const departureWeather = useWeatherInputsStore()
  const destinationWeather = useDestinationWeatherStore()
  const alternateWeather = useAlternateWeatherStore()

  const dateTime = ref('')
  const arrivalTime = ref('')
  const local = ref(false)
  const destinationRef = ref<AerodromeRefValue | null>(null)
  const alternateRef = ref<AerodromeRefValue | null>(null)
  const destinationFixed = ref(false)
  const alternateFixed = ref(false)
  const alternateMinutes = ref('')
  const alternateFuel = ref('')
  const alternateFuelUnit = ref<StoredFlightPlan['alternateFuelUnit']>(null)
  const carried = ref<StoredFlightPlan['carried']>(undefined)
  const repositoryNotice = ref<MessageKey | null>(null)
  const saveFailed = ref(false)
  /** The repository's message, or the localised save failure; re-read when the language changes. */
  const storageNotice = computed<string | null>(() => saveFailed.value ? translate('fpx.flight.saveFailed') : repositoryNotice.value ? translate(repositoryNotice.value) : null)
  const loaded = ref(false)

  function load(): void {
    const result = loadFlightPlan()
    restore(result.plan)
    repositoryNotice.value = result.status === 'error' ? result.message : null
    saveFailed.value = false
    loaded.value = true
  }
  load()

  /** Saved runways of this device: the active one first, then the recent ones. */
  const library = computed<ManualRunwayRecord[]>(() => {
    const seen = new Set<string>()
    const records: ManualRunwayRecord[] = []
    for (const record of [runways.current?.record, ...runways.recent]) {
      if (!record || seen.has(libraryKey(record.runway))) continue
      seen.add(libraryKey(record.runway))
      records.push(record)
    }
    return records
  })
  const find = (ref: AerodromeRefValue | null) => ref ? library.value.find(record => libraryKey(record.runway) === libraryKey(ref)) ?? null : null

  const departure = computed(() => runways.current?.record ?? null)
  /** The planned departure as an instant; null while none is entered. */
  const departureTime = computed(() => plannedTimes(dateTime.value, '', null, null).departure)
  const destination = computed(() => local.value ? departure.value : find(destinationRef.value))
  const alternate = computed(() => find(alternateRef.value))
  const destinationMissing = computed(() => !local.value && destinationRef.value !== null && destination.value === null)
  const alternateMissing = computed(() => alternateRef.value !== null && alternate.value === null)

  /** Every saved direction of the record's aerodrome, in designator order. */
  const directionsOf = (record: ManualRunwayRecord): ManualRunwayRecord[] => library.value
    .filter(other => isSameAerodromeIdentity(other.runway, record.runway))
    .sort((a, b) => a.runway.designator.localeCompare(b.runway.designator))
  /** The directions a landing is answered for besides the selected one: none once the pilot names the runway in use. */
  const otherDirections = (record: ManualRunwayRecord | null, fixed: boolean): ManualRunwayRecord[] => record && !fixed
    ? directionsOf(record).filter(other => libraryKey(other.runway) !== libraryKey(record.runway))
    : []
  const departureOthers = computed(() => otherDirections(departure.value, false))
  const destinationOthers = computed(() => local.value ? [] : otherDirections(destination.value, destinationFixed.value))
  const alternateOthers = computed(() => otherDirections(alternate.value, alternateFixed.value))

  function weatherOf(leg: Leg): WeatherInputsStore {
    return leg === 'departure' ? departureWeather : leg === 'destination' ? (local.value ? departureWeather : destinationWeather) : alternateWeather
  }

  function selectDeparture(record: ManualRunwayRecord): void { runways.selectRecent(record) }
  const refOf = (record: ManualRunwayRecord | null): AerodromeRefValue | null => record ? { aerodrome: record.runway.aerodrome, designator: record.runway.designator } : null
  /** A runway in use stays named only while the pilot stays at the same aerodrome and names it anew. */
  function selectDestination(record: ManualRunwayRecord | null): void { destinationRef.value = refOf(record); destinationFixed.value = false }
  function selectAlternate(record: ManualRunwayRecord | null): void { alternateRef.value = refOf(record); alternateFixed.value = false }
  /** Names one direction as the runway in use; null returns to every direction. */
  function setRunwayInUse(leg: 'destination' | 'alternate', record: ManualRunwayRecord | null): void {
    const [target, fixed] = leg === 'destination' ? [destinationRef, destinationFixed] : [alternateRef, alternateFixed]
    if (record) target.value = refOf(record)
    fixed.value = !!record
  }

  function snapshot(): StoredFlightPlan {
    return { version: 1, dateTime: dateTime.value, ...(arrivalTime.value ? { arrivalTime: arrivalTime.value } : {}), local: local.value, destination: destinationRef.value, alternate: alternateRef.value, alternateMinutes: alternateMinutes.value, alternateFuel: alternateFuel.value, alternateFuelUnit: alternateFuelUnit.value, ...(destinationFixed.value ? { destinationFixed: true } : {}), ...(alternateFixed.value ? { alternateFixed: true } : {}), destinationConditions: readConditions(destinationWeather), alternateConditions: readConditions(alternateWeather), ...(carried.value ? { carried: carried.value } : {}) }
  }
  function restore(plan: StoredFlightPlan): void {
    dateTime.value = plan.dateTime
    arrivalTime.value = plan.arrivalTime ?? ''
    local.value = plan.local
    destinationRef.value = plan.destination
    alternateRef.value = plan.alternate
    destinationFixed.value = !!plan.destinationFixed
    alternateFixed.value = !!plan.alternateFixed
    alternateMinutes.value = plan.alternateMinutes
    alternateFuel.value = plan.alternateFuel
    alternateFuelUnit.value = plan.alternateFuelUnit
    carried.value = plan.carried
    writeConditions(destinationWeather, plan.destinationConditions)
    writeConditions(alternateWeather, plan.alternateConditions)
  }

  // Another aerodrome on a leg, or another weather station for it: what was retrieved for the former one must not carry over.
  const legs = [
    [departure, departureWeather],
    [computed(() => find(destinationRef.value)), destinationWeather],
    [alternate, alternateWeather],
  ] as const
  for (const [record, weather] of legs) {
    let aerodrome = record.value?.runway.aerodrome.toLowerCase()
    let station = record.value?.runway.weatherStation
    // Sync: a restore selects the aerodrome first and writes its conditions afterwards.
    watch(() => record.value && `${record.value.runway.aerodrome.toLowerCase()}|${record.value.runway.weatherStation ?? ''}`, () => {
      const runway = record.value?.runway
      if (!runway) return
      const [former, formerStation] = [aerodrome, station]
      aerodrome = runway.aerodrome.toLowerCase()
      station = runway.weatherStation
      if (aerodrome !== former) weather.dropForeignValues(runway.icao, station)
      else if (formerStation && formerStation !== station && formerStation !== runway.icao) weather.dropStationValues(formerStation)
    }, { flush: 'sync' })
  }

  watch(() => JSON.stringify(snapshot()), () => {
    if (!loaded.value) return
    const ok = saveFlightPlan(snapshot())
    saveFailed.value = !ok
    if (ok) repositoryNotice.value = null
  }, { flush: 'post' })

  /** A new preparation starts as a cross-country flight, without destination, alternate or their conditions. */
  function clear(): void {
    dateTime.value = ''
    arrivalTime.value = ''
    local.value = false
    destinationRef.value = null
    alternateRef.value = null
    destinationFixed.value = false
    alternateFixed.value = false
    alternateMinutes.value = ''
    alternateFuel.value = ''
    alternateFuelUnit.value = null
    carried.value = undefined
    destinationWeather.clear()
    alternateWeather.clear()
  }

  /**
   * Swaps the aerodromes: the destination becomes the departure with its conditions, the previous
   * departure the destination with none. The alternate and its fuel entry stay. False, with nothing
   * changed, when the runway selection refuses the new departure.
   */
  function planReturn(): boolean {
    const from = departure.value
    const to = destination.value
    if (local.value || !from || !to) return false
    const arrivalConditions = readConditions(destinationWeather)
    const alternateConditions = alternate.value ? readConditions(alternateWeather) : null
    const enteredFor = dateTime.value
    runways.selectRecent(to)
    if (!departure.value || libraryKey(departure.value.runway) !== libraryKey(to.runway)) return false
    selectDestination(from)
    destinationWeather.clear()
    writeConditions(departureWeather, arrivalConditions)
    carried.value = { enteredFor, departure: arrivalConditions, alternate: alternateConditions }
    dateTime.value = ''
    arrivalTime.value = ''
    return true
  }

  /** The time carried conditions were entered for, while the leg still shows one of the carried values; null otherwise. */
  function carriedFor(leg: 'departure' | 'alternate'): string | null {
    const from = carried.value?.[leg]
    if (!from) return null
    const now = readConditions(weatherOf(leg))
    const values = (c: LegConditions) => [c.temperature, c.wind.windDirection, c.wind.windSpeed, c.qnh.qnh]
    const current = values(now)
    return values(from).some((value, i) => value !== '' && value === current[i]) ? carried.value!.enteredFor : null
  }

  return { destinationFixed, alternateFixed, directionsOf, departureOthers, destinationOthers, alternateOthers, setRunwayInUse, planReturn, carriedFor, dateTime, departureTime, arrivalTime, local, destinationRef, alternateRef, alternateMinutes, alternateFuel, alternateFuelUnit, storageNotice, library, departure, destination, alternate, destinationMissing, alternateMissing, weatherOf, selectDeparture, selectDestination, selectAlternate, clear, load, snapshot, restore }
})
