import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test'
import { flushFleetSeed, readStoredProfile, stageFleetSeed } from '../e2e/fixtures/fleet-seed'
import { FakeServer } from '../../src/modules/sync/sync-server.fixtures'

// The API and the identity provider are simulated; the server rules (versions, tombstones,
// organization wins) come from the same double the unit tests use, and the real backend is covered by
// its integration suite. Synthetic aircraft only; not operational data.
const ISSUER = 'http://localhost:8080/default'
const API = 'http://localhost:3000'
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type' }
const PERSONAL_WS = '00000000-0000-4000-8000-0000000000b1'
const ORG_WS = '00000000-0000-4000-8000-0000000000a1'
const LOCAL_ID = '00000000-0000-4000-a000-0000000000d1'
const ORG_AIRCRAFT_ID = '00000000-0000-4000-a000-0000000000c1'

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8')) as { version: string }
const baseline = /^(\d+)\.(\d+)\./.exec(pkg.version)!.slice(1, 3).join('.')

const aircraft = (id: string, registration: string, extra: Record<string, unknown> = {}) => ({
  id,
  ownerId: null,
  registration,
  manufacturer: 'Klemm',
  model: '107B',
  icaoTypeDesignator: 'K17B',
  sourceUnit: 'kg-m',
  status: 'draft',
  schemaVersion: 3,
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
  ...extra,
})

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) })

interface Stack {
  personal: FakeServer
  org: FakeServer
  /** Simulated outage: Playwright's offline mode does not stop requests that a route fulfils. */
  down: boolean
}

async function simulateStack(page: Page, role: 'member' | 'fleet_admin', stack: Stack) {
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
    const req = route.request()
    const url = new URL(req.url())
    if (stack.down) return route.abort('internetdisconnected')
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-methods': 'GET,POST' } })
    if (req.headers()['authorization'] !== 'Bearer synthetic-access-token') return json(route, {}, 401)
    if (url.pathname === '/me')
      return json(route, { user: { id: 'u1', email: null, displayName: 'Syn Pilot' }, workspace: { id: PERSONAL_WS, kind: 'personal', name: 'Personal workspace' } })
    if (url.pathname === '/workspaces')
      return json(route, [
        { id: PERSONAL_WS, kind: 'personal', name: 'Personal workspace', organizationId: null, role: 'owner' },
        { id: ORG_WS, kind: 'organization', name: 'Syn Flying Club', organizationId: 'o1', role },
      ])
    const sync = /^\/workspaces\/([^/]+)\/sync$/.exec(url.pathname)
    const server = sync?.[1] === PERSONAL_WS ? stack.personal : sync?.[1] === ORG_WS ? stack.org : null
    if (!sync || !server) return json(route, { error: 'not_found' }, 404)
    if (req.method() === 'GET') return json(route, await server.pull(Number(url.searchParams.get('since') ?? 0)))
    if (req.method() === 'POST' && sync[1] === ORG_WS && role === 'member') return json(route, { error: 'forbidden' }, 403)
    return json(route, { results: await server.push((req.postDataJSON() as { changes: never[] }).changes) })
  })
}

async function navigate(page: Page, path: string) {
  await page.evaluate((to) => {
    window.history.pushState({}, '', to)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
  await expect(page).toHaveURL(new RegExp(`${path.replace('/', '\\/')}$`))
}

async function ready(context: BrowserContext) {
  await context.addInitScript(
    ({ version, base }) => {
      window.localStorage.setItem(
        'aerodash.disclaimer.ack.v1',
        JSON.stringify({ schemaVersion: 1, acceptedVersion: version, acceptedBaseline: base, acceptedAt: Date.now() }),
      )
    },
    { version: pkg.version, base: baseline },
  )
}

async function signIn(page: Page) {
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByTestId('account-status')).toHaveText('You are signed in.')
}

const newStack = (): Stack => ({ personal: new FakeServer('personal'), org: new FakeServer('organization'), down: false })

/** Seeds one local aircraft carrying passenger names and costs, then returns to the account screen. */
async function seedLocalAircraft(page: Page) {
  await navigate(page, '/fleet')
  await expect(page.getByRole('heading', { name: 'Your Fleet' })).toBeVisible()
  stageFleetSeed(
    page,
    aircraft(LOCAL_ID, 'D-ELOC', {
      costPerHour: 150,
      fuelCostIncluded: true,
      passengerProfiles: [{ name: 'Syn Passenger', standardWeight: 70, unit: 'kg' }],
    }),
  )
  await flushFleetSeed(page)
}

test.describe('personal fleet sync', () => {
  test('is off by default, uploads existing aircraft only on request and never sends passengers or costs', async ({ page, context }, info) => {
    const width = info.project.name.replace('chromium-', '')
    const stack = newStack()
    await ready(context)
    await simulateStack(page, 'member', stack)
    await signIn(page)
    await seedLocalAircraft(page)
    await navigate(page, '/settings')

    const enable = page.getByTestId('sync-enabled')
    await expect(enable).not.toBeChecked()
    await expect(page.getByTestId('sync-passengers')).toHaveCount(0)
    expect(stack.personal.rows.size).toBe(0)

    await enable.check()
    await expect(page.getByTestId('sync-status')).toContainText('Up to date')
    await expect(page.getByTestId('sync-passengers')).not.toBeChecked()
    await expect(page.getByTestId('sync-costs')).not.toBeChecked()
    await expect(page.getByTestId('sync-held')).toContainText('1 aircraft already on this device have not been uploaded')
    expect(stack.personal.rows.size).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    mkdirSync('../evidence/1096', { recursive: true })
    await page.screenshot({ path: `../evidence/1096/sync-opt-in-${width}.png`, fullPage: true })

    await page.getByTestId('sync-upload-existing').click()
    await expect.poll(() => stack.personal.rows.size).toBe(1)
    const sent = stack.personal.rows.get(LOCAL_ID)!.profile as Record<string, unknown>
    expect(sent['registration']).toBe('D-ELOC')
    expect(sent['passengerProfiles']).toEqual([])
    expect(sent).not.toHaveProperty('costPerHour')
    await expect(page.getByTestId('sync-held')).toHaveCount(0)
    // The device keeps what was left out of the upload.
    expect(await readStoredProfile(page, 'D-ELOC')).toMatchObject({ costPerHour: 150, passengerProfiles: [{ name: 'Syn Passenger' }] })
  })

  test('a corrupted incoming record raises an ERROR and leaves the local aircraft unchanged', async ({ page, context }, info) => {
    const width = info.project.name.replace('chromium-', '')
    const stack = newStack()
    await ready(context)
    await simulateStack(page, 'member', stack)
    await signIn(page)
    await seedLocalAircraft(page)
    await navigate(page, '/settings')
    await page.getByTestId('sync-enabled').check()
    await page.getByTestId('sync-upload-existing').click()
    await expect.poll(() => stack.personal.rows.size).toBe(1)
    const before = await readStoredProfile(page, 'D-ELOC')

    stack.personal.setRemote({ ...(stack.personal.rows.get(LOCAL_ID)!.profile as object), loadPoints: 'corrupt' })
    await page.getByTestId('sync-now').click()
    const alert = page.getByTestId('sync-notices').getByRole('alert')
    await expect(alert).toContainText('D-ELOC was rejected')
    expect(await readStoredProfile(page, 'D-ELOC')).toEqual(before)
    await page.screenshot({ path: `../evidence/1096/sync-rejected-${width}.png`, fullPage: true })

    // A valid version clears the error.
    stack.personal.setRemote({ ...(stack.personal.rows.get(LOCAL_ID)!.profile as object), loadPoints: aircraft(LOCAL_ID, 'x').loadPoints, model: 'Rev B' })
    await page.getByTestId('sync-now').click()
    await expect(page.getByTestId('sync-notices')).toHaveCount(0)
    expect(await readStoredProfile(page, 'D-ELOC')).toMatchObject({ model: 'Rev B' })
  })

  test('a deletion on another device removes the aircraft here', async ({ page, context }) => {
    const stack = newStack()
    await ready(context)
    await simulateStack(page, 'member', stack)
    await signIn(page)
    await seedLocalAircraft(page)
    await navigate(page, '/settings')
    await page.getByTestId('sync-enabled').check()
    await page.getByTestId('sync-upload-existing').click()
    await expect.poll(() => stack.personal.rows.size).toBe(1)

    stack.personal.setRemote({ id: LOCAL_ID }, true)
    await page.getByTestId('sync-now').click()
    await expect.poll(() => readStoredProfile(page, 'D-ELOC')).toBeUndefined()
  })

  test('an edit made while offline is uploaded after reconnecting', async ({ page, context }) => {
    const stack = newStack()
    await ready(context)
    await simulateStack(page, 'member', stack)
    await signIn(page)
    await seedLocalAircraft(page)
    await navigate(page, '/settings')
    await page.getByTestId('sync-enabled').check()
    await page.getByTestId('sync-upload-existing').click()
    await expect.poll(() => stack.personal.rows.size).toBe(1)

    await context.setOffline(true)
    stack.down = true
    stageFleetSeed(page, aircraft(LOCAL_ID, 'D-ELOC', { model: 'Edited offline', costPerHour: 150, fuelCostIncluded: true, passengerProfiles: [{ name: 'Syn Passenger', standardWeight: 70, unit: 'kg' }] }))
    await flushFleetSeed(page)
    await page.getByTestId('sync-now').click()
    await expect(page.getByTestId('sync-status')).toContainText('Offline')
    expect((stack.personal.rows.get(LOCAL_ID)!.profile as { model: string }).model).toBe('107B')

    await context.setOffline(false)
    stack.down = false
    await page.getByTestId('sync-now').click()
    await expect(page.getByTestId('sync-status')).toContainText('Up to date')
    expect((stack.personal.rows.get(LOCAL_ID)!.profile as { model: string }).model).toBe('Edited offline')
  })
})

test.describe('organization fleet', () => {
  test('success signal: a member on a second device syncs the fleet admin\'s aircraft read-only and computes M&B offline', async ({ browser }, info) => {
    const width = info.project.name.replace('chromium-', '')
    const stack = newStack()
    // The Fleet Admin creates the organization aircraft through the API.
    await stack.org.push([{ id: ORG_AIRCRAFT_ID, baseVersion: 0, profile: { ...aircraft(ORG_AIRCRAFT_ID, 'D-ESYN'), ownerId: ORG_WS, status: 'verified' } }])

    const context = await browser.newContext({ baseURL: info.project.use.baseURL!, viewport: info.project.use.viewport ?? null })
    await ready(context)
    const page = await context.newPage()
    await simulateStack(page, 'member', stack)
    await signIn(page)
    await navigate(page, '/fleet')
    await page.getByTestId('workspace-switcher').selectOption({ label: 'Syn Flying Club (Member)' })
    await expect(page.getByTestId('org-fleet')).toContainText('D-ESYN')
    await expect(page.getByTestId('org-edit')).toBeDisabled()
    await expect(page.getByTestId('org-delete')).toBeDisabled()

    // Organization wins: the admin revises the aircraft and the member's copy follows on the next pass.
    stack.org.setRemote({ ...aircraft(ORG_AIRCRAFT_ID, 'D-ESYN'), ownerId: ORG_WS, status: 'verified', model: '107C' })
    await page.getByTestId('workspace-switcher').selectOption({ label: 'Personal workspace (this device)' })
    await page.getByTestId('workspace-switcher').selectOption({ label: 'Syn Flying Club (Member)' })
    await expect(page.getByTestId('org-fleet')).toContainText('107C')
    mkdirSync('../evidence/1096', { recursive: true })
    await page.screenshot({ path: `../evidence/1096/org-member-sync-${width}.png`, fullPage: true })

    await context.setOffline(true)
    await navigate(page, '/mass-balance')
    await page.getByLabel('Select aircraft').selectOption({ label: 'D-ESYN — Klemm 107C' })
    await expect(page.getByRole('region', { name: 'Mass and Balance' })).toBeVisible()
    await expect(page.getByTestId('state-banner').or(page.getByTestId('overall-status')).first()).toBeVisible()
    await context.close()
  })
})
