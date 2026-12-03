import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(resolve(__dirname, path), 'utf8')
const css = read('../critical-alert.css')

describe('shared CRITICAL alert style', () => {
  it('is loaded by the application', () => {
    expect(read('../../main.ts')).toContain("import './assets/critical-alert.css'")
  })
  it('flashes once per second and carries a thicker border', () => {
    expect(css).toMatch(/\.banner--flashing\s*\{\s*animation: banner-flash 1s steps\(1, end\) infinite;/)
    expect(css).toMatch(/\.banner--critical\s*\{[^}]*border: 3px solid/)
  })
  it('is static under prefers-reduced-motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.banner--flashing\s*\{\s*animation: none;/)
  })
})
