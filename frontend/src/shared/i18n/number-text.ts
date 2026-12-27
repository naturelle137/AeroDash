import { useLocale, type AppLocale } from './locale'

/**
 * Re-renders English-formatted numbers ("1,000.5") for the chosen language ("1.000,5"). For text
 * already built by number formatters that only know the English style; display only, stored values stay numbers.
 */
export function localizeNumberText(text: string, locale?: AppLocale): string {
  if ((locale ?? useLocale().locale.value) !== 'de') return text
  return text.replace(/\d[\d.,]*\d|\d/g, (token) => token.replace(/[.,]/g, (c) => (c === ',' ? '.' : ',')))
}
