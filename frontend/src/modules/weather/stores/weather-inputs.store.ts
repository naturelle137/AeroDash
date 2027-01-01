import { convertTemperatureText } from '@/core/logic/temperature'
import type { TemperatureUnit } from '@/core/domain/units'
import { defineStore } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import { convertQnhText } from '@/core/logic/pressure-altitude'
import { convertWindSpeedText, type OtherWind, type WindReference } from '@/core/logic/wind-components'
import type { WindInput } from '@/core/logic/weather-inputs'
import type { MetarValues } from '../metar-values'
import { forecastWind } from '../taf-forecast'
import { retrievedStation, TAF_SOURCE } from '../source-patterns'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'

export type WeatherField = Exclude<keyof MetarValues, 'temperatureUnit'>
export type VerifyField = 'temperature' | 'qnh' | 'windDirection' | 'windSpeed' | 'gustSpeed'
export type WeatherSource = { source: string; value: string }
export type RetrievedMetar = { raw: string; station: string; time: string }
export type RetrievedTaf = { raw: string; station: string; issued: string; to: string }

/**
 * Weather inputs are read by Performance and stored with their source and pilot verification
 * in the flight preparation draft. A copied source remains valid only until the entry changes.
 */
function defineWeatherInputsStore(id: string) {
  return defineStore(id, () => {
    const temperature = ref('')
    const temperatureUnit = ref<TemperatureUnit>('°C')
    function setTemperatureUnit(unit: TemperatureUnit): void {
      const converted = convertTemperatureText(temperature.value, temperatureUnit.value, unit)
      temperatureUnit.value = unit
      if (converted !== null) temperature.value = converted
    }
    const units = useLoadedUnitPreferences()
    const wind = reactive<WindInput>({ windDirection: '', windSpeed: '', unit: units.preferences.windSpeed, gustSpeed: '' })
    /** What the pilot declared the typed wind direction is relative to; retrieved wind is always true (see `effectiveWindReference`). */
    const windReference = ref<WindReference>('not-stated')
    // The saved preference sets only the unit of an empty wind entry; typed text converts through the selector.
    watch(() => units.preferences.windSpeed, (unit) => {
      if (!wind.windSpeed.trim() && !wind.gustSpeed.trim()) wind.unit = unit
    }, { flush: 'sync' })
    const qnh = reactive({ qnh: '', qnhUnit: 'hPa' })
    const sources = ref<Partial<Record<WeatherField, WeatherSource>>>({})
    const verified = ref<Partial<Record<VerifyField, boolean>>>({})
    // Reports the Weather panel currently shows, for the Briefing Pack only; never stored or exported.
    const metarReport = ref<RetrievedMetar | null>(null)
    const tafReport = ref<RetrievedTaf | null>(null)
    const currentMetar = ref<{ station: string; time: string; values: MetarValues } | null>(null)
    const currentMetarWind = ref<{ station: string; time: string; wind: NonNullable<MetarValues['wind']> } | null>(null)

    function fieldValue(field: WeatherField): string {
      if (field === 'wind') return JSON.stringify([wind.windDirection, wind.windSpeed, wind.unit, wind.gustSpeed])
      return field === 'temperature' ? JSON.stringify([temperature.value, temperatureUnit.value]) : JSON.stringify([qnh.qnh, qnh.qnhUnit])
    }
    // Keep the copied fingerprint for untouched fields; an edit cannot be undone by retyping.
    watch(() => [wind.windDirection, wind.windSpeed, wind.unit, wind.gustSpeed], (current, previous) => {
      const note = sources.value.wind
      if (!note) return
      let copied: (string | null)[]
      try { copied = JSON.parse(note.value) } catch { delete sources.value.wind; return }
      if (!Array.isArray(copied) || copied.length !== 4) { delete sources.value.wind; return }
      if (current[0] !== previous[0]) { copied[0] = null; delete verified.value.windDirection }
      if (current[1] !== previous[1] || current[2] !== previous[2]) { copied[1] = null; delete verified.value.windSpeed }
      if (current[3] !== previous[3] || current[2] !== previous[2]) { copied[3] = null; delete verified.value.gustSpeed }
      note.value = JSON.stringify(copied)
    }, { flush: 'sync' })
    watch(() => (['temperature', 'qnh'] as const).map(fieldValue), (current) => {
      (['temperature', 'qnh'] as const).forEach((field, index) => {
        if (sources.value[field] && sources.value[field].value !== current[index]) {
          delete sources.value[field]
          delete verified.value[field]
        }
      })
    }, { flush: 'sync' })

    // A reported range belongs to the reported direction: typing a direction removes it.
    watch(() => wind.windDirection, () => { delete wind.directionRange }, { flush: 'sync' })

    // Like the Performance wind panel: a gust belongs to one direction, speed and unit.
    watch(() => [wind.windDirection, wind.windSpeed, wind.unit], () => { wind.gustSpeed = '' }, { flush: 'sync' })

    // Changing a unit converts the entered number; it is never reinterpreted.
    function setWindUnit(unit: string): void {
      const converted = convertWindSpeedText(wind.windSpeed, wind.unit, unit)
      wind.unit = unit
      if (converted !== null) wind.windSpeed = converted
    }
    function setQnhUnit(unit: string): void {
      const converted = convertQnhText(qnh.qnh, qnh.qnhUnit, unit)
      qnh.qnhUnit = unit
      if (converted !== null) qnh.qnh = converted
    }

    /** Replaces the whole wind; a range of the former one never stays. */
    function setWind(next: WindInput): void {
      delete wind.directionRange
      Object.assign(wind, next)
    }

    function copyRetrieved(field: WeatherField, values: MetarValues, source: string): void {
      if (field === 'wind' && values.wind) setWind({ windDirection: values.wind.direction, windSpeed: values.wind.speed, unit: values.wind.unit, gustSpeed: values.wind.gust ?? '', ...(values.wind.range ? { directionRange: values.wind.range } : {}) })
      else if (field === 'temperature' && values.temperature !== undefined) { temperatureUnit.value = values.temperatureUnit ?? '°C'; temperature.value = values.temperature }
      else if (field === 'qnh' && values.qnh !== undefined) Object.assign(qnh, { qnh: values.qnh, qnhUnit: 'hPa' })
      else return
      if (field === 'wind') { delete verified.value.windDirection; delete verified.value.windSpeed; delete verified.value.gustSpeed }
      else delete verified.value[field]
      sources.value[field] = { source, value: fieldValue(field) }
    }
    /** Values dropped because the report belonged to a former aerodrome of this leg; never stored. */
    const removed = ref<{ station: string; fields: WeatherField[] } | null>(null)
    /** Removes every value retrieved for another station than the given ones. Values the pilot typed stay. */
    function dropForeignValues(...stations: (string | undefined)[]): void {
      const kept = stations.flatMap((station) => station ? [station.toUpperCase()] : [])
      dropWhere((from) => !kept.includes(from))
    }
    /** Removes the values of a station the pilot no longer uses for this aerodrome. */
    function dropStationValues(station: string): void {
      dropWhere((from) => from === station.toUpperCase())
    }
    function dropWhere(isForeign: (station: string) => boolean): void {
      const fields: WeatherField[] = []
      let former = ''
      const foreign = (source: string | null) => {
        const from = source === null ? null : retrievedStation(source)
        if (from === null || !isForeign(from)) return false
        former = from
        return true
      }
      // A range is never typed, so it belongs to the station of the wind note even when nothing else of it is left.
      if (foreign(sourceOf('wind') ?? windFieldSource('gustSpeed') ?? (wind.directionRange ? sources.value.wind?.source ?? null : null))) {
        const retrieved = { direction: !!windFieldSource('windDirection'), speed: !!windFieldSource('windSpeed'), gust: !!windFieldSource('gustSpeed') }
        const typedGust = retrieved.gust ? '' : wind.gustSpeed
        // A retrieved direction was true; one typed afterwards has no declared reference yet.
        if (retrieved.direction) { wind.windDirection = ''; windReference.value = 'not-stated' }
        if (retrieved.speed) wind.windSpeed = ''
        delete wind.directionRange
        wind.gustSpeed = typedGust
        delete sources.value.wind
        delete verified.value.windDirection
        delete verified.value.windSpeed
        fields.push('wind')
      }
      // Emptying the field drops its source and verification through the watcher above.
      if (foreign(sourceOf('temperature'))) { temperature.value = ''; fields.push('temperature') }
      if (foreign(sourceOf('qnh'))) { qnh.qnh = ''; fields.push('qnh') }
      removed.value = fields.length ? { station: former, fields } : null
    }
    function clear(): void {
      removed.value = null
      temperature.value = ''
      temperatureUnit.value = '°C'
      setWind({ windDirection: '', windSpeed: '', unit: units.preferences.windSpeed, gustSpeed: '' })
      windReference.value = 'not-stated'
      Object.assign(qnh, { qnh: '', qnhUnit: 'hPa' })
      sources.value = {}
      verified.value = {}
    }
    function windFieldSource(field: 'windDirection' | 'windSpeed' | 'gustSpeed'): string | null {
      const note = sources.value.wind
      if (!note) return null
      try {
        const copied: unknown = JSON.parse(note.value)
        if (!Array.isArray(copied) || copied.length !== 4) return null
        const index = field === 'windDirection' ? 0 : field === 'windSpeed' ? 1 : 3
        const value = field === 'windDirection' ? wind.windDirection : field === 'windSpeed' ? wind.windSpeed : wind.gustSpeed
        return value.trim() && copied[index] === value && (index === 0 || copied[2] === wind.unit) ? note.source : null
      } catch { return null }
    }
    function sourceOf(field: WeatherField): string | null {
      if (field === 'wind') return windFieldSource('windDirection') || windFieldSource('windSpeed')
      const note = sources.value[field]
      return note && note.value === fieldValue(field) ? note.source : null
    }

    /** Every forecast wind behind a TAF wind still in the fields; the runway calculation takes the least favourable. */
    const otherWinds = computed<OtherWind[]>(() => {
      const winds = TAF_SOURCE.exec(sourceOf('wind') ?? '')?.groups?.winds
      return (winds?.split(' ') ?? []).flatMap((raw) => forecastWind(raw) ?? [])
    })

    /** METAR, TAF and model wind directions are true; a typed one has the reference the pilot chose. */
    const effectiveWindReference = computed<WindReference>(() => windFieldSource('windDirection') !== null ? 'true' : windReference.value)

    return { temperature, temperatureUnit, setTemperatureUnit, wind, windReference, effectiveWindReference, otherWinds, qnh, sources, verified, currentMetar, currentMetarWind, metarReport, tafReport, setWind, copyRetrieved, clear, removed, dropForeignValues, dropStationValues, sourceOf, windFieldSource, setWindUnit, setQnhUnit }
  })
}

export const useWeatherInputsStore = defineWeatherInputsStore('weatherInputs')
/** Conditions of the destination and the alternate: the same single set of inputs as the departure. */
export const useDestinationWeatherStore = defineWeatherInputsStore('weatherInputsDestination')
export const useAlternateWeatherStore = defineWeatherInputsStore('weatherInputsAlternate')
export type WeatherInputsStore = ReturnType<typeof useWeatherInputsStore>
