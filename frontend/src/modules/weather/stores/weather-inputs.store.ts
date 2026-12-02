import { convertTemperatureText } from '@/core/logic/temperature'
import type { TemperatureUnit } from '@/core/domain/units'
import { defineStore } from 'pinia'
import { reactive, ref, watch } from 'vue'
import { convertQnhText } from '@/core/logic/pressure-altitude'
import { convertWindSpeedText } from '@/core/logic/wind-components'
import type { MetarValues } from '../metar-values'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'

export type WeatherField = Exclude<keyof MetarValues, 'temperatureUnit'>
export type WeatherSource = { source: string; value: string }

/**
 * One session-only set of temperature, wind and QNH, entered by the pilot in Weather and
 * read by Performance. The flight preparation draft can persist temperature and its source.
 * A retrieved value is copied only by an explicit
 * action and keeps its source note until the pilot edits it; it is never verified here.
 */
export const useWeatherInputsStore = defineStore('weatherInputs', () => {
  const temperature = ref('')
  const temperatureUnit = ref<TemperatureUnit>('°C')
  function setTemperatureUnit(unit: TemperatureUnit): void {
    const converted = convertTemperatureText(temperature.value, temperatureUnit.value, unit)
    temperatureUnit.value = unit
    if (converted !== null) temperature.value = converted
  }
  const units = useLoadedUnitPreferences()
  const wind = reactive<{ windDirection: string; windSpeed: string; unit: string; gustSpeed: string }>({ windDirection: '', windSpeed: '', unit: units.preferences.windSpeed, gustSpeed: '' })
  // The saved preference sets only the unit of an empty wind entry; typed text converts through the selector.
  watch(() => units.preferences.windSpeed, (unit) => {
    if (!wind.windSpeed.trim() && !wind.gustSpeed.trim()) wind.unit = unit
  }, { flush: 'sync' })
  const qnh = reactive({ qnh: '', qnhUnit: 'hPa' })
  const sources = ref<Partial<Record<WeatherField, WeatherSource>>>({})
  const currentMetar = ref<{ station: string; time: string; values: MetarValues } | null>(null)
  const currentMetarWind = ref<{ station: string; time: string; wind: NonNullable<MetarValues['wind']> } | null>(null)

  function fieldValue(field: WeatherField): string {
    if (field === 'wind') return JSON.stringify([wind.windDirection, wind.windSpeed, wind.unit, wind.gustSpeed])
    return field === 'temperature' ? JSON.stringify([temperature.value, temperatureUnit.value]) : JSON.stringify([qnh.qnh, qnh.qnhUnit])
  }
  // A source note describes exactly the copied text; any later edit removes it.
  watch(() => (['wind', 'temperature', 'qnh'] as const).map(fieldValue), (current) => {
    (['wind', 'temperature', 'qnh'] as const).forEach((field, index) => {
      if (sources.value[field] && sources.value[field].value !== current[index]) delete sources.value[field]
    })
  }, { flush: 'sync' })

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

  function copyRetrieved(field: WeatherField, values: MetarValues, source: string): void {
    if (field === 'wind' && values.wind) Object.assign(wind, { windDirection: values.wind.direction, windSpeed: values.wind.speed, unit: values.wind.unit, gustSpeed: values.wind.gust ?? '' })
    else if (field === 'temperature' && values.temperature !== undefined) { temperatureUnit.value = values.temperatureUnit ?? '°C'; temperature.value = values.temperature }
    else if (field === 'qnh' && values.qnh !== undefined) Object.assign(qnh, { qnh: values.qnh, qnhUnit: 'hPa' })
    else return
    sources.value[field] = { source, value: fieldValue(field) }
  }
  function clear(): void {
    temperature.value = ''
    temperatureUnit.value = '°C'
    Object.assign(wind, { windDirection: '', windSpeed: '', unit: units.preferences.windSpeed, gustSpeed: '' })
    Object.assign(qnh, { qnh: '', qnhUnit: 'hPa' })
    sources.value = {}
  }
  function sourceOf(field: WeatherField): string | null {
    const note = sources.value[field]
    return note && note.value === fieldValue(field) ? note.source : null
  }

  return { temperature, temperatureUnit, setTemperatureUnit, wind, qnh, sources, currentMetar, currentMetarWind, copyRetrieved, clear, sourceOf, setWindUnit, setQnhUnit }
})
