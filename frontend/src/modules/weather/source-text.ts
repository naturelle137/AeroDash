import { formatWhen } from '@/shared/i18n/date-text'
import { translate as t } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { METAR_SOURCE, TAF_SOURCE } from './source-patterns'

const when = (value: string) => formatWhen(value)

/** A TAF change group keeps its code; only the main forecast has a word of its own. */
export const tafGroupName = (group: string): string => group === 'base' ? t('wx.taf.prevailing') : group

type Groups = Record<string, string>
const HEADS: readonly (readonly [RegExp, (groups: Groups) => string])[] = [
  [METAR_SOURCE, g => t('bp.src.metar', { station: g.station!, time: when(g.time!) })],
  [TAF_SOURCE, g => [t('wx.source.taf', { station: g.station!, issued: when(g.issued!), from: when(g.from!), to: when(g.to!), time: when(g.time!) }),
    ...(g.group ? [t('wx.source.tafGroup', { group: tafGroupName(g.group) })] : []),
    ...(g.winds ? [t('wx.source.applicableWinds', { winds: g.winds })] : [])].join(', ')],
  [/^NWS forecast via wxdecoder\.com for (?<location>.+?), valid (?<valid>\S+), source fetched (?<fetched>\S+), retrieved (?<retrieved>[^;\s]+); source fetch time is not forecast issue time$/,
    g => t('wx.source.nws', { location: g.location!, valid: when(g.valid!), fetched: when(g.fetched!), retrieved: when(g.retrieved!) })],
  [/^Open-Meteo (?<model>DWD ICON forecast|model forecast) for (?<location>.+?) \(requested (?<latitude>[^,]+), (?<longitude>[^;]+); model grid (?<gridLatitude>[^,]+), (?<gridLongitude>[^)]+)\), valid (?<valid>\S+), retrieved (?<retrieved>[^;\s]+); model issue time unavailable(?:; ISA-derived model estimate from surface pressure at grid elevation (?<elevation>\S+) m, not official QNH)?$/,
    g => [t('wx.source.openMeteo', { ...g, model: t(g.model === 'model forecast' ? 'wx.source.modelGlobal' : 'wx.source.modelDwd'), valid: when(g.valid!), retrieved: when(g.retrieved!) }),
      ...(g.elevation ? [t('wx.source.openMeteoQnh', { elevation: g.elevation })] : [])].join('; ')],
]

// A pilot-entered forecast is one head followed by optional "; " parts; free source text stays as typed.
const PILOT = /^Pilot-entered forecast for (?<phase>departure|arrival), (?<location>.*?), (?<local>\d{4}-\d\d-\d\d \d\d:\d\d) local time \((?<utc>[^)]+)\)(?<rest>[\s\S]*)$/
// Listed from the end of the sentence, where the order of the parts is fixed.
const PARTS: readonly (readonly [RegExp, MessageKey, (groups: Groups) => Groups])[] = [
  [/; pilot-declared QNH validity: (?<from>[\d-]+ [\d:]+) to (?<to>[\d-]+ [\d:]+) local time \((?<utcFrom>\S+) to (?<utcTo>\S+) UTC; end exclusive\)$/,
    'wx.source.qnhValidity', g => ({ from: when(g.from!), to: when(g.to!), utcFrom: when(g.utcFrom!), utcTo: when(g.utcTo!) })],
  [/; pilot-declared QNH time type: issue$/, 'wx.source.qnhTimeIssue', () => ({})],
  [/; pilot-declared QNH time type: retrieval$/, 'wx.source.qnhTimeRetrieval', () => ({})],
  [/; pilot-declared QNH source time: (?<local>[\d-]+ [\d:]+) local time \((?<utc>[^)]+)\)$/, 'wx.source.qnhTime', g => ({ local: when(g.local!), utc: when(g.utc!) })],
  [/; pilot-declared QNH source: (?<source>[\s\S]*)$/, 'wx.source.qnhSource', g => ({ source: g.source! })],
  [/; pilot-entered QNH: (?<value>[^;]*)$/, 'wx.source.pilotQnh', g => ({ value: g.value! })],
]

function pilotForecast(groups: Groups): string {
  let rest = groups.rest!
  const parts: string[] = []
  for (const [pattern, key, params] of PARTS) {
    const match = pattern.exec(rest)
    if (!match) continue
    parts.unshift(t(key, params({ ...match.groups })))
    rest = rest.slice(0, match.index)
  }
  const head = t('wx.source.pilot', { phase: t(`wx.source.${groups.phase as 'departure' | 'arrival'}`), location: groups.location!, local: when(groups.local!), utc: when(groups.utc!) })
  return [`${head}${rest}`, ...parts].join('; ')
}

/** A stored weather source sentence in the chosen language with readable times; unknown text stays as it is. */
export function localizeWeatherSource(source: string): string
export function localizeWeatherSource(source: string | null): string | null
export function localizeWeatherSource(source: string | null): string | null {
  if (source === null) return null
  for (const [pattern, word] of HEADS) {
    const match = pattern.exec(source)
    if (match) return word({ ...match.groups })
  }
  const pilot = PILOT.exec(source)
  return pilot ? pilotForecast({ ...pilot.groups }) : source
}
