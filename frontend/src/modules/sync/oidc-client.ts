import type { OidcConfig } from './oidc-config'

/** Transient PKCE state survives only the redirect to the identity provider, in this tab's sessionStorage. */
export const PENDING_KEY = 'aerodash.oidc.pending'

export type OidcErrorCode =
  | 'discovery_failed'
  | 'callback_invalid'
  | 'state_mismatch'
  | 'provider_error'
  | 'token_exchange_failed'
  | 'refresh_failed'

export class OidcError extends Error {
  constructor(readonly code: OidcErrorCode) {
    super(code)
  }
}

export interface TokenSet {
  accessToken: string
  /** Epoch milliseconds. */
  expiresAt: number
  refreshToken: string | null
}

interface Endpoints {
  authorization_endpoint: string
  token_endpoint: string
}

const DEFAULT_LIFETIME_S = 300

function base64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function randomToken(bytes = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)))
}

export async function pkceChallenge(verifier: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
}

function httpsOrLoopback(raw: unknown, issuer: string): string {
  if (typeof raw !== 'string') throw new OidcError('discovery_failed')
  const url = new URL(raw)
  const issuerUrl = new URL(issuer)
  // Endpoints must stay on the secure transport the issuer itself uses.
  if (url.protocol !== issuerUrl.protocol) throw new OidcError('discovery_failed')
  return url.toString()
}

async function discover(cfg: OidcConfig, doFetch: typeof fetch): Promise<Endpoints> {
  try {
    const res = await doFetch(`${cfg.issuer}/.well-known/openid-configuration`, { credentials: 'omit' })
    if (!res.ok) throw new OidcError('discovery_failed')
    const doc = (await res.json()) as Record<string, unknown>
    return {
      authorization_endpoint: httpsOrLoopback(doc['authorization_endpoint'], cfg.issuer),
      token_endpoint: httpsOrLoopback(doc['token_endpoint'], cfg.issuer),
    }
  } catch (err) {
    throw err instanceof OidcError ? err : new OidcError('discovery_failed')
  }
}

/** Starts Authorization Code + PKCE; returns the provider URL to navigate to. */
export async function beginSignIn(
  cfg: OidcConfig,
  doFetch: typeof fetch = fetch,
  storage: Storage = sessionStorage,
): Promise<string> {
  const { authorization_endpoint } = await discover(cfg, doFetch)
  const verifier = randomToken(48)
  const state = randomToken(16)
  storage.setItem(PENDING_KEY, JSON.stringify({ state, verifier }))
  const url = new URL(authorization_endpoint)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('client_id', cfg.clientId)
  url.searchParams.set('redirect_uri', cfg.redirectUri)
  url.searchParams.set('scope', cfg.scope)
  url.searchParams.set('state', state)
  url.searchParams.set('code_challenge', await pkceChallenge(verifier))
  url.searchParams.set('code_challenge_method', 'S256')
  if (cfg.audience) url.searchParams.set('audience', cfg.audience)
  return url.toString()
}

async function tokenRequest(
  endpoint: string,
  body: Record<string, string>,
  doFetch: typeof fetch,
  failure: OidcErrorCode,
  now: number,
): Promise<TokenSet> {
  let res: Response
  try {
    res = await doFetch(endpoint, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body),
    })
  } catch {
    throw new OidcError(failure)
  }
  if (!res.ok) throw new OidcError(failure)
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null
  const access = json?.['access_token']
  if (typeof access !== 'string' || access === '') throw new OidcError(failure)
  const lifetime = Number(json?.['expires_in'])
  const seconds = Number.isFinite(lifetime) && lifetime > 0 ? lifetime : DEFAULT_LIFETIME_S
  const refresh = json?.['refresh_token']
  return {
    accessToken: access,
    expiresAt: now + seconds * 1000,
    refreshToken: typeof refresh === 'string' && refresh !== '' ? refresh : null,
  }
}

function parsePending(raw: string | null): { state: string; verifier: string } | null {
  try {
    const value = raw ? (JSON.parse(raw) as Record<string, unknown>) : null
    return typeof value?.['state'] === 'string' && typeof value['verifier'] === 'string'
      ? { state: value['state'], verifier: value['verifier'] }
      : null
  } catch {
    return null
  }
}

/** Finishes the redirect: verifies `state`, exchanges the code with the stored verifier. */
export async function completeSignIn(
  cfg: OidcConfig,
  callbackUrl: string,
  doFetch: typeof fetch = fetch,
  storage: Storage = sessionStorage,
  now: number = Date.now(),
): Promise<TokenSet> {
  const params = new URL(callbackUrl).searchParams
  const raw = storage.getItem(PENDING_KEY)
  // One-shot: a replayed callback finds nothing to match.
  storage.removeItem(PENDING_KEY)
  const pending = parsePending(raw)
  if (params.has('error')) throw new OidcError('provider_error')
  const code = params.get('code')
  const state = params.get('state')
  if (!code || !state) throw new OidcError('callback_invalid')
  if (!pending || pending.state !== state) {
    throw new OidcError('state_mismatch')
  }
  const { token_endpoint } = await discover(cfg, doFetch)
  return tokenRequest(
    token_endpoint,
    {
      grant_type: 'authorization_code',
      code,
      redirect_uri: cfg.redirectUri,
      client_id: cfg.clientId,
      code_verifier: pending.verifier,
    },
    doFetch,
    'token_exchange_failed',
    now,
  )
}

export async function refreshTokens(
  cfg: OidcConfig,
  refreshToken: string,
  doFetch: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<TokenSet> {
  const { token_endpoint } = await discover(cfg, doFetch)
  const next = await tokenRequest(
    token_endpoint,
    { grant_type: 'refresh_token', refresh_token: refreshToken, client_id: cfg.clientId },
    doFetch,
    'refresh_failed',
    now,
  )
  return { ...next, refreshToken: next.refreshToken ?? refreshToken }
}
