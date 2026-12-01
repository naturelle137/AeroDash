import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

const source = readFileSync(resolve(__dirname, '../MassBalanceView.vue'), 'utf8')
const rule = (selector: string) => {
  const start = source.indexOf(`\n${selector} {`)
  if (start < 0) return ''
  const open = source.indexOf('{', start)
  return source.slice(open + 1, source.indexOf('}', open))
}

describe('REQ-MB-029 — within-limit banner and badges are neutral', () => {
  it.each([
    '.banner--success',
    '.state-badge--success',
    '.prep-sticky-strip__state-badge--success',
  ])('%s uses no success or green colour token', (selector) => {
    const css = rule(selector)
    expect(css).not.toBe('')
    expect(css).not.toMatch(/success|green|#0|rgb/i)
    expect(css).toContain('--color-surface-alt')
  })

  it('the warning and critical banners stay distinct from the neutral one', () => {
    expect(rule('.banner--warning')).not.toBe(rule('.banner--success'))
    expect(rule('.banner--critical')).not.toBe(rule('.banner--success'))
  })
})
