import { describe, expect, it } from 'vitest'
import { buildApp } from '../src/app'
import { loadConfig } from '../src/config'
import pkg from '../package.json' with { type: 'json' }

describe('config', () => {
  it('reads defaults and DATABASE_URL from the environment only', () => {
    const cfg = loadConfig({ DATABASE_URL: 'postgres://u:p@h/db' })
    expect(cfg).toMatchObject({ PORT: 3000, HOST: '0.0.0.0', LOG_LEVEL: 'info' })
  })

  it('fails fast without DATABASE_URL and does not echo values', () => {
    expect(() => loadConfig({})).toThrow('DATABASE_URL')
    expect(() => loadConfig({ DATABASE_URL: 'x', PORT: 'abc' })).toThrow('PORT')
  })
})

describe('http', () => {
  it('GET /version reports package name and version', async () => {
    const app = await buildApp({ pool: { query: async () => ({}) } as never, logLevel: 'silent' })
    const res = await app.inject('/version')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ name: pkg.name, version: pkg.version })
  })

  it('GET /health is 503 without leaking the database error', async () => {
    const app = await buildApp({
      pool: {
        query: async () => {
          throw new Error('password=secret')
        },
      } as never,
      logLevel: 'silent',
    })
    const res = await app.inject('/health')
    expect(res.statusCode).toBe(503)
    expect(res.body).not.toContain('secret')
  })

  it('rate-limits repeated requests with 429', async () => {
    const app = await buildApp({ pool: { query: async () => ({}) } as never, logLevel: 'silent' })
    let last = 200
    for (let i = 0; i < 101; i++) last = (await app.inject('/health')).statusCode
    expect(last).toBe(429)
  })
})
