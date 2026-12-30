import { DIRECTION_RANGE, VARIABLE_DIRECTION, type WindSpeedUnit } from '@/core/logic/wind-components'
import { QNH_SUPPORTED_HPA } from '@/core/logic/pressure-altitude'

export type MetarValues = { wind?: { direction: string; speed: string; unit: WindSpeedUnit; gust?: string; /** `160V250` or `VRB`. */ range?: string }; temperature?: string; temperatureUnit?: '°C' | '°F'; qnh?: string }

function observedGroups(raw: string): string[] {
  // Only the observation counts: a trend (TEMPO, BECMG) or NOSIG forecasts, it does not report.
  const parts = raw.split(/\s+RMK(?:\s|$)/, 1)[0]!.split(/\s+/)
  const trend = parts.findIndex(part => /^(?:TEMPO|BECMG|NOSIG)$/.test(part))
  if (trend >= 0) parts.length = trend
  return parts.map(part => part.replace(/=$/, ''))
}

/**
 * The observed wind, temperature and pressure groups as written, readable or not.
 * A value that is not taken over must never be called absent while its group is in the report.
 */
export function metarGroups(raw: string): { wind?: string; temperature?: string; qnh?: string } {
  const parts = observedGroups(raw)
  const found = (pattern: RegExp) => parts.filter(part => pattern.test(part)).join(' ') || undefined
  return {
    wind: found(/^(?:[\dGPVRB/]*(?:KT|MPS|KMH)|\d{3}V\d{3})$/),
    temperature: found(/^(?:M?\d{2}|\/\/|XX)\/(?:M?\d{2}|\/\/|XX)?$/),
    qnh: found(/^[QA](?:\d{3,4}|\/{3,4})$/),
  }
}

export function metarValues(raw: string): MetarValues {
  const parts = observedGroups(raw)
  const values: MetarValues = {}
  const winds = parts.filter(part => /^(?:\d{3}|VRB)\d{2,3}(?:G\d{2,3})?(?:KT|MPS)$/.test(part))
  const ranges = parts.filter(part => /^\d{3}V\d{3}$/.test(part))
  // A range that cannot be read would understate the wind: then no wind is taken over.
  if (winds.length === 1 && ranges.length <= 1 && ranges.every(part => DIRECTION_RANGE.test(part))) {
    const match = /^(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/.exec(winds[0]!)!
    const variable = match[1] === VARIABLE_DIRECTION
    const direction = variable ? NaN : Number(match[1]); const speed = Number(match[2])
    if (speed <= 200 && ((speed > 0 && (variable || (direction >= 1 && direction <= 360))) || (speed === 0 && direction === 0))) {
      // A gust below the mean wind or outside the supported range is dropped; calm has none.
      const gust = match[3] === undefined ? NaN : Number(match[3])
      const range = speed === 0 ? undefined : variable ? VARIABLE_DIRECTION : ranges[0]
      values.wind = { direction: variable || speed === 0 ? '' : String(direction), speed: String(speed), unit: match[4] === 'KT' ? 'kt' : 'm/s', ...(speed > 0 && gust >= speed && gust <= 200 ? { gust: String(gust) } : {}), ...(range ? { range } : {}) }
    }
  }
  const temperatures = parts.filter(part => /^(?:M?\d{2}|\/\/)\/(?:M?\d{2}|\/\/)$/.test(part))
  if (temperatures.length === 1) {
    const temp = temperatures[0]!.split('/')[0]!
    if (/^M?\d{2}$/.test(temp)) values.temperature = String(temp.startsWith('M') ? -Number(temp.slice(1)) : Number(temp))
  }
  const pressures = parts.filter(part => /^[QA]\d{4}$/.test(part))
  const hPa = (pressure: string) => pressure.startsWith('Q') ? Number(pressure.slice(1)) : Number((Number(pressure.slice(1)) / 100 * 33.86389).toFixed(2))
  // Q is rounded to 1 hPa (±0.5) and A to 0.01 inHg (±0.17 hPa); a wider gap means the groups disagree.
  const agree = pressures.length === 1 || (pressures.length === 2 && Math.abs(hPa(pressures[0]!) - hPa(pressures[1]!)) <= 0.67)
  if (agree) {
    const qnh = hPa(pressures.find(pressure => pressure.startsWith('Q')) ?? pressures[0]!)
    if (qnh >= QNH_SUPPORTED_HPA.min && qnh <= QNH_SUPPORTED_HPA.max) values.qnh = String(qnh)
  }
  return values
}
