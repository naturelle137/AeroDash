import { BoundedFetchError, fetchWeatherJson } from '@/shared/utils/bounded-fetch'

/**
 * METAR and TAF of one station. The service answers 404 for a station it has no weather for, which
 * is an absent report; every other failure stays a failed retrieval.
 */
export async function fetchStationReports(station: string): Promise<unknown> {
  try {
    return await fetchWeatherJson(`https://wxdecoder.com/api/wx/${station}`, { credentials: 'omit' })
  } catch (error) {
    if (error instanceof BoundedFetchError && error.status === 404) return { metar: null, taf: null }
    throw error
  }
}
