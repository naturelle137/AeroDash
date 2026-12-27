import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getSyncApiUrl } from '@/shared/sync/sync-config'
import { createLogger } from '@/shared/utils/logger'
import { beginSignIn, completeSignIn, OidcError, refreshTokens, type TokenSet } from './oidc-client'
import { getOidcConfig } from './oidc-config'
import { LocalizedError } from '@/shared/i18n/localized'

const logger = createLogger('Auth')

export type AuthStatus = 'signed-out' | 'signing-in' | 'signed-in' | 'expired' | 'error'

export interface AuthAccount {
  user: { id: string; email: string | null; displayName: string | null }
  workspace: { id: string; kind: 'personal'; name: string }
}

/** Renew this long before expiry so a request never carries a token about to lapse. */
const RENEW_MARGIN_MS = 60_000

/**
 * Sign-in state. Tokens live only in this closure (memory): never in localStorage, IndexedDB or the
 * Pinia state, so a reload signs the pilot out and nothing persists. Signing in reads no local
 * fleet data and uploads nothing.
 */
export const useAuthStore = defineStore('auth', () => {
  const status = ref<AuthStatus>('signed-out')
  const account = ref<AuthAccount | null>(null)
  const errorCode = ref<string | null>(null)
  const enabled = computed(() => getOidcConfig() !== null)

  let tokens: TokenSet | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  function clear(next: AuthStatus): void {
    clearTimeout(timer)
    tokens = null
    account.value = null
    status.value = next
  }

  function scheduleRenewal(): void {
    clearTimeout(timer)
    if (!tokens) return
    const delay = Math.max(0, tokens.expiresAt - Date.now() - RENEW_MARGIN_MS)
    timer = setTimeout(() => void renew(), delay)
  }

  async function renew(): Promise<void> {
    const cfg = getOidcConfig()
    const current = tokens
    if (!cfg || !current?.refreshToken) return clear('expired')
    try {
      tokens = await refreshTokens(cfg, current.refreshToken)
      scheduleRenewal()
    } catch {
      logger.warn('Silent renewal failed; signed out', { code: 'AUTH_RENEWAL_FAILED' })
      clear('expired')
    }
  }

  async function loadAccount(): Promise<void> {
    const api = getSyncApiUrl()
    if (!api || !tokens) return clear('signed-out')
    const res = await fetch(`${api}/me`, {
      credentials: 'omit',
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    })
    if (res.status === 401) return clear('expired')
    if (!res.ok) throw new LocalizedError('svc.auth.accountFailed', { status: res.status })
    account.value = (await res.json()) as AuthAccount
  }

  async function signIn(): Promise<void> {
    const cfg = getOidcConfig()
    if (!cfg) return
    status.value = 'signing-in'
    errorCode.value = null
    try {
      window.location.assign(await beginSignIn(cfg))
    } catch (err) {
      fail(err)
    }
  }

  /** Completes the provider redirect (callback route). */
  async function handleCallback(url: string): Promise<void> {
    const cfg = getOidcConfig()
    if (!cfg) return
    status.value = 'signing-in'
    errorCode.value = null
    try {
      tokens = await completeSignIn(cfg, url)
      await loadAccount()
      if (tokens) {
        status.value = 'signed-in'
        scheduleRenewal()
      }
    } catch (err) {
      fail(err)
    }
  }

  /**
   * Authenticated call of the sync API. Answers of any status except 401 are returned for the caller
   * to interpret; a 401 ends the session like any other expired sign-in. Rejects when signed out
   * or the API is unreachable.
   */
  async function apiCall(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
    const api = getSyncApiUrl()
    if (!api || !tokens) throw new LocalizedError('svc.auth.notSignedIn')
    const res = await fetch(`${api}${path}`, {
      method,
      credentials: 'omit',
      headers: {
        authorization: `Bearer ${tokens.accessToken}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    if (res.status === 401) {
      clear('expired')
      throw new LocalizedError('svc.auth.expired')
    }
    const data: unknown = res.status === 204 ? null : await res.json().catch(() => null)
    return { status: res.status, data }
  }

  /** Authenticated read; any non-2xx answer rejects. */
  async function apiGet<T>(path: string): Promise<T> {
    const { status, data } = await apiCall('GET', path)
    if (status < 200 || status >= 300) throw new LocalizedError('svc.auth.requestFailed', { status })
    return data as T
  }

  /** Resolves with the HTTP status so callers can treat 409 (already registered) as success. */
  async function apiSend(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<number> {
    return (await apiCall(method, path, body)).status
  }

  /** Same session rules as {@link apiGet}; the body is sent as JSON and any non-2xx answer rejects. */
  async function apiPost<T>(path: string, body: unknown): Promise<T> {
    const { status, data } = await apiCall('POST', path, body)
    if (status < 200 || status >= 300) throw new LocalizedError('svc.auth.requestFailed', { status })
    return data as T
  }

  function fail(err: unknown): void {
    clear('error')
    errorCode.value = err instanceof OidcError ? err.code : 'sign_in_failed'
    logger.warn('Sign-in failed', { code: 'AUTH_SIGN_IN_FAILED', reason: errorCode.value })
  }

  function signOut(): void {
    clear('signed-out')
    errorCode.value = null
  }

  return { status, account, errorCode, enabled, signIn, handleCallback, signOut, apiGet, apiCall, apiPost, apiSend }
})
