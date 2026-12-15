import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { useAuthStore } from './auth.store'
import SettingsView from '@/views/SettingsView.vue'

const ACCOUNT = {
  user: { id: 'u1', email: 'syn@example.test', displayName: 'Syn Pilot' },
  workspace: { id: 'w1', kind: 'personal', name: 'Personal workspace' },
}

function enableSync() {
  vi.stubEnv('VITE_SYNC_API_URL', 'https://sync.example.test')
  vi.stubEnv('VITE_OIDC_ISSUER', 'https://idp.example.test/realm')
  vi.stubEnv('VITE_OIDC_CLIENT_ID', 'aerodash-spa')
}

/** IdP + API double keyed by URL; records calls. */
function stubNetwork(opts: { me?: number; tokenLifetime?: number; refresh?: 'ok' | 'fail' } = {}) {
  const calls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push(url)
      if (url.endsWith('/openid-configuration'))
        return new Response(
          JSON.stringify({
            authorization_endpoint: 'https://idp.example.test/realm/authorize',
            token_endpoint: 'https://idp.example.test/realm/token',
          }),
        )
      if (url.endsWith('/token')) {
        const grant = (init!.body as URLSearchParams).get('grant_type')
        if (grant === 'refresh_token' && opts.refresh === 'fail') return new Response('{}', { status: 400 })
        return new Response(
          JSON.stringify({ access_token: `AT-${calls.length}`, expires_in: opts.tokenLifetime ?? 600, refresh_token: 'RT' }),
        )
      }
      if (url.endsWith('/me')) return new Response(JSON.stringify(ACCOUNT), { status: opts.me ?? 200 })
      return new Response('{}', { status: 404 })
    }),
  )
  return calls
}

async function pendingCallback(store: ReturnType<typeof useAuthStore>) {
  const assign = vi.fn<(url: string) => void>()
  vi.stubGlobal('location', { ...window.location, origin: 'https://app.example.test', assign })
  await store.signIn()
  const state = new URL(assign.mock.calls[0]![0]).searchParams.get('state')
  return `https://app.example.test/auth/callback?code=c&state=${state}`
}

beforeEach(() => {
  setActivePinia(createPinia())
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('sync disabled', () => {
  it('has no sign-in and makes no network call', async () => {
    const f = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', f)
    const store = useAuthStore()
    expect(store.enabled).toBe(false)
    await store.signIn()
    await store.handleCallback('https://app.example.test/auth/callback?code=a&state=b')
    expect(f).not.toHaveBeenCalled()
    expect(store.status).toBe('signed-out')
  })
})

describe('sign-in flow', () => {
  beforeEach(enableSync)

  it('signs in, loads the account, and holds tokens only in memory', async () => {
    const calls = stubNetwork()
    const store = useAuthStore()
    const cb = await pendingCallback(store)
    await store.handleCallback(cb)
    expect(store.status).toBe('signed-in')
    expect(store.account).toEqual(ACCOUNT)
    expect(calls.at(-1)).toBe('https://sync.example.test/me')
    const init = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)![1] as RequestInit
    expect((init.headers as Record<string, string>)['authorization']).toMatch(/^Bearer AT-/)
    for (const storage of [localStorage, sessionStorage]) {
      expect(JSON.stringify({ ...storage })).not.toMatch(/AT-|RT/)
    }
    expect(JSON.stringify(store.$state)).not.toMatch(/AT-|RT/)
  })

  it('never touches local fleet storage or posts anything but the token request', async () => {
    const calls = stubNetwork()
    const store = useAuthStore()
    await store.handleCallback(await pendingCallback(store))
    const methods = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map(
      ([, init]) => (init as RequestInit | undefined)?.method ?? 'GET',
    )
    expect(methods.filter((m) => m !== 'GET')).toEqual(['POST'])
    expect(calls.filter((u) => new URL(u).origin === 'https://sync.example.test')).toEqual(['https://sync.example.test/me'])
    expect(localStorage.length).toBe(0)
  })

  it('renews silently before expiry', async () => {
    const calls = stubNetwork({ tokenLifetime: 120 })
    const store = useAuthStore()
    await store.handleCallback(await pendingCallback(store))
    const before = calls.filter((u) => u.endsWith('/token')).length
    await vi.advanceTimersByTimeAsync(61_000)
    expect(calls.filter((u) => u.endsWith('/token')).length).toBe(before + 1)
    expect(store.status).toBe('signed-in')
  })

  it('shows expired when renewal fails', async () => {
    stubNetwork({ tokenLifetime: 120, refresh: 'fail' })
    const store = useAuthStore()
    await store.handleCallback(await pendingCallback(store))
    await vi.advanceTimersByTimeAsync(61_000)
    expect(store.status).toBe('expired')
    expect(store.account).toBeNull()
  })

  it('treats a 401 from the backend as expired', async () => {
    stubNetwork({ me: 401 })
    const store = useAuthStore()
    await store.handleCallback(await pendingCallback(store))
    expect(store.status).toBe('expired')
  })

  it('reports a forged callback as an error and stays signed out', async () => {
    stubNetwork()
    const store = useAuthStore()
    await pendingCallback(store)
    await store.handleCallback('https://app.example.test/auth/callback?code=c&state=forged')
    expect(store.status).toBe('error')
    expect(store.errorCode).toBe('state_mismatch')
  })

  it('sign-out clears account and stops renewal', async () => {
    const calls = stubNetwork({ tokenLifetime: 120 })
    const store = useAuthStore()
    await store.handleCallback(await pendingCallback(store))
    store.signOut()
    const tokens = calls.filter((u) => u.endsWith('/token')).length
    await vi.advanceTimersByTimeAsync(600_000)
    expect(store.status).toBe('signed-out')
    expect(store.account).toBeNull()
    expect(calls.filter((u) => u.endsWith('/token')).length).toBe(tokens)
  })
})

describe('SettingsView', () => {
  beforeEach(enableSync)

  it('offers Sign in when signed out and Sign out with account details when signed in', async () => {
    stubNetwork()
    const store = useAuthStore()
    const wrapper = mount(SettingsView)
    expect(wrapper.get('button').text()).toBe('Sign in')
    await store.handleCallback(await pendingCallback(store))
    await wrapper.vm.$nextTick()
    expect(wrapper.get('button').text()).toBe('Sign out')
    expect(wrapper.get('[data-testid="account-name"]').text()).toBe('Syn Pilot')
    expect(wrapper.get('[data-testid="account-workspace"]').text()).toBe('Personal workspace')
    expect(wrapper.text()).toContain('does not upload your local fleet')
  })
})
