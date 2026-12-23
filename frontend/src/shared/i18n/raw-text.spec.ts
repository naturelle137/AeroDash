import { describe, expect, it } from 'vitest'

import { findRawText } from './raw-text'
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
