import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page, type Route } from '@playwright/test'

// The organization API and the identity provider are simulated in the browser: the backend roles are
// covered by its integration matrix. Synthetic aircraft only; not operational data.
const ISSUER = 'http://localhost:8080/default'
const API = 'http://localhost:3000'
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type' }
const ORG_WS = '00000000-0000-4000-8000-0000000000a1'
const PERSONAL_WS = '00000000-0000-4000-8000-0000000000b1'

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8')) as { version: string }
const baseline = /^(\d+)\.(\d+)\./.exec(pkg.version)!.slice(1, 3).join('.')

const orgAircraft = {
  id: '00000000-0000-4000-a000-0000000000c1',
  ownerId: ORG_WS,
  registration: 'D-ESYN',
  manufacturer: 'Klemm',
  model: '107B',
  icaoTypeDesignator: 'K17B',
  sourceUnit: 'kg-m',
  status: 'verified',
  referenceDatumDescription: 'Leading edge of the wing root',
  referenceDatumLocation: 'Station 0',
  shareCode: null,
  weighingReports: [{ bem: 415, emptyCg: 0.782, weighingDate: '2025-01-15', validFrom: '2025-01-15' }],
  loadPoints: [
    { name: 'Pilot', arm: 0.85, armLookup: [], operationalLimit: 110, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
  ],
  certificationCategories: [
    {
      category: 'Normal',
      mtom: 750,
      maxZeroFuelMass: null,
      graphType: 'arm',
      envelope: [
        { armOrMoment: 0.72, mass: 415 },
        { armOrMoment: 0.72, mass: 750 },
        { armOrMoment: 0.95, mass: 750 },
        { armOrMoment: 0.95, mass: 415 },
      ],
    },
  ],
}

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) })

async function simulateStack(page: Page, role: 'member' | 'fleet_admin') {
  await page.route(`${ISSUER}/**`, async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/openid-configuration'))
      return json(route, { authorization_endpoint: `${ISSUER}/authorize`, token_endpoint: `${ISSUER}/token` })
    if (url.pathname.endsWith('/authorize')) {
      const back = new URL(url.searchParams.get('redirect_uri')!)
      back.searchParams.set('code', 'synthetic-code')
      back.searchParams.set('state', url.searchParams.get('state')!)
      return route.fulfill({ status: 302, headers: { location: back.toString() } })
    }
    if (url.pathname.endsWith('/token')) return json(route, { access_token: 'synthetic-access-token', expires_in: 600, token_type: 'Bearer' })
    return route.fulfill({ status: 404 })
  })
  await page.route(`${API}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (route.request().headers()['authorization'] !== 'Bearer synthetic-access-token') return json(route, {}, 401)
    if (path === '/me')
      return json(route, { user: { id: 'u1', email: null, displayName: 'Syn Pilot' }, workspace: { id: PERSONAL_WS, kind: 'personal', name: 'Personal workspace' } })
    if (path === '/workspaces')
      return json(route, [
        { id: PERSONAL_WS, kind: 'personal', name: 'Personal workspace', organizationId: null, role: 'owner' },
        { id: ORG_WS, kind: 'organization', name: 'Syn Flying Club', organizationId: 'o1', role },
      ])
    if (path === `/workspaces/${ORG_WS}/sync`)
      return json(route, { cursor: 1, hasMore: false, records: [{ id: orgAircraft.id, version: 1, deleted: false, profile: orgAircraft }] })
    return json(route, { error: 'not_found' }, 404)
  })
}

/** Client-side navigation keeps the in-memory session; a page load would sign the pilot out. */
async function navigate(page: Page, path: string) {
  await page.evaluate((to) => {
    window.history.pushState({}, '', to)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
  await expect(page).toHaveURL(new RegExp(`${path.replace('/', '\\/')}$`))
}

async function signIn(page: Page) {
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByTestId('account-status')).toHaveText('You are signed in.')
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

test('a Member sees organization aircraft read-only and runs M&B offline with them', async ({ page, context }, info) => {
  const width = info.project.name.replace('chromium-', '')
  await simulateStack(page, 'member')
  await signIn(page)
  await navigate(page, '/fleet')

  await page.getByTestId('workspace-switcher').selectOption({ label: 'Syn Flying Club (Member)' })
  const indicator = page.getByTestId('org-access-indicator')
  await expect(indicator).toContainText('read-only for you')
  await expect(page.getByTestId('org-fleet')).toContainText('D-ESYN')
  await expect(page.getByTestId('org-edit')).toBeDisabled()
  await expect(page.getByTestId('org-delete')).toBeDisabled()
  await expect(page.getByRole('heading', { name: 'Add Aircraft' })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  mkdirSync('../evidence/1758', { recursive: true })
  await page.screenshot({ path: `../evidence/1758/member-read-only-${width}.png`, fullPage: true })

  // Offline from here on: the M&B computation needs no network.
  await context.setOffline(true)
  await navigate(page, '/mass-balance')
  await page.getByLabel('Select aircraft').selectOption({ label: 'D-ESYN — Klemm 107B' })
  await expect(page.locator('.aircraft-label')).toContainText('D-ESYN')
  await expect(page.getByRole('region', { name: 'Mass and Balance' })).toBeVisible()
  await expect(page.getByTestId('state-banner').or(page.getByTestId('overall-status')).first()).toBeVisible()
  await page.screenshot({ path: `../evidence/1758/member-mb-offline-${width}.png`, fullPage: true })
  await context.setOffline(false)
})

test('the organization fleet stays readable from the device after a reload', async ({ page }) => {
  await simulateStack(page, 'member')
  await signIn(page)
  await navigate(page, '/fleet')
  await page.getByTestId('workspace-switcher').selectOption({ label: 'Syn Flying Club (Member)' })
  await expect(page.getByTestId('org-fleet')).toContainText('D-ESYN')

  await page.reload()
  await expect(page.getByTestId('org-fleet')).toContainText('D-ESYN')
  await expect(page.getByTestId('org-fleet')).toContainText('Offline copy')
  await expect(page.getByTestId('org-edit')).toBeDisabled()
})

test('signing out removes the offline copy of organization aircraft', async ({ page }) => {
  await simulateStack(page, 'member')
  await signIn(page)
  await navigate(page, '/fleet')
  await page.getByTestId('workspace-switcher').selectOption({ label: 'Syn Flying Club (Member)' })
  await expect(page.getByTestId('org-fleet')).toContainText('D-ESYN')
  await navigate(page, '/settings')
  await page.getByRole('button', { name: 'Sign out' }).click()
  expect(await page.evaluate(() => localStorage.getItem('aerodash:orgFleet:v1'))).toBeNull()
  await page.reload()
  await expect(page.getByTestId('org-fleet')).toHaveCount(0)
})

test('a Fleet Admin is not told the fleet is read-only and gets edit, delete and add controls', async ({ page }) => {
  await simulateStack(page, 'fleet_admin')
  await signIn(page)
  await navigate(page, '/fleet')
  await page.getByTestId('workspace-switcher').selectOption({ label: 'Syn Flying Club (Fleet Admin)' })
  await expect(page.getByTestId('org-access-indicator')).not.toContainText('read-only')
  await expect(page.getByTestId('org-edit')).toBeEnabled()
  await expect(page.getByTestId('org-delete')).toBeEnabled()
  await expect(page.getByTestId('org-add')).toBeVisible()
})
