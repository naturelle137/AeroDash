import { translate } from '@/shared/i18n/translate'
import { describe, expect, it } from 'vitest'

const sources = import.meta.glob<string>(
  ['../../**/*.ts', '../../**/*.vue', '!../../**/*.{spec,test}.ts', '!../../**/__tests__/**'],
  { query: '?raw', import: 'default', eager: true },
)
const GUIDES: { EN: string; DE: string } = {
  EN:
    Object.values(
      import.meta.glob<string>('../../../../docs/user-guide/README.md', {
        query: '?raw',
        import: 'default',
        eager: true,
      }),
    )[0] ?? '',
  DE:
    Object.values(
      import.meta.glob<string>('../../../../docs/user-guide/README-DE.md', {
        query: '?raw',
        import: 'default',
        eager: true,
      }),
    )[0] ?? '',
}
const CODE = /\b(?:INFO|WARN|ERR|CRIT)-[A-Z]{2,4}-\d{3}\b/g
// Fixtures used only by tests; never emitted by the production app.
const TEST_ONLY = new Set(['INFO-TEST-001', 'WARN-PF-123'])

function emittedCodes(): string[] {
  const codes = new Set<string>()
  for (const text of Object.values(sources)) {
    for (const code of text.match(CODE) ?? []) codes.add(code)
  }
  return [...codes].filter((code) => !TEST_ONLY.has(code)).sort()
}

/** Codes in the guide's notification reference table, in listed order. */
function guideCodes(text: string): string[] {
  const start = text.search(/^## .*(Notification reference|Benachrichtigungsreferenz)/m)
  expect(start, `guide lacks the notification reference section`).toBeGreaterThanOrEqual(0)
  const rest = text.slice(start + 3)
  const end = rest.search(/^## /m)
  const section = end < 0 ? rest : rest.slice(0, end)
  return [...section.matchAll(/^\| `((?:INFO|WARN|ERR|CRIT)-[A-Z]{2,4}-\d{3})` \|/gm)].map(
    (m) => m[1]!,
  )
}

describe('user guide notification reference', () => {
  const emitted = emittedCodes()

  it('finds production notification codes', () => {
    expect(emitted.length).toBeGreaterThan(15)
  })

  for (const [lang, text] of Object.entries(GUIDES)) {
    it(`${lang} guide lists every production code emitted by frontend/src`, () => {
      const listed = guideCodes(text)
      expect(emitted.filter((code) => !listed.includes(code))).toEqual([])
      expect(listed.filter((code) => !emitted.includes(code))).toEqual([])
    })
  }

  it('EN and DE list the same codes in the same order', () => {
    expect(guideCodes(GUIDES.DE)).toEqual(guideCodes(GUIDES.EN))
  })

  it('EN and DE guides have the same numbered sections, including the app-use topics', () => {
    const numbers = (text: string) => [...text.matchAll(/^## (\d+)\. /gm)].map((m) => m[1])
    expect(numbers(GUIDES.DE)).toEqual(numbers(GUIDES.EN))
    expect(numbers(GUIDES.EN)).toHaveLength(12)
    expect(GUIDES.EN).toContain('## 12. Unit conventions')
    expect(GUIDES.DE).toContain('## 12. Einheitenkonventionen')
    const controls = ['fleet.weigh.emptyMoment', 'ui.newPrep.button', 'ui.undo.action', 'shell.theme.toDark', 'shell.error.title', 'shell.error.restart'] as const
    for (const [locale, text] of [['en', GUIDES.EN], ['de', GUIDES.DE]] as const) {
      for (const key of controls) expect(text).toContain(translate(key, undefined, locale))
    }
  })
})
