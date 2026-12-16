import { beforeEach, describe, expect, it, vi } from 'vitest'
import { beginSignIn, completeSignIn, OidcError, pkceChallenge, PENDING_KEY, refreshTokens } from './oidc-client'
import { getOidcConfig } from './oidc-config'

const env = {
  VITE_SYNC_API_URL: 'https://sync.example.test',
  VITE_OIDC_ISSUER: 'https://idp.example.test/realm/',
  VITE_OIDC_CLIENT_ID: 'aerodash-spa',
}
const loc = { origin: 'https://app.example.test' }
const cfg = getOidcConfig(env, loc, '/')!

const discovery = {
  authorization_endpoint: 'https://idp.example.test/realm/authorize',
  token_endpoint: 'https://idp.example.test/realm/token',
}

function fakeFetch(tokenBody: unknown = { access_token: 'AT', expires_in: 600, refresh_token: 'RT' }, tokenStatus = 200) {
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input)
    if (url.endsWith('/.well-known/openid-configuration')) return new Response(JSON.stringify(discovery))
    return new Response(JSON.stringify(tokenBody), { status: tokenStatus })
  })
}

beforeEach(() => sessionStorage.clear())

describe('oidc config', () => {
  it('is null unless sync API, issuer and client id are all set', () => {
    expect(getOidcConfig({}, loc, '/')).toBeNull()
    expect(getOidcConfig({ ...env, VITE_SYNC_API_URL: '' }, loc, '/')).toBeNull()
    expect(getOidcConfig({ ...env, VITE_OIDC_ISSUER: '' }, loc, '/')).toBeNull()
    expect(getOidcConfig({ ...env, VITE_OIDC_CLIENT_ID: ' ' }, loc, '/')).toBeNull()
  })

  it('refuses a plain-http remote issuer but allows loopback', () => {
    expect(getOidcConfig({ ...env, VITE_OIDC_ISSUER: 'http://idp.example.test' }, loc, '/')).toBeNull()
    expect(getOidcConfig({ ...env, VITE_OIDC_ISSUER: 'http://localhost:8080/default' }, loc, '/')).not.toBeNull()
  })

  it('derives the redirect URI from origin and base path', () => {
    expect(cfg.redirectUri).toBe('https://app.example.test/auth/callback')
    expect(getOidcConfig(env, loc, '/app')!.redirectUri).toBe('https://app.example.test/app/auth/callback')
    expect(cfg.issuer).toBe('https://idp.example.test/realm')
  })
})

describe('authorization code + PKCE', () => {
  it('matches the RFC 7636 challenge example', async () => {
    expect(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })

  it('builds an S256 authorize URL and keeps the verifier out of it', async () => {
    const url = new URL(await beginSignIn({ ...cfg, audience: 'api' }, fakeFetch()))
    expect(url.origin + url.pathname).toBe(discovery.authorization_endpoint)
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('client_id')).toBe('aerodash-spa')
    expect(url.searchParams.get('audience')).toBe('api')
    const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY)!)
    expect(url.searchParams.get('state')).toBe(pending.state)
    expect(url.toString()).not.toContain(pending.verifier)
    expect(url.searchParams.get('code_challenge')).toBe(await pkceChallenge(pending.verifier))
  })

  it('exchanges the code once with the stored verifier and keeps tokens out of storage', async () => {
    const f = fakeFetch()
    await beginSignIn(cfg, f)
    const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY)!)
    const cb = `https://app.example.test/auth/callback?code=abc&state=${pending.state}`
    const tokens = await completeSignIn(cfg, cb, f, sessionStorage, 1_000)
    expect(tokens).toEqual({ accessToken: 'AT', expiresAt: 601_000, refreshToken: 'RT' })
    const body = (f.mock.calls.at(-1)![1] as RequestInit).body as URLSearchParams
    expect(body.get('code_verifier')).toBe(pending.verifier)
    expect(body.get('grant_type')).toBe('authorization_code')
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('AT')
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull()
    await expect(completeSignIn(cfg, cb, f)).rejects.toMatchObject({ code: 'state_mismatch' })
  })

  it.each([
    ['wrong state', 'code=abc&state=forged', 'state_mismatch'],
    ['missing code', 'state=s', 'callback_invalid'],
    ['provider error', 'error=access_denied', 'provider_error'],
  ])('rejects %s', async (_n, query, code) => {
    await beginSignIn(cfg, fakeFetch())
    await expect(
      completeSignIn(cfg, `https://app.example.test/auth/callback?${query}`, fakeFetch()),
    ).rejects.toMatchObject({ code })
  })

  it('rejects a callback with no pending sign-in', async () => {
    await expect(
      completeSignIn(cfg, 'https://app.example.test/auth/callback?code=a&state=b', fakeFetch()),
    ).rejects.toBeInstanceOf(OidcError)
  })

  it('fails on a rejected or malformed token response', async () => {
    await beginSignIn(cfg, fakeFetch())
    const s = JSON.parse(sessionStorage.getItem(PENDING_KEY)!).state
    await expect(
      completeSignIn(cfg, `https://x.test/cb?code=a&state=${s}`, fakeFetch({ error: 'invalid_grant' }, 400)),
    ).rejects.toMatchObject({ code: 'token_exchange_failed' })
    await beginSignIn(cfg, fakeFetch())
    const s2 = JSON.parse(sessionStorage.getItem(PENDING_KEY)!).state
    await expect(
      completeSignIn(cfg, `https://x.test/cb?code=a&state=${s2}`, fakeFetch({ nothing: 1 })),
    ).rejects.toMatchObject({ code: 'token_exchange_failed' })
  })

  it('rejects discovery endpoints on a different scheme than the issuer', async () => {
    const f = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ authorization_endpoint: 'http://evil.test/a', token_endpoint: 'http://evil.test/t' })),
    )
    await expect(beginSignIn(cfg, f)).rejects.toMatchObject({ code: 'discovery_failed' })
  })

  it('renews with the refresh token and keeps it when the provider does not rotate', async () => {
    const f = fakeFetch({ access_token: 'AT2', expires_in: 60 })
    expect(await refreshTokens(cfg, 'RT', f, 0)).toEqual({ accessToken: 'AT2', expiresAt: 60_000, refreshToken: 'RT' })
  })
})
