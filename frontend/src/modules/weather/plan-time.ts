import { formatWhen } from '@/shared/i18n/date-text'
import { translate as t } from '@/shared/i18n/translate'
import { localizeWeatherSource } from './source-text'
import { METAR_SOURCE, TAF_SOURCE } from './source-patterns'
import type { WeatherField, WeatherInputsStore } from './stores/weather-inputs.store'

/** An observation speaks for this long around the time it was made; beyond it only a forecast does. */
export const OBSERVATION_SPAN_MS = 60 * 60 * 1000

export interface PlanMark { kind: 'forecast' | 'observation'; time: string; /** The value was not taken for the planned time. */ offPlan: boolean; /** The TAF change group a forecast came from. */ group?: string }

/**
 * What a retrieved value says about the planned time. Judged against the time planned now, so a
 * later change of plan never leaves a value marked as fitting it.
 */
export function planMark(source: string, planned: number | null): PlanMark | null {
  const taf = TAF_SOURCE.exec(source)
  if (taf) {
    const time = taf.groups!.time!
    const group = taf.groups!.group
    return { kind: 'forecast', time, offPlan: planned !== null && Date.parse(time) !== planned, ...(group ? { group } : {}) }
  }
  const metar = METAR_SOURCE.exec(source)
  if (!metar) return null
  const time = metar.groups!.time!
  return { kind: 'observation', time, offPlan: planned !== null && Math.abs(planned - Date.parse(time)) > OBSERVATION_SPAN_MS }
}

export function planMarkText(mark: PlanMark): string {
  const key = mark.kind === 'forecast'
    ? (mark.offPlan ? 'wx.mark.forecastOffPlan' : 'wx.mark.forecast')
    : (mark.offPlan ? 'wx.mark.observationOffPlan' : 'wx.mark.observation')
  const text = t(key, { time: formatWhen(mark.time) })
  return mark.group ? `${text} (${mark.group})` : text
}

/** The warning for an observation used unasked while its own fields are empty; empty while it covers the planned time. */
export function observationMisfit(observed: string, planned: number | null): string {
  return planned !== null && Math.abs(planned - Date.parse(observed)) > OBSERVATION_SPAN_MS ? ` — ${t('wx.mark.notPlanned')}` : ''
}

/** The stored source in the chosen language, followed by the warning that it does not fit the planned time. */
export function describeSource(source: string, planned: number | null): string
export function describeSource(source: string | null, planned: number | null): string | null
export function describeSource(source: string | null, planned: number | null): string | null {
  if (source === null) return null
  const mark = planMark(source, planned)
  const text = localizeWeatherSource(source)
  // The source already names its own time; only the misfit is added.
  return mark?.offPlan ? `${text} — ${t('wx.mark.notPlanned')}` : text
}

const FIELDS = ['wind', 'temperature', 'qnh'] as const

/** Field names as the start of a line. */
export function fieldList(fields: readonly WeatherField[]): string {
  const text = fields.map((field) => t(field === 'qnh' ? 'wx.vfield.qnh' : `wx.src.${field}`)).join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * One line naming which of an aerodrome's values are forecast and which observed; null without retrieved values.
 * `fallback` names the observation time of values taken from the current METAR because nothing was entered.
 */
export function weatherMarkLine(store: WeatherInputsStore, planned: number | null, fallback: Partial<Record<WeatherField, string>> = {}): string | null {
  const byMark = new Map<string, WeatherField[]>()
  for (const field of FIELDS) {
    const source = store.sourceOf(field)
    const observed = fallback[field]
    const mark: PlanMark | null = observed
      ? { kind: 'observation', time: observed, offPlan: observationMisfit(observed, planned) !== '' }
      : source ? planMark(source, planned) : null
    if (!mark) continue
    const text = planMarkText(mark)
    byMark.set(text, [...(byMark.get(text) ?? []), field])
  }
  const parts = [...byMark].map(([mark, fields]) => `${fieldList(fields)}: ${mark}`)
  return parts.length ? parts.join(' · ') : null
}
