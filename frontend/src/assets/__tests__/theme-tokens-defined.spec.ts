import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const srcDir = resolve(__dirname, '../..')
const assetsDir = resolve(__dirname, '..')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (name === '__tests__' || name === 'node_modules') return []
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

const DECL = /(--[\w-]+)\s*:/g
const REF = /var\(\s*(--[\w-]+)/g

/** Returns "file: --token" for every var() reference defined neither globally nor in the same file. */
export function undefinedTokens(files: Array<{ path: string; text: string }>, globalCss: string): string[] {
  const globals = new Set([...globalCss.matchAll(DECL)].map((m) => m[1]))
  const out: string[] = []
  for (const f of files) {
    const local = new Set([...f.text.matchAll(DECL)].map((m) => m[1]))
    const refs = new Set([...f.text.matchAll(REF)].map((m) => m[1] as string))
    for (const r of refs) if (!globals.has(r) && !local.has(r)) out.push(`${f.path}: ${r}`)
  }
  return out
}

const globalCss = walk(assetsDir)
  .filter((p) => p.endsWith('.css'))
  .map((p) => readFileSync(p, 'utf8'))
  .join('\n')

describe('theme tokens', () => {
  it('every var(--token) in Vue components is defined', () => {
    const files = walk(srcDir)
      .filter((p) => p.endsWith('.vue'))
      .map((p) => ({ path: p.slice(srcDir.length + 1), text: readFileSync(p, 'utf8') }))
    expect(undefinedTokens(files, globalCss)).toEqual([])
  })

  it('detects an undefined token and accepts a locally or globally defined one', () => {
    const files = [
      { path: 'a.vue', text: '.x { color: var(--color-nope, #000); }' },
      { path: 'b.vue', text: '.x { --local: 1px; margin: var(--local); color: var(--color-ok); }' },
    ]
    expect(undefinedTokens(files, ':root { --color-ok: #fff; }')).toEqual(['a.vue: --color-nope'])
  })
})
