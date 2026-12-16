import { describe, expect, it } from 'vitest'
import { formatShareCode, generateShareCode, hashShareCode, normaliseShareCode } from '../src/share/code'

describe('share code', () => {
  it('has 26 characters of an unambiguous alphabet and does not repeat', () => {
    const codes = new Set(Array.from({ length: 2000 }, generateShareCode))
    expect(codes.size).toBe(2000)
    for (const c of codes) expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/)
  })

  it('uses every position of the alphabet (no biased or constant characters)', () => {
    const seen = Array.from({ length: 26 }, () => new Set<string>())
    for (let i = 0; i < 3000; i++) [...generateShareCode()].forEach((ch, p) => seen[p]!.add(ch))
    for (const s of seen) expect(s.size).toBe(32)
  })

  it('round-trips through display grouping and tolerant typing', () => {
    const code = generateShareCode()
    const shown = formatShareCode(code)
    expect(shown).toHaveLength(31)
    expect(normaliseShareCode(shown)).toBe(code)
    expect(normaliseShareCode(` ${shown.toLowerCase()} `)).toBe(code)
    expect(normaliseShareCode('O'.repeat(26))).toBe('0'.repeat(26))
    expect(normaliseShareCode('IL'.repeat(13))).toBe('1'.repeat(26))
  })

  it('rejects input that cannot be a code', () => {
    for (const bad of ['', 'ABC', 'U'.repeat(26), `${'A'.repeat(25)}!`, 'A'.repeat(27)]) expect(normaliseShareCode(bad)).toBeNull()
  })

  it('hashes the canonical form with SHA-256', () => {
    expect(hashShareCode('0'.repeat(26))).toHaveLength(32)
    expect(hashShareCode('A'.repeat(26)).equals(hashShareCode('A'.repeat(26)))).toBe(true)
  })
})
