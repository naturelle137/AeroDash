import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf-8')

const netlify = read('../../../../netlify.toml')
const headersBlock = netlify.slice(netlify.indexOf('[[headers]]'))
const headerValue = (name: string) =>
  new RegExp(`^\\s*${name} = "([^"]*)"$`, 'm').exec(headersBlock)?.[1]

const directives = (csp: string) => csp.split(';').map((d) => d.trim()).filter(Boolean)

describe('HTTP security headers', () => {
  it('applies the header set to every path', () => {
    expect(headersBlock).toMatch(/\[\[headers\]\]\s+for = "\/\*"/)
    expect(headerValue('Strict-Transport-Security')).toMatch(/max-age=\d{7,}/)
    expect(headerValue('X-Content-Type-Options')).toBe('nosniff')
    expect(headerValue('Referrer-Policy')).toBe('no-referrer')
    expect(headerValue('Permissions-Policy')).toContain('geolocation=()')
  })

  it('sends the meta CSP plus frame-ancestors none', () => {
    const meta = /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(read('../../../index.html'))?.[1]
    const header = headerValue('Content-Security-Policy')
    expect(meta).toBeDefined()
    expect(header).toBeDefined()
    expect(directives(meta!)).not.toContain("frame-ancestors 'none'")
    expect(directives(header!)).toContain("frame-ancestors 'none'")
    expect(directives(header!).filter((d) => d !== "frame-ancestors 'none'")).toEqual(directives(meta!))
    expect(header).toContain("connect-src 'self' https://wxdecoder.com https://api.open-meteo.com")
  })

  it('keeps the build gating untouched', () => {
    expect(netlify).toContain('publish = "frontend/dist"')
  })
})

describe('service worker navigation fallback', () => {
  it('denylists non-HTML assets', () => {
    const src = read('../../../vite.config.ts')
    const m = /navigateFallbackDenylist: \[(.*)\]/.exec(src)
    expect(m).not.toBeNull()
    const patterns = [...m![1].matchAll(/\/((?:\\\/|[^/])+)\/([a-z]*)/g)].map((x) => new RegExp(x[1], x[2]))
    const denied = (path: string) => patterns.some((r) => r.test(path))
    expect(denied('/version.json')).toBe(true)
    expect(denied('/DISCLAIMER.md')).toBe(true)
    expect(denied('/')).toBe(false)
    expect(denied('/flight-prep')).toBe(false)
  })
})
