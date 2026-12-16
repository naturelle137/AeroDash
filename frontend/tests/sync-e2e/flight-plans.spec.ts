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

type Plan = { id: string; ownerToken: string; aircraftId: string; name: string; data: unknown; createdAt: string; updatedAt: string }

/** One shared in-memory plan table; each pilot's token decides which rows the simulated API shows. */
function simulateStack(page: Page, plans: Plan[], pilot: { token: string }) {
  return Promise.all([
    page.route(`${ISSUER}/**`, async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/openid-configuration'))
        return json(route, { authorization_endpoint: `${ISSUER}/authorize`, token_endpoint: `${ISSUER}/token` })
      if (url.pathname.endsWith('/authorize')) {
        const back = new URL(url.searchParams.get('redirect_uri')!)
        back.searchParams.set('code', 'synthetic-code')
        back.searchParams.set('state', url.searchParams.get('state')!)
        return route.fulfill({ status: 302, headers: { location: back.toString() } })
      }
      if (url.pathname.endsWith('/token')) return json(route, { access_token: pilot.token, expires_in: 600, token_type: 'Bearer' })
      return route.fulfill({ status: 404 })
    }),
    page.route(`${API}/**`, async (route) => {
      const req = route.request()
      const path = new URL(req.url()).pathname
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-methods': 'GET,POST,PUT,DELETE' } })
      const token = (req.headers()['authorization'] ?? '').replace('Bearer ', '')
      if (!token.startsWith('synthetic-')) return json(route, {}, 401)
      if (path === '/me')
        return json(route, { user: { id: token, email: null, displayName: 'Syn Pilot' }, workspace: { id: PERSONAL_WS, kind: 'personal', name: 'Personal workspace' } })
      if (path === '/workspaces')
        return json(route, [
          { id: PERSONAL_WS, kind: 'personal', name: 'Personal workspace', organizationId: null, role: 'owner' },
          { id: ORG_WS, kind: 'organization', name: 'Syn Flying Club', organizationId: 'o1', role: 'member' },
        ])
      if (path === `/workspaces/${ORG_WS}/sync`)
        return json(route, { cursor: 1, hasMore: false, records: [{ id: orgAircraft.id, version: 1, deleted: false, profile: orgAircraft }] })
      const base = `/workspaces/${ORG_WS}/flight-plans`
      const out = (p: Plan) => ({ id: p.id, aircraftId: p.aircraftId, name: p.name, data: p.data, createdAt: p.createdAt, updatedAt: p.updatedAt })
      const own = plans.filter((p) => p.ownerToken === token)
      if (path === base && req.method() === 'GET') return json(route, own.map(out))
      if (path === base && req.method() === 'POST') {
        const body = req.postDataJSON() as { aircraftId: string; name: string; data: unknown }
        const now = new Date().toISOString()
        const plan = { id: `00000000-0000-4000-8000-${String(plans.length + 1).padStart(12, '0')}`, ownerToken: token, createdAt: now, updatedAt: now, ...body }
        plans.push(plan)
        return json(route, out(plan), 201)
      }
      const match = path.startsWith(`${base}/`) ? own.find((p) => p.id === path.slice(base.length + 1)) : undefined
      if (match && req.method() === 'PUT') {
        Object.assign(match, req.postDataJSON() as object, { updatedAt: new Date().toISOString() })
        return json(route, out(match))
      }
      if (match && req.method() === 'DELETE') {
        plans.splice(plans.indexOf(match), 1)
        return route.fulfill({ status: 204, headers: CORS })
      }
      return json(route, { error: 'not_found' }, 404)
    }),
  ])
}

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

async function openFlightPrep(page: Page) {
  await navigate(page, '/fleet')
  await page.getByTestId('workspace-switcher').selectOption({ label: 'Syn Flying Club (Member)' })
  await expect(page.getByTestId('org-fleet')).toContainText('D-ESYN')
  await navigate(page, '/mass-balance')
  await page.getByLabel('Select aircraft').selectOption({ label: 'D-ESYN — Klemm 107B' })
  await expect(page.locator('.aircraft-label')).toContainText('D-ESYN')
}

/** Saving transmits unverified entries, so the pilot acknowledges first when asked. */
async function acknowledgeIfAsked(page: Page) {
  const ack = page.getByTestId('export-gate').getByRole('button', { name: /^Acknowledge/ })
  if (await ack.isVisible().catch(() => false)) await ack.click()
}

const overflows = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)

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

test('a Member saves, reopens and edits an own plan; a second Member does not see it', async ({ browser, page }, info) => {
  const width = info.project.name.replace('chromium-', '')
  const plans: Plan[] = []
  await simulateStack(page, plans, { token: 'synthetic-member-1' })
  await signIn(page)
  await openFlightPrep(page)
  const panel = page.getByTestId('flight-plans')
  await expect(panel.getByTestId('plan-empty')).toBeVisible()

  const pilot = page.locator('.mass-station-input').getByLabel('Pilot', { exact: true })
  await pilot.fill('80')
  await panel.getByTestId('plan-name').fill('Synthetic local trip')
  await panel.getByTestId('plan-save-new').click()
  await acknowledgeIfAsked(page)
  await expect(panel.getByTestId('plan-item')).toHaveCount(1)
  await expect(panel.getByTestId('plan-notice')).toContainText('Saved')
  expect(plans[0]!.data).not.toHaveProperty('result')
  expect(await overflows(page)).toBe(false)
  mkdirSync('../evidence/1779', { recursive: true })
  await panel.screenshot({ path: `../evidence/1779/plan-saved-${width}.png` })

  // Reopen: the weight comes back from the stored entries, results are calculated again.
  await pilot.fill('60')
  await panel.getByTestId('plan-open').click()
  await expect(panel.getByTestId('plan-notice')).toContainText('calculated again')
  await expect(pilot).toHaveValue('80')
  await panel.screenshot({ path: `../evidence/1779/plan-reopened-${width}.png` })

  // Edit and update the same plan.
  await pilot.fill('90')
  await panel.getByTestId('plan-update').click()
  await acknowledgeIfAsked(page)
  await expect(panel.getByTestId('plan-notice')).toContainText('Saved')
  await expect(panel.getByTestId('plan-item')).toHaveCount(1)
  expect(JSON.stringify(plans[0]!.data)).toContain('"weight":90')

  // A second Member of the same organization sees none of it.
  const second = await browser.newContext({ viewport: page.viewportSize()! })
  const other = await second.newPage()
  await other.addInitScript(
    ({ version, base }) => {
      window.localStorage.setItem(
        'aerodash.disclaimer.ack.v1',
        JSON.stringify({ schemaVersion: 1, acceptedVersion: version, acceptedBaseline: base, acceptedAt: Date.now() }),
      )
    },
    { version: pkg.version, base: baseline },
  )
  await simulateStack(other, plans, { token: 'synthetic-member-2' })
  await signIn(other)
  await openFlightPrep(other)
  await expect(other.getByTestId('flight-plans').getByTestId('plan-empty')).toBeVisible()
  await expect(other.getByTestId('flight-plans')).not.toContainText('Synthetic local trip')
  await other.getByTestId('flight-plans').screenshot({ path: `../evidence/1779/second-member-empty-${width}.png` })
  await second.close()
})

test('saving offline is refused with a message and the local preparation stays usable', async ({ page, context }) => {
  await simulateStack(page, [], { token: 'synthetic-member-1' })
  await signIn(page)
  await openFlightPrep(page)
  const panel = page.getByTestId('flight-plans')
  await expect(panel.getByTestId('plan-empty')).toBeVisible()
  await context.setOffline(true)
  const pilot = page.locator('.mass-station-input').getByLabel('Pilot', { exact: true })
  await pilot.fill('70')
  await panel.getByTestId('plan-name').fill('Offline attempt')
  await panel.getByTestId('plan-save-new').click()
  await acknowledgeIfAsked(page)
  await expect(panel.getByTestId('plan-notice')).toContainText('offline')
  await expect(pilot).toHaveValue('70')
  await expect(page.getByRole('region', { name: 'Mass and Balance' })).toBeVisible()
  await context.setOffline(false)
})

test('a plan whose aircraft is not on the device is not opened and nothing is substituted', async ({ page }) => {
  const plans: Plan[] = [
    { id: '00000000-0000-4000-8000-000000000099', ownerToken: 'synthetic-member-1', aircraftId: '00000000-0000-4000-a000-0000000000ff', name: 'Gone aircraft', data: {}, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  ]
  await simulateStack(page, plans, { token: 'synthetic-member-1' })
  await signIn(page)
  await openFlightPrep(page)
  const panel = page.getByTestId('flight-plans')
  await panel.getByTestId('plan-open').click()
  await expect(panel.getByTestId('plan-notice')).toContainText('was not opened')
  await expect(page.locator('.aircraft-label')).toContainText('D-ESYN')
})
