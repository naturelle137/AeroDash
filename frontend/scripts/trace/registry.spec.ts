import { describe, expect, it } from 'vitest'
import {
  buildRegistry,
  checkRegistry,
  classifyStatus,
  extractTests,
  parseModule,
  parseRequirements,
  readRegistry,
  serializeModule,
} from './registry'

describe('trace registry', () => {
  it('registers every documented requirement with a status and existing tests', () => {
    expect(checkRegistry(readRegistry())).toEqual([])
  })

  it('is identical to what the documents generate', () => {
    const generated = buildRegistry().sort((a, b) => a.prefix.localeCompare(b.prefix)).map((m) => parseModule(serializeModule(m), m.prefix))
    expect(readRegistry()).toEqual(generated)
  })

  it('fails when a registry entry is removed', () => {
    const registry = readRegistry()
    const pf = registry.find((m) => m.prefix === 'pf')!
    delete pf.entries['REQ-PF-001']
    expect(checkRegistry(registry)).toContain('REQ-PF-001: documented but not registered')
  })

  it('fails for an entry without document heading, a missing status or a missing test', () => {
    const registry = readRegistry()
    const pf = registry.find((m) => m.prefix === 'pf')!
    pf.entries['REQ-PF-999'] = { ...pf.entries['REQ-PF-001']!, tests: [] }
    pf.entries['REQ-PF-001'] = {
      ...pf.entries['REQ-PF-001']!,
      status: '' as never,
      tests: ['frontend/src/does-not-exist.spec.ts'],
    }
    const problems = checkRegistry(registry)
    expect(problems).toContain('REQ-PF-999: registered but has no document heading')
    expect(problems).toContain('REQ-PF-001: missing or unknown status ""')
    expect(problems).toContain(
      'REQ-PF-001: test path does not exist: frontend/src/does-not-exist.spec.ts',
    )
  })

  it('parses headings, status classes and test paths', () => {
    const [req] = parseRequirements(
      '### REQ-XX-001: Title\n\ntext\n\n**Status:** Partial. Tests: `a/b.spec.ts`, `x/c.feature`, `bare.spec.ts`, `d.ts`.\n',
      'x.md',
    )
    expect(req!.title).toBe('Title')
    expect(classifyStatus(req!.statusLine)).toBe('partial')
    expect(extractTests(req!.statusLine!)).toEqual(['a/b.spec.ts', 'x/c.feature'])
    expect(classifyStatus('Implemented for X')).toBe('implemented')
    expect(classifyStatus('Not implemented. Remote')).toBe('not-implemented')
    expect(classifyStatus(null)).toBeNull()
  })
})
