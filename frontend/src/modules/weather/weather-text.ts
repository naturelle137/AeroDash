import type { MessageKey, MessageParams } from '@/shared/i18n/catalogue'
import { useLocale } from '@/shared/i18n/locale'
import { translate } from '@/shared/i18n/translate'

/** A status line kept as key + params, so it follows the language when the pilot switches it. */
export interface Msg { key: MessageKey; params?: MessageParams }
export const msg = (key: MessageKey, params?: MessageParams): Msg => (params ? { key, params } : { key })
export const msgText = (m: Msg | null): string => (m ? translate(m.key, m.params) : '')

const FIELD_LABELS: Record<string, MessageKey> = {
  Temperature: 'wx.field.Temperature',
  QNH: 'wx.field.QNH',
  'Wind direction': 'wx.field.WindDirection',
  'Wind speed': 'wx.field.WindSpeed',
  'Gust speed': 'wx.field.GustSpeed',
}
const fieldLabel = (label: string): string => (FIELD_LABELS[label] ? translate(FIELD_LABELS[label]) : label)

/**
 * The language-neutral core builds weather entry checks as English text. The panel shows
 * them in the chosen language by recognising each known sentence; an unknown one stays as is.
 */
export function entryCheckText(en: string | null | undefined): string | null {
  if (!en) return null
  const label = '(Temperature|QNH|Wind direction|Wind speed|Gust speed)'
  let m: RegExpExecArray | null
  if ((m = new RegExp(`^${label} must be a (finite )?number\\.$`).exec(en))) return translate(m[2] ? 'wx.err.finiteNumber' : 'wx.err.number', { label: fieldLabel(m[1]!) })
  if ((m = new RegExp(`^"(.*)" is ambiguous for ${label}: it could mean (\\S+) or (\\S+)\\. Enter it with a decimal point or without a separator\\.$`).exec(en))) return translate('wx.err.ambiguous', { text: m[1]!, label: fieldLabel(m[2]!), a: m[3]!, b: m[4]! })
  if ((m = new RegExp(`^${label} must be a number from 1 to 360 degrees; variable direction is not supported\\.$`).exec(en))) return translate('wx.err.bearing', { label: fieldLabel(m[1]!) })
  if ((m = new RegExp(`^${label} must be from 1 to 360 degrees\\.$`).exec(en))) return translate('wx.err.bearingRange', { label: fieldLabel(m[1]!) })
  if ((m = new RegExp(`^${label} must be a number from 0 to (\\d+)\\.$`).exec(en))) return translate('wx.err.speedRange', { label: fieldLabel(m[1]!), max: m[2]! })
  if (en === 'Gust speed is below the wind speed.') return translate('wx.err.gustBelowWind')
  if ((m = /^WARNING WARN-UI-001: Temperature (\S+) (\S+) is outside the standard (\S+)–(\S+) °C range\. Check the value\.$/.exec(en))) return translate('wx.warn.temperature', { value: m[1]!, unit: m[2]!, min: m[3]!, max: m[4]! })
  if ((m = /^WARNING WARN-UI-001: QNH (\S+) (\S+)(?: \((\S+) hPa\))? is outside the standard (\S+)–(\S+) hPa range\. Check the value\.$/.exec(en))) {
    return translate(m[3] ? 'wx.warn.qnhConverted' : 'wx.warn.qnh', { value: m[1]!, unit: m[2]!, hpa: m[3] ?? '', min: m[4]!, max: m[5]! })
  }
  return en
}

/** Model weather classification (WMO code text from the forecast parser) in the chosen language. */
export function modelWeatherText(en: string): string {
  const key = `wx.wmo.${en.replace(/ (\w)/g, (_, c: string) => c.toUpperCase())}` as MessageKey
  const text = translate(key)
  return text === key ? en : text
}

/** Decimal comma in German; the digits stay exactly as parsed so no precision is lost or added. */
export function localDecimal(value: number | string): string {
  const text = String(value)
  return useLocale().locale.value === 'de' ? text.replace('.', ',') : text
}
