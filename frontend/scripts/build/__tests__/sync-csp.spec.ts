import { describe, expect, it } from 'vitest'
import indexHtml from '../../../index.html?raw'
import { addSyncOriginsToCsp } from '../sync-csp'

describe('sync CSP', () => {
  it('leaves the policy untouched when sync is not configured', () => {
    expect(addSyncOriginsToCsp(indexHtml, {})).toBe(indexHtml)
    expect(addSyncOriginsToCsp(indexHtml, { VITE_SYNC_API_URL: 'not a url' })).toBe(indexHtml)
  })

  it('adds only the API and issuer origins to connect-src', () => {
    const html = addSyncOriginsToCsp(indexHtml, {
      VITE_SYNC_API_URL: 'https://sync.example.test/v1',
      VITE_OIDC_ISSUER: 'https://idp.example.test/realm',
    })
    const connect = /connect-src ([^;"]*)/.exec(html)![1]!
    expect(connect).toContain('https://sync.example.test https://idp.example.test')
    expect(connect).not.toContain('/v1')
    expect(html).toContain("default-src 'self'")
  })
})
