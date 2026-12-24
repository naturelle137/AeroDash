import { useLocale, type AppLocale } from './locale'

const STAMP = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?)?$/

/**
 * A stored date or time in the chosen language: German "24.12.2026, 10:50 UTC", English
 * "2026-12-24 10:50 UTC". A value with a zone is converted to UTC and says so; one without (a date,
 * or a local time as typed) keeps its digits and names no zone. Anything else is returned unchanged.
 * Display only.
 */
export function formatWhen(value: string, locale?: AppLocale): string {
  const match = STAMP.exec(value)
  if (!match) return value
  let [, year, month, day, hour, minute] = match
  const zone = match[6]
  // A date that does not exist stays as stored rather than rolling over into another one.
  const calendar = new Date(`${year}-${month}-${day}T00:00:00Z`)
  if (Number.isNaN(calendar.getTime()) || calendar.getUTCDate() !== Number(day)) return value
  if (zone) {
    const instant = new Date(value.replace(' ', 'T'))
    if (Number.isNaN(instant.getTime())) return value
    ;[, year, month, day, hour, minute] = STAMP.exec(instant.toISOString())!
  }
  const german = (locale ?? useLocale().locale.value) === 'de'
  const date = german ? `${day}.${month}.${year}` : `${year}-${month}-${day}`
  if (hour === undefined) return date
  return `${date}${german ? ',' : ''} ${hour}:${minute}${zone ? ' UTC' : ''}`
}
