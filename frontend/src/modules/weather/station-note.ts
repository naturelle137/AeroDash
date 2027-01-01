import { translate as t } from '@/shared/i18n/translate'
import { fieldList } from './plan-time'
import { retrievedStation } from './source-patterns'
import type { WeatherField, WeatherInputsStore } from './stores/weather-inputs.store'

/**
 * Names every station other than the aerodrome itself behind the retrieved values of one leg; null
 * when all of them are the aerodrome's own. It never says the station stands for the aerodrome.
 */
export function stationNote(store: WeatherInputsStore, aerodrome: { aerodrome: string; icao?: string } | null | undefined): string | null {
  if (!aerodrome) return null
  const byStation = new Map<string, WeatherField[]>()
  for (const field of ['wind', 'temperature', 'qnh'] as const) {
    // A typed direction and speed can leave only the retrieved gust behind.
    const source = store.sourceOf(field) ?? (field === 'wind' ? store.windFieldSource('gustSpeed') : null)
    // A model forecast is taken for a place, often the aerodrome's own name: no weather station stands behind it.
    const station = source === null || source.startsWith('Open-Meteo ') ? null : retrievedStation(source)
    if (station === null || station === aerodrome.icao) continue
    byStation.set(station, [...(byStation.get(station) ?? []), field])
  }
  const notes = [...byStation].map(([station, fields]) => t('wx.station.fields', { fields: fieldList(fields), station, aerodrome: aerodrome.aerodrome }))
  return notes.length ? notes.join(' · ') : null
}
