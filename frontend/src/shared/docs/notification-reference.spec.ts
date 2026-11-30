import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve(__dirname, '../..')
const GUIDES = {
  EN: resolve(SRC, '../../docs/user-guide/README.md'),
  DE: resolve(SRC, '../../docs/user-guide/README-DE.md'),
}
const CODE = /\b(?:INFO|WARN|ERR|CRIT)-[A-Z]{2,4}-\d{3}\b/g
// Fixtures used only by tests; never emitted by the production app.
const TEST_ONLY = new Set(['INFO-TEST-001', 'WARN-PF-123'])

function productionFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : productionFiles(path)
    return /\.(ts|vue)$/.test(name) && !/\.(spec|test)\./.test(name) ? [path] : []
  })
}

function emittedCodes(): string[] {
  const codes = new Set<string>()
  for (const file of productionFiles(SRC)) {
    for (const code of readFileSync(file, 'utf8').match(CODE) ?? []) codes.add(code)
  }
  return [...codes].filter((code) => !TEST_ONLY.has(code)).sort()
}

/** Codes in the guide's notification reference table, in listed order. */
function guideCodes(path: string): string[] {
  const text = readFileSync(path, 'utf8')
  const start = text.search(/^## .*(Notification reference|Benachrichtigungsreferenz)/m)
  expect(start, `${path} lacks the notification reference section`).toBeGreaterThanOrEqual(0)
  const rest = text.slice(start + 3)
  const end = rest.search(/^## /m)
  const section = end < 0 ? rest : rest.slice(0, end)
  return [...section.matchAll(/^\| `((?:INFO|WARN|ERR|CRIT)-[A-Z]{2,4}-\d{3})` \|/gm)].map((m) => m[1]!)
}

describe('user guide notification reference', () => {
  const emitted = emittedCodes()

  it('finds production notification codes', () => {
    expect(emitted.length).toBeGreaterThan(15)
  })

  for (const [lang, path] of Object.entries(GUIDES)) {
    it(`${lang} guide lists every production code emitted by frontend/src`, () => {
      const listed = guideCodes(path)
      expect(emitted.filter((code) => !listed.includes(code))).toEqual([])
      expect(listed.filter((code) => !emitted.includes(code))).toEqual([])
    })
  }

  it('EN and DE list the same codes in the same order', () => {
    expect(guideCodes(GUIDES.DE)).toEqual(guideCodes(GUIDES.EN))
  })
})
