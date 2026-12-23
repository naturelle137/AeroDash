import { CATALOGUE, type MessageKey, type MessageParams } from './catalogue'
import { useLocale, type AppLocale } from './locale'

/** Replaces `{name}` placeholders; an unknown placeholder stays visible rather than vanishing. */
function interpolate(template: string, params?: MessageParams): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole))
}

/**
 * Looks a message up in the chosen language. Reads the shared locale ref, so a call
 * inside a render function or computed re-evaluates when the pilot switches language.
 */
export function translate(key: MessageKey, params?: MessageParams, locale?: AppLocale): string {
  const lang = locale ?? useLocale().locale.value
  return interpolate(CATALOGUE[lang][key] ?? CATALOGUE.en[key] ?? key, params)
}

export function useI18n() {
  const { locale, setLocale } = useLocale()
  return {
    locale,
    setLocale,
    t: (key: MessageKey, params?: MessageParams) => translate(key, params, locale.value),
    n: (value: number, options?: Intl.NumberFormatOptions) => formatNumber(value, options, locale.value),
  }
}

/** Decimal comma in German, decimal point in English. Display only; stored values stay numbers. */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions, locale?: AppLocale): string {
  const lang = locale ?? useLocale().locale.value
  return new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-GB', { useGrouping: false, ...options }).format(value)
}
