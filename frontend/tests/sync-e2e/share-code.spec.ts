import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Browser, type Page, type Route } from '@playwright/test'

// Publisher and recipient are two separate browser contexts (own IndexedDB, own session) that talk
// to one simulated share API held in this process. The server rules (hashing, TTL, rate limit,
// revocation) are covered by the backend integration tests. Synthetic aircraft only.
const ISSUER = 'http://localhost:8080/default'
const API = 'http://localhost:3000'
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,content-type',
  'access-control-allow-methods': 'GET,POST,DELETE',
}
const PERSONAL_WS = '00000000-0000-4000-8000-0000000000b1'
const CODE = 'ABCDE-FGHJK-MNPQR-STVWX-YZ012-3'

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8')) as { version: string }
const baseline = /^(\d+)\.(\d+)\./.exec(pkg.version)!.slice(1, 3).join('.')

const exchangeFile = JSON.stringify({
  format: 'aerodash-aircraft',
  version: 2,
  profile: {
    id: '00000000-0000-4000-a000-0000000000c1',
    ownerId: null,
    registration: 'D-ESYN',
    manufacturer: 'Klemm',
    model: '107B',
    icaoTypeDesignator: 'K17B',
    sourceUnit: 'kg-m',
    status: 'draft',
    referenceDatumDescription: 'Leading edge of the wing root',
    referenceDatumLocation: 'Station 0',
    shareCode: null,
    passengerProfiles: [{ name: 'Jane Passenger', standardWeight: 80, unit: 'kg' }],
    costPerHour: 123,
    fuelCostIncluded: true,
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
  },
})

interface Share {
  id: string
  code: string
  profile: Record<string, unknown>
  status: 'active' | 'revoked' | 'expired'
}
/** The one server both browser contexts talk to. */
class SimulatedShareApi {
  shares: Share[] = []
  uploads: unknown[] = []

  async handle(route: Route): Promise<void> {
    const req = route.request()
    const { pathname } = new URL(req.url())
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (req.headers()['authorization'] !== 'Bearer synthetic-access-token') return json({}, 401)
    const body = req.postDataJSON() as Record<string, unknown> | null
    if (pathname === '/me')
      return json({ user: { id: 'u1', email: null, displayName: 'Syn Pilot' }, workspace: { id: PERSONAL_WS, kind: 'personal', name: 'Personal workspace' } })
    if (pathname === '/workspaces') return json([{ id: PERSONAL_WS, kind: 'personal', name: 'Personal workspace', organizationId: null, role: 'owner' }])
    if (pathname === '/share-codes' && req.method() === 'POST') {
      this.uploads.push(body)
      const share: Share = { id: `s${this.shares.length + 1}`, code: CODE, profile: body!['profile'] as Record<string, unknown>, status: 'active' }
      this.shares.push(share)
      return json({ id: share.id, code: share.code, expiresAt: '2026-03-08T10:30:00Z' }, 201)
    }
    if (pathname === '/share-codes' && req.method() === 'GET')
      return json(
        this.shares.map((s) => ({ id: s.id, label: 'D-ESYN — Klemm 107B', createdAt: '2026-03-01T10:30:00Z', expiresAt: '2026-03-08T10:30:00Z', status: s.status })),
      )
    const del = /^\/share-codes\/([^/]+)$/.exec(pathname)
    if (del && req.method() === 'DELETE') {
      const s = this.shares.find((x) => x.id === del[1])
      if (!s) return json({ error: 'not_found' }, 404)
      s.status = 'revoked'
      return route.fulfill({ status: 204, headers: CORS })
    }
    if (pathname === '/share-codes/redeem') {
      const typed = String(body?.['code'] ?? '').toUpperCase().replace(/[\s-]/g, '')
      const s = this.shares.find((x) => x.code.replaceAll('-', '') === typed)
      if (!s) return json({ error: 'unknown_code' }, 404)
      if (s.status !== 'active') return json({ error: s.status }, 410)
      return json({ profile: s.profile })
    }
    return json({ error: 'not_found' }, 404)
  }
}

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) })

async function newPilot(browser: Browser, width: number, server: SimulatedShareApi): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  await context.addInitScript(
    ({ version, base }) => {
      window.localStorage.setItem(
        'aerodash.disclaimer.ack.v1',
        JSON.stringify({ schemaVersion: 1, acceptedVersion: version, acceptedBaseline: base, acceptedAt: Date.now() }),
      )
    },
    { version: pkg.version, base: baseline },
  )
  const page = await context.newPage()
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
  await page.route(`${API}/**`, (route) => server.handle(route))
  return page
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
  await navigate(page, '/fleet')
}

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

test('a pilot publishes one aircraft and another pilot imports it as an unverified draft', async ({ browser }, info) => {
  const width = Number(info.project.name.replace('chromium-', ''))
  const server = new SimulatedShareApi()
  const sender = await newPilot(browser, width, server)
  const receiver = await newPilot(browser, width, server)
  mkdirSync('../evidence/1759', { recursive: true })

  // Sender: a local aircraft with passenger and cost data, brought in through the real file import.
  await sender.goto('/fleet')
  await sender.locator('#import-file-input').setInputFiles({ name: 'D-ESYN.aerodash.json', mimeType: 'application/json', buffer: Buffer.from(exchangeFile) })
  await expect(sender.getByText('D-ESYN').first()).toBeVisible()
  await signIn(sender)

  const panel = sender.getByTestId('share-panel')
  await panel.getByTestId('share-aircraft').selectOption({ label: 'D-ESYN — Klemm 107B' })
  await panel.getByTestId('share-preview-btn').click()
  const preview = await panel.getByTestId('share-preview').innerText()
  expect(preview).toContain('D-ESYN')
  expect(preview).not.toMatch(/Jane Passenger|costPerHour|verifiedBy/)
  await expect(panel.getByTestId('share-preview-block')).toContainText('cannot be recalled')
  expect(server.uploads).toHaveLength(0)
  expect(await noOverflow(sender)).toBe(true)
  await panel.scrollIntoViewIfNeeded()
  await sender.screenshot({ path: `../evidence/1759/publish-preview-${width}.png`, fullPage: true })

  await panel.getByTestId('share-publish').click()
  await expect(panel.getByTestId('share-code')).toHaveText(CODE)
  expect(JSON.stringify(server.uploads)).not.toMatch(/Jane Passenger|costPerHour|123/)
  expect(JSON.parse(preview)).toEqual((server.uploads[0] as { profile: unknown }).profile)
  await expect(panel.getByTestId('share-list')).toContainText('Active until 2026-03-08 10:30 UTC')
  expect(await noOverflow(sender)).toBe(true)
  await sender.screenshot({ path: `../evidence/1759/code-issued-${width}.png`, fullPage: true })

  // Receiver: a separate context with an empty fleet.
  await receiver.goto('/settings')
  await receiver.getByRole('button', { name: 'Sign in' }).click()
  await expect(receiver.getByTestId('account-status')).toHaveText('You are signed in.')
  await navigate(receiver, '/fleet')
  const rpanel = receiver.getByTestId('share-panel')
  await rpanel.getByTestId('share-code-input').fill(CODE.toLowerCase().replaceAll('-', ' '))
  await rpanel.getByTestId('share-import').click()
  await expect(rpanel.getByTestId('share-import-result')).toContainText('D-ESYN was added to your fleet as an unverified draft')
  const fleet = receiver.locator('.profiles-list')
  await expect(fleet).toContainText('D-ESYN')
  await expect(fleet).toContainText(/draft/i)
  expect(await noOverflow(receiver)).toBe(true)
  await receiver.screenshot({ path: `../evidence/1759/imported-draft-${width}.png`, fullPage: true })

  // The sender revokes; the same code is now refused and the receiver's fleet does not change.
  await sender.getByRole('button', { name: /^Revoke share code/ }).click()
  await expect(sender.getByTestId('share-list')).toContainText('Revoked')
  await rpanel.getByTestId('share-code-input').fill(CODE)
  await rpanel.getByTestId('share-import').click()
  await expect(rpanel.getByTestId('share-import-result')).toContainText('The sender has revoked this share code.')
  await expect(receiver.locator('.profiles-list > li')).toHaveCount(1)
  await receiver.screenshot({ path: `../evidence/1759/revoked-rejected-${width}.png`, fullPage: true })

  await sender.context().close()
  await receiver.context().close()
})

test('an unknown code is refused with a message and leaves the fleet unchanged', async ({ browser }, info) => {
  const width = Number(info.project.name.replace('chromium-', ''))
  const page = await newPilot(browser, width, new SimulatedShareApi())
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByTestId('account-status')).toHaveText('You are signed in.')
  await navigate(page, '/fleet')
  const panel = page.getByTestId('share-panel')
  await panel.getByTestId('share-code-input').fill('00000-00000-00000-00000-00000-0')
  await panel.getByTestId('share-import').click()
  await expect(panel.getByTestId('share-import-result')).toContainText('No share code matches')
  await expect(page.locator('.profiles-list')).toHaveCount(0)
  await page.context().close()
})

test('the share panel is absent while signed out', async ({ browser }, info) => {
  const page = await newPilot(browser, Number(info.project.name.replace('chromium-', '')), new SimulatedShareApi())
  await page.goto('/fleet')
  await expect(page.getByTestId('share-signed-out')).toContainText('need a sign-in')
  await expect(page.getByTestId('share-code-input')).toHaveCount(0)
  await page.context().close()
})
