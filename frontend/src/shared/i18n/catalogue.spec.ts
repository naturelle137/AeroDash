import { describe, expect, it } from 'vitest'

import { AREAS, CATALOGUE } from './catalogue'
import { formatNumber, translate } from './translate'

describe('message catalogue', () => {
  it('has every key in both languages, non-empty', () => {
    expect(Object.keys(CATALOGUE.de).sort()).toEqual(Object.keys(CATALOGUE.en).sort())
    for (const lang of ['en', 'de'] as const) {
      for (const [key, value] of Object.entries(CATALOGUE[lang])) expect(`${lang} ${key}: ${value.trim() === '' ? 'empty' : 'ok'}`).toBe(`${lang} ${key}: ok`)
    }
  })
  it('keeps the same placeholders in both languages', () => {
    const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const [key, en] of Object.entries(CATALOGUE.en)) expect({ key, names: names(CATALOGUE.de[key] ?? '') }).toEqual({ key, names: names(en) })
  })
  it('does not define a key in two areas', () => {
    const seen = new Set<string>()
    for (const area of Object.values(AREAS)) {
      for (const key of Object.keys(area.en)) {
        expect({ key, duplicate: seen.has(key) }).toEqual({ key, duplicate: false })
        seen.add(key)
      }
    }
  })
  it('interpolates and falls back to the key', () => {
    expect(translate('shell.language.label', undefined, 'de')).toBe('Sprache')
    expect(translate('nope.missing' as never, undefined, 'en')).toBe('nope.missing')
  })
  it('formats numbers by language', () => {
    expect(formatNumber(1.5, undefined, 'de')).toBe('1,5')
    expect(formatNumber(1.5, undefined, 'en')).toBe('1.5')
  })
})
