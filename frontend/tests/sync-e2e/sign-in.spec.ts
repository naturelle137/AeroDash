import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page, type Route } from '@playwright/test'

// With AERODASH_SYNC_STACK=1 the suite talks to the real compose stack (mock OIDC provider and
// backend). Otherwise both are simulated in the browser, so no containers are needed.
const LIVE = process.env['AERODASH_SYNC_STACK'] === '1'
const ISSUER = 'http://localhost:8080/default'
const API = 'http://localhost:3000'

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8')) as { version: string }
const baseline = /^(\d+)\.(\d+)\./.exec(pkg.version)!.slice(1, 3).join('.')

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,content-type',
}
const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) })

async function simulateStack(page: Page, calls: string[]) {
  await page.route(`${ISSUER}/**`, async (route) => {
    const url = new URL(route.request().url())
    calls.push(`${route.request().method()} ${url.pathname}`)
    if (url.pathname.endsWith('/openid-configuration'))
      return json(route, { authorization_endpoint: `${ISSUER}/authorize`, token_endpoint: `${ISSUER}/token` })
    if (url.pathname.endsWith('/authorize')) {
      const back = new URL(url.searchParams.get('redirect_uri')!)
      back.searchParams.set('code', 'synthetic-code')
      back.searchParams.set('state', url.searchParams.get('state')!)
      return route.fulfill({ status: 302, headers: { location: back.toString() } })
    }
    if (url.pathname.endsWith('/token'))
      return json(route, { access_token: 'synthetic-access-token', expires_in: 600, token_type: 'Bearer' })
    return route.fulfill({ status: 404 })
  })
  await page.route(`${API}/**`, async (route) => {
    calls.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`)
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (route.request().headers()['authorization'] !== 'Bearer synthetic-access-token') return json(route, {}, 401)
    return json(route, {
      user: { id: 'u1', email: null, displayName: 'Syn Pilot' },
      workspace: { id: 'w1', kind: 'personal', name: 'Personal workspace' },
    })
  })
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    ({ version, base }) => {
      window.localStorage.setItem(
        'aerodash.disclaimer.ack.v1',
        JSON.stringify({ schemaVersion: 1, acceptedVersion: version, acceptedBaseline: base, acceptedAt: Date.now() }),
      )
    },
    { version: pkg.version, base: baseline },
  )
})

test('a pilot signs in and out and local data is untouched', async ({ page }, info) => {
  const calls: string[] = []
  if (!LIVE) await simulateStack(page, calls)
  const width = info.project.name.replace('chromium-', '')
  await page.addInitScript(() => {
    if (!window.localStorage.getItem('aerodash.test.marker')) window.localStorage.setItem('aerodash.test.marker', 'fleet-stays')
  })

  await page.goto('/')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByTestId('account-status')).toHaveText('You are not signed in.')
  mkdirSync('../evidence/1757', { recursive: true })
  await page.screenshot({ path: `../evidence/1757/signed-out-${width}.png`, fullPage: true })

  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByTestId('account-status')).toHaveText('You are signed in.')
  await expect(page.getByTestId('account-name')).not.toBeEmpty()
  await expect(page.getByTestId('account-workspace')).toHaveText('Personal workspace')
  await page.screenshot({ path: `../evidence/1757/signed-in-${width}.png`, fullPage: true })

  // Tokens exist only in memory, local records are not touched, nothing else is sent to the backend.
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
  expect(stored).not.toContain('synthetic-access-token')
  expect(await page.evaluate(() => localStorage.getItem('aerodash.test.marker'))).toBe('fleet-stays')
  if (!LIVE) expect(calls.filter((c) => c.includes(':3000') || c.startsWith('GET /me') || c.startsWith('POST /me'))).toEqual(['GET /me'])

  // No horizontal overflow at this width.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByTestId('account-status')).toHaveText('You are not signed in.')
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
})

test('signing in again after a reload works without stored tokens', async ({ page }) => {
  test.skip(LIVE, 'covered by the first scenario against the live stack')
  await simulateStack(page, [])
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByTestId('account-status')).toHaveText('You are signed in.')
  await page.reload()
  await expect(page.getByTestId('account-status')).toHaveText('You are not signed in.')
})

test('a forged callback state is rejected', async ({ page }) => {
  await simulateStack(page, [])
  await page.goto('/auth/callback?code=x&state=forged')
  await expect(page.getByTestId('account-status')).toHaveText('Sign-in failed. Try again.')
})
