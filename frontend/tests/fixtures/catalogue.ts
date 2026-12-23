import type { Locator, Page } from '@playwright/test'
import { CATALOGUE, type MessageKey } from '../../src/shared/i18n/catalogue'

// Visible UI text for specs that run in a given language: read it from the app's catalogue,
// so a copy change cannot silently break a selector.
export function msg(locale: 'en' | 'de', key: MessageKey): string {
  const text = CATALOGUE[locale][key]
  if (text === undefined) throw new Error(`Unknown message key ${key}`)
  return text
}

// The details/summary help toggle ("Hilfe: X" / "X help") in the given language.
export function helpToggle(page: Page, lang: 'en' | 'de', label: string): Locator {
  return page.getByLabel(msg(lang, 'perf.help.aria').replace('{label}', label), { exact: true })
}
