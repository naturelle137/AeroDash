import type { MessageKey, MessageParams } from '@/shared/i18n/catalogue'
import { textOf } from '@/shared/i18n/localized'
import { translate } from '@/shared/i18n/translate'
import { useLocale } from '@/shared/i18n/locale'

/**
 * The P1 core produces a few English sentences (input errors, entry warnings, wind-limit notes) that
 * Performance shows. The core stays free of UI language, so this table recognises exactly those
 * sentences and renders them from the catalogue; anything unrecognised is shown unchanged.
 */

const LABEL_KEYS: Record<string, MessageKey> = {
  'QNH in hPa': 'perf.core.label.qnhHpa',
  'field elevation': 'perf.core.label.fieldElevation',
  mass: 'perf.core.label.mass',
  'pressure altitude': 'perf.core.label.pressureAltitude',
  'obstacle height': 'perf.core.label.obstacleHeight',
  'obstacle distance': 'perf.core.label.obstacleDistance',
  'the additive wind correction': 'perf.core.label.addWind',
  'the additive surface correction': 'perf.core.label.addSurface',
  'the additive takeoff slope correction': 'perf.core.label.addTakeoffSlope',
  'the additive landing slope correction': 'perf.core.label.addLandingSlope',
  'Runway heading': 'perf.core.label.runwayHeading',
  'Wind direction': 'perf.core.label.windDirection',
  'Wind speed': 'perf.core.label.windSpeed',
  'Gust speed': 'perf.core.label.gustSpeed',
  'Total wind': 'perf.core.label.totalWind',
  Tailwind: 'perf.core.label.tailwind',
  Crosswind: 'perf.core.label.crosswind',
  Gust: 'perf.core.label.gust',
  Limit: 'perf.core.label.limit',
  Demonstrated: 'perf.core.label.demonstrated',
  'manual wind': 'perf.core.label.manualWind',
  'retrieved gust': 'perf.core.label.retrievedGust',
  'manual gust': 'perf.core.label.manualGust',
  'runway heading missing': 'perf.core.label.headingMissing',
  'wind direction missing': 'perf.core.label.directionMissing',
  'wind speed missing': 'perf.core.label.speedMissing',
  'runway heading invalid': 'perf.core.label.headingInvalid',
  'wind direction invalid': 'perf.core.label.directionInvalid',
  'wind speed invalid': 'perf.core.label.speedInvalid',
  'wind speed unit invalid': 'perf.core.label.unitInvalid',
  'wind speed unit missing': 'perf.core.label.unitMissing',
  'magnetic variation invalid': 'perf.core.label.variationInvalid',
  'magnetic variation missing': 'perf.core.label.variationMissing',
  'gust speed invalid': 'perf.core.label.gustInvalid',
  'runway not selected': 'perf.core.label.runwayUnselected',
}

type Rule = { re: RegExp; key: MessageKey; derive?: (groups: Record<string, string>) => Record<string, string> }
const CONVERTED = (groups: Record<string, string>) => ({ converted: groups.conv ? ` (${groups.conv} ${groups.cunit})` : '' })
const RULES: readonly Rule[] = [
  { re: /^"(?<text>[\s\S]*)" is ambiguous for (?<label>.+?): it could mean (?<a>\S+) or (?<b>\S+)\. Enter it with a decimal point or without a separator\.$/, key: 'perf.core.ambiguous' },
  { re: /^Select the QNH unit \(hPa, inHg or mmHg\)\.$/, key: 'perf.core.qnhUnit' },
  { re: /^Enter QNH as a decimal number\.$/, key: 'perf.core.qnhNumber' },
  { re: /^QNH (?<qnh>\S+) (?<unit>\S+) \((?<hpa>[\d.]+) hPa\) is outside the supported (?<min>\S+)–(?<max>\S+) hPa model range\.$/, key: 'perf.core.qnhModelRange' },
  { re: /^Select the field elevation unit \(ft or m\)\.$/, key: 'perf.core.elevationUnit' },
  { re: /^Enter field elevation as a decimal number\.$/, key: 'perf.core.elevationNumber' },
  { re: /^Field elevation is outside the supported (?<min>\S+) to (?<max>\S+) ft \((?<mmin>\S+) to (?<mmax>\S+) m\) model range\.$/, key: 'perf.core.elevationModelRange' },
  { re: /^(?<prefix>WARNING WARN-UI-001: )?Temperature (?<value>\S+) (?<unit>\S+) is outside the standard (?<min>\S+)–(?<max>\S+) °C range\. Check the value\.$/, key: 'perf.core.temperatureWarning' },
  { re: /^(?<prefix>WARNING WARN-UI-001: )?QNH (?<value>\S+) (?<unit>\S+?)(?: \((?<conv>[\d.]+) hPa\))? is outside the standard (?<min>\S+)–(?<max>\S+) hPa range\. Check the value\.$/, key: 'perf.core.qnhWarning', derive: (g) => ({ converted: g.conv ? ` (${g.conv} hPa)` : '' }) },
  { re: /^Enter a number as text\.$/, key: 'perf.core.numberAsText' },
  { re: /^Select a wind speed unit\.$/, key: 'perf.core.windUnit' },
  { re: /^Variation must be a number from 0 to 180 degrees\.$/, key: 'perf.core.variation' },
  { re: /^Enter the wind speed \(0 for calm\)\.$/, key: 'perf.core.enterWindSpeed' },
  { re: /^Enter the runway heading\.$/, key: 'perf.core.enterHeading' },
  { re: /^Enter the wind direction\.$/, key: 'perf.core.enterDirection' },
  { re: /^Gust speed is below the wind speed\.$/, key: 'perf.core.gustBelow' },
  { re: /^(?<label>Runway heading|Wind direction) must be a number from 1 to 360 degrees; variable direction is not supported\.$/, key: 'perf.core.bearingNumber' },
  { re: /^(?<label>Runway heading|Wind direction) must be from 1 to 360 degrees\.$/, key: 'perf.core.bearingRange' },
  { re: /^(?<label>Wind speed|Gust speed) must be a number from 0 to (?<max>\d+)\.$/, key: 'perf.core.speedRange' },
  { re: /^(?<component>Total wind|Tailwind|Crosswind|Gust) exceeds (?<classification>Limit|Demonstrated) (?<value>\S+) (?<unit>\S+)(?: \((?<conv>\S+) (?<cunit>\S+)\))? \((?<provenance>manual wind|retrieved gust|manual gust)\)\.$/, key: 'perf.core.windLimitExceeded', derive: CONVERTED },
  { re: /^(?<component>Total wind|Tailwind|Crosswind|Gust) exceeds (?<classification>Limit|Demonstrated) (?<value>\S+) (?<unit>\S+)(?: \((?<conv>\S+) (?<cunit>\S+)\))? \((?<provenance>manual wind|retrieved gust|manual gust)\) at destination (?<place>.+)\.$/, key: 'perf.core.windLimitDestination', derive: CONVERTED },
  { re: /^(?<component>Total wind|Tailwind|Crosswind|Gust) exceeds (?<classification>Limit|Demonstrated) (?<value>\S+) (?<unit>\S+)(?: \((?<conv>\S+) (?<cunit>\S+)\))? \((?<provenance>manual wind|retrieved gust|manual gust)\) at alternate (?<place>.+)\.$/, key: 'perf.core.windLimitAlternate', derive: CONVERTED },
  { re: /^Wind limits are not checked while the reference is uncertain\.$/, key: 'perf.core.windUncertain' },
  { re: /^No limit warning does not mean the wind is within limits\.$/, key: 'perf.core.windLimitsNote' },
  { re: /^The POH corrections state no tailwind rule\.$/, key: 'perf.core.pohNoTailwind' },
  { re: /^The POH corrections state no rule for the runway condition (?<condition>.+)\.$/, key: 'perf.core.pohNoCondition' },
  { re: /^The POH corrections state no (?<direction>uphill|downhill) slope rule\.$/, key: 'perf.core.pohNoSlope' },
  { re: /^A POH correction reduces the distance to zero or below for the entered condition\.$/, key: 'perf.core.pohZero' },
  { re: /^The POH corrections produce an invalid distance\.$/, key: 'perf.core.pohInvalid' },
  { re: /^Unknown \(date outside the published AIRAC schedule or before the save date\); no staleness verdict$/, key: 'perf.core.airacUnknown' },
  { re: /^Saved in the current AIRAC cycle; source currency remains unverified$/, key: 'perf.core.airacCurrent' },
  { re: /^1 AIRAC cycle since saved; the declaration may be superseded, re-verify against the current AIP$/, key: 'perf.core.airacOne' },
  { re: /^(?<cycles>\d+) AIRAC cycles? since saved; the declaration may be superseded, re-verify against the current AIP$/, key: 'perf.core.airacOld' },
]

/** Values that are numbers in the core's sentences; the reader's language decides their decimal sign. */
const NUMBERS = ['value', 'converted', 'qnh', 'hpa', 'min', 'max', 'mmin', 'mmax'] as const

const DIRECTIONS: Record<string, MessageKey> = { uphill: 'perf.core.label.uphill', downhill: 'perf.core.label.downhill' }

/** The catalogue key and values for a recognised core sentence, or null. Words are keyed `<name>Key` and numbers `<name>Num`, so `textOf` words both at display time. */
export function coreTextKey(text: string): { key: MessageKey; params: MessageParams; prefixed: boolean } | null {
  for (const rule of RULES) {
    const match = rule.re.exec(text)
    if (!match) continue
    const groups: Record<string, string> = { ...match.groups }
    const params: Record<string, string> = { ...groups, ...rule.derive?.(groups) }
    for (const name of ['label', 'component', 'classification', 'provenance', 'condition', 'direction'] as const) {
      const value = params[name]
      if (value === undefined) continue
      const key = name === 'condition' ? `apt.cond.${value}` : name === 'direction' ? DIRECTIONS[value] : LABEL_KEYS[value]
      if (!key) continue
      params[`${name}Key`] = key
      delete params[name]
    }
    for (const name of NUMBERS) {
      const value = params[name]
      if (value === undefined) continue
      params[`${name}Num`] = value
      delete params[name]
    }
    const prefixed = params.prefix !== undefined
    delete params.prefix
    return { key: rule.key, params, prefixed }
  }
  return null
}

/** Catalogue key and values of a core sentence, for a shared notification rendered in the chosen language. */
export function keyedCoreText(message: string): { messageKey?: MessageKey; params?: Record<string, string | number> } {
  const hit = coreTextKey(message)
  return hit ? { messageKey: hit.key, params: hit.params as Record<string, string | number> } : {}
}

/** Names of the missing or invalid wind inputs ("runway heading missing, wind direction invalid"), each part translated. */
function localiseNameList(text: string): string | null {
  const parts = text.split(', ')
  if (!parts.every((part) => part in LABEL_KEYS)) return null
  return parts.map((part) => translate(LABEL_KEYS[part]!)).join(', ')
}

/** English stays as the core wrote it; German renders recognised sentences from the catalogue. */
export function localizeCoreText<T extends string | null>(text: T): T {
  if (text === null || useLocale().locale.value === 'en') return text
  const names = localiseNameList(text)
  if (names !== null) return names as T
  const hit = coreTextKey(text)
  return (hit ? (hit.prefixed ? translate('perf.core.warnPrefix') : '') + textOf(hit) : text) as T
}

/** Decimal comma in German for text a formatter already built with a point; English is unchanged. */
export function localiseDecimal(text: string): string {
  return useLocale().locale.value === 'de' ? text.replace('.', ',') : text
}
