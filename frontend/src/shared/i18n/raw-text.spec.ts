import { describe, expect, it } from 'vitest'

import { findRawText } from './raw-text'
import { findRawTsText } from './raw-ts-text'
import { RAW_TS_ALLOWED } from './raw-ts-allowed'
import { ENFORCED_COMPONENTS } from './i18n-enforced'

const sources = import.meta.glob('/src/**/*.vue', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

describe('raw text detector', () => {
  it('flags text nodes and literal text attributes', () => {
    const found = findRawText(`<template><div><button aria-label="Close" title="Shut" :placeholder="x ? 'Enter value' : t('k')">Save now</button><span>{{ v }}</span><p>kg</p><p>QNH</p></div></template>`)
    expect(found.map((f) => f.text)).toEqual(['aria-label="Close"', 'title="Shut"', ':placeholder Enter value', 'Save now'])
  })
  it('accepts catalogue lookups, units and abbreviations', () => {
    expect(findRawText(`<template><label :for="id">{{ t('a.b') }} <abbr>TORA</abbr> kg</label><input :aria-label="t('x')" /></template>`)).toEqual([])
  })
})

describe('the Briefing Pack and its chart are covered', () => {
  it('lists every component in modules/export and the CG chart', () => {
    const exported = Object.keys(sources).filter((file) => file.startsWith('/src/modules/export/')).map((file) => file.replace('/src/', ''))
    for (const file of [...exported, 'modules/mass-balance/components/CGEnvelopeChart.vue']) expect({ file, enforced: ENFORCED_COMPONENTS.includes(file) }).toEqual({ file, enforced: true })
  })
})

describe('migrated components carry no raw UI text', () => {
  it('lists existing files', () => {
    for (const file of ENFORCED_COMPONENTS) expect({ file, found: typeof sources[`/src/${file}`] }).toEqual({ file, found: 'string' })
  })
  it.each(ENFORCED_COMPONENTS.map((file) => [file]))('%s', (file) => {
    expect(findRawText(sources[`/src/${file}`] ?? '')).toEqual([])
  })
})

describe('every component is covered', () => {
  // Components with no text of their own may stay unlisted; any other .vue file must be migrated.
  it('has no unlisted component with raw UI text', () => {
    const listed = new Set(ENFORCED_COMPONENTS)
    const offenders = Object.entries(sources)
      .map(([path, source]) => ({ file: path.replace('/src/', ''), count: findRawText(source).length }))
      .filter(({ file, count }) => !listed.has(file) && !file.includes('/__tests__/') && count > 0)
    expect(offenders).toEqual([])
  })
})

/** Services, stores and other scripts. P1 words its refusals in English and is mapped at display. */
const scripts = Object.fromEntries(Object.entries(import.meta.glob([
  '/src/**/*.ts', '!/src/core/**', '!/src/**/*.spec.ts', '!/src/**/__tests__/**', '!/src/**/*.fixture.ts', '!/src/**/*.fixtures.ts',
  // The catalogue itself, the bilingual gate and help texts, and aircraft product data.
  '!/src/shared/i18n/messages/**', '!/src/shared/i18n/info-terms.ts', '!/src/shared/i18n/raw-ts-allowed.ts',
  '!/src/shared/disclaimer/disclaimer-gate-text.ts', '!/src/modules/mass-balance/data/**',
], { query: '?raw', import: 'default', eager: true }) as Record<string, string>).map(([path, source]) => [path.replace('/src/', ''), source]))

describe('raw text detector for scripts', () => {
  it('flags sentences and shown single words', () => {
    const found = findRawTsText(`const a: Status = 'idle'
      throw new Error('Enter your name first.')
      const b = { message: \`Row ${'$'}{i} is empty\`, label: 'Landing', id: 'Landing' }
      const c = count === 0 ? 'Not entered' : translate('x.y')`)
    expect(found.map((f) => f.text)).toEqual(['Enter your name first.', 'Row {} is empty', 'Landing', 'Not entered'])
  })
  it('ignores logs, lookups, imports and types', () => {
    expect(findRawTsText(`import x from './a b'
      type T = 'two words'
      logger.warn('Sign-in failed', { code: 'X' }); document.querySelector('nav, p')
      translate('some.key', { n: 1 })`)).toEqual([])
  })
})

describe('services and stores carry no unlisted English text', () => {
  it.each(Object.keys(scripts).map((file) => [file]))('%s', (file) => {
    const allowed = new Set(RAW_TS_ALLOWED[file]?.texts)
    expect(findRawTsText(scripts[file]!).filter((found) => !allowed.has(found.text))).toEqual([])
  })
  it('lists no exemption that is no longer in the code', () => {
    for (const [file, { texts }] of Object.entries(RAW_TS_ALLOWED)) {
      const present = new Set(findRawTsText(scripts[file] ?? '').map((found) => found.text))
      expect({ file, stale: texts.filter((text) => !present.has(text)) }).toEqual({ file, stale: [] })
    }
  })
})
