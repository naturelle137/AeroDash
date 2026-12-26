import type { OtherWind } from '@/core/logic/wind-components'
import type { MetarValues } from './metar-values'

export type TafWindValue = NonNullable<MetarValues['wind']>

/** A retrieved TAF with the period and the forecast part its header declares. */
export interface TafReading { station: string; issued: string; from: string; to: string; start: number; end: number; body: string }

export interface TafGroupWind {
  /** The group as the TAF names it: `FM`, `BECMG`, `TEMPO`, `PROB30`, `PROB40 TEMPO`; `base` for the main forecast. */
  group: string
  from: number
  to: number
  /** The wind group as written. */
  raw: string
  /** Null when the wind cannot be taken as an input (variable direction, km/h, out of range). */
  value: TafWindValue | null
  /** Mean or gust, whichever is higher, in knots; infinite when the report gives no number. */
  strengthKt: number
  meanKt: number
}

export type TafForecast =
  | { status: 'outside' | 'unreadable' }
  | {
    status: 'ok'
    /** Every wind that applies at the planned time, the prevailing one first. */
    winds: TafGroupWind[]
    /** The strongest wind that can be taken as an input; null while a stronger one cannot. */
    take: TafGroupWind | null
    strongest: TafGroupWind
  }

const WIND = /^(\d{3}|VRB|\/{3})(P?\d{2,3}|\/\/)(?:G(P?\d{2,3}))?(KT|MPS|KMH)$/
const KNOTS = { KT: 1, MPS: 1.943844, KMH: 0.539957 } as const

function readWind(token: string): Pick<TafGroupWind, 'raw' | 'value' | 'strengthKt' | 'meanKt'> {
  const match = WIND.exec(token)
  const unknown = { raw: token, value: null, strengthKt: Infinity, meanKt: Infinity }
  if (!match) return unknown
  const [, bearing, mean, gustText, unit] = match
  if (mean === '//' || mean!.startsWith('P') || gustText?.startsWith('P')) return unknown
  const speed = Number(mean)
  const gust = gustText === undefined ? undefined : Number(gustText)
  const factor = KNOTS[unit as keyof typeof KNOTS]
  const strength = { raw: token, strengthKt: Math.max(speed, gust ?? 0) * factor, meanKt: speed * factor }
  const direction = Number(bearing)
  const usable = unit !== 'KMH' && speed <= 200 && (gust === undefined || (gust >= speed && gust <= 200))
    && (speed === 0 ? gust === undefined : direction >= 1 && direction <= 360)
  return {
    ...strength,
    value: usable ? { direction: speed === 0 ? '' : String(direction), speed: String(speed), unit: unit === 'KT' ? 'kt' : 'm/s', ...(gust === undefined ? {} : { gust: String(gust) }) } : null,
  }
}

/** A forecast wind group as a wind of the runway calculation; variable and unknown directions stay empty. */
export function forecastWind(raw: string): OtherWind | null {
  const match = WIND.exec(raw)
  if (!match) return null
  const [, bearing, mean, gust, unit] = match
  if (mean === '//' || mean!.startsWith('P') || gust?.startsWith('P')) return null
  const direction = Number(bearing)
  return {
    windDirection: direction >= 1 && direction <= 360 ? String(direction) : '',
    windSpeed: String(Number(mean)), gustSpeed: gust === undefined ? '' : String(Number(gust)),
    unit: unit === 'KT' ? 'kt' : unit === 'MPS' ? 'm/s' : 'km/h',
  }
}

interface Group { group: string; from: number; to: number; wind: Omit<TafGroupWind, 'group' | 'from' | 'to'> | null }

/** `body` is the TAF after its validity period; `start` and `end` are that period. */
function readGroups(body: string, start: number, end: number): Group[] | null {
  const tokens = body.trim().replace(/=$/, '').split(/\s+/)
  const remarks = tokens.indexOf('RMK')
  if (remarks >= 0) tokens.length = remarks
  function time(day: string, hour: string, minute = '00'): number {
    if (+hour > 24 || +minute > 59 || (+hour === 24 && +minute !== 0)) return NaN
    for (let date = start; date <= end; date += 60000) {
      const d = new Date(date)
      if (+hour === 24) d.setUTCDate(d.getUTCDate() - 1)
      if (d.getUTCDate() === +day && d.getUTCHours() === +hour % 24 && d.getUTCMinutes() === +minute) return date
    }
    return NaN
  }
  const groups: Group[] = [{ group: 'base', from: start, to: end, wind: null }]
  let i = 0
  while (i < tokens.length) {
    const token = tokens[i++]!
    const fm = /^FM(\d{2})(\d{2})(\d{2})$/.exec(token)
    if (fm) {
      const from = time(fm[1]!, fm[2]!, fm[3]!)
      if (!Number.isFinite(from)) return null
      groups.push({ group: 'FM', from, to: end, wind: null })
    } else if (/^(?:TEMPO|BECMG|INTER|PROB\d{2})$/.test(token)) {
      let group = token
      if (token.startsWith('PROB') && (tokens[i] === 'TEMPO' || tokens[i] === 'INTER')) group = `${token} ${tokens[i++]}`
      const period = /^(\d{2})(\d{2})\/(\d{2})(\d{2})$/.exec(tokens[i++] ?? '')
      if (!period) return null
      const from = time(period[1]!, period[2]!)
      const to = time(period[3]!, period[4]!)
      if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) return null
      groups.push({ group, from, to, wind: null })
    } else if (/(?:KT|MPS|KMH)$/.test(token) && !token.startsWith('WS')) {
      // Every other token ending in a speed unit is this group's wind, readable or not: it is never skipped.
      const current = groups[groups.length - 1]!
      if (current.wind) return null
      current.wind = readWind(token)
    }
  }
  if (groups.some((group) => (group.group === 'base' || group.group === 'FM') && !group.wind)) return null
  return groups
}

/** Every wind the TAF forecasts for the instant `at`: the prevailing one plus each change or temporary group covering it. */
export function tafForecast(body: string, start: number, end: number, at: number): TafForecast {
  if (![start, end, at].every(Number.isFinite) || start >= end || end - start > 48 * 3600000) return { status: 'unreadable' }
  const groups = readGroups(body, start, end)
  if (!groups) return { status: 'unreadable' }
  if (at < start || at >= end) return { status: 'outside' }
  let prevailing: TafGroupWind | null = null
  let changing: TafGroupWind[] = []
  let temporary: TafGroupWind[] = []
  for (const { group, from, to, wind } of groups) {
    if (!wind) continue
    const entry = { group, from, to, ...wind }
    if (group === 'base') prevailing = entry
    else if (group === 'FM') {
      if (at >= from) { prevailing = entry; changing = []; temporary = [] }
    } else if (group === 'BECMG') {
      // Before the end of the change the former wind may still blow, so both apply.
      if (at >= to) prevailing = entry
      else if (at >= from) changing.push(entry)
    } else if (at >= from && at <= to) temporary.push(entry)
  }
  const winds = [prevailing!, ...changing, ...temporary]
  const stronger = (a: TafGroupWind, b: TafGroupWind) => b.strengthKt > a.strengthKt || (b.strengthKt === a.strengthKt && b.meanKt > a.meanKt) ? b : a
  const strongest = winds.reduce(stronger)
  const usable = winds.filter((wind) => wind.value)
  const best = usable.length ? usable.reduce(stronger) : null
  return { status: 'ok', winds, strongest, take: best && strongest.strengthKt <= best.strengthKt ? best : null }
}
