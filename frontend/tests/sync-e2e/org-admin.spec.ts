import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Browser, type Page, type Route } from '@playwright/test'

// One simulated organization API serves two browser contexts (an Admin and a Member). Membership,
// roles and the last-Admin rule are enforced here the way backend/test/orgs.int.spec.ts proves them
// on the real API. Synthetic aircraft and people only.
const ISSUER = 'http://localhost:8080/default'
const API = 'http://localhost:3000'
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,content-type',
  'access-control-allow-methods': 'GET,POST,PATCH,DELETE',
}
const ORG_WS = '00000000-0000-4000-8000-0000000000a1'
const ADMIN = { id: '00000000-0000-4000-8000-000000000011', email: 'admin@example.test', displayName: 'Syn Admin', token: 'token-admin' }
const MEMBER = { id: '00000000-0000-4000-8000-000000000022', email: 'member@example.test', displayName: 'Syn Member', token: 'token-member' }
type Person = typeof ADMIN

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

class SimulatedOrgApi {
  members = new Map<string, string>([[ADMIN.id, 'admin']])
  orgName = 'Syn Flying Club'
  created: string[] = []
  /** When set, the next member request is answered with this status instead of being applied. */
  failNext: { status: number; error: string } | null = null
  requests: string[] = []
  /** Simulates an unreachable server: requests fail like a dropped connection. */
  down = false

  private who(token: string | undefined): Person | undefined {
    return [ADMIN, MEMBER].find((p) => `Bearer ${p.token}` === token)
  }
  private admins = () => [...this.members.values()].filter((r) => r === 'admin').length

  async handle(route: Route): Promise<void> {
    const req = route.request()
    const { pathname } = new URL(req.url())
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (this.down) return route.abort('connectionrefused')
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const me = this.who(req.headers()['authorization'])
    if (!me) return json({}, 401)
    this.requests.push(`${req.method()} ${pathname}`)
    const body = req.postDataJSON() as Record<string, string> | null
    const personal = `00000000-0000-4000-8000-0000000000b${me === ADMIN ? 1 : 2}`
    if (pathname === '/me') return json({ user: { id: me.id, email: me.email, displayName: me.displayName }, workspace: { id: personal, kind: 'personal', name: 'Personal workspace' } })
    if (pathname === '/workspaces') {
      const role = this.members.get(me.id)
      return json([
        { id: personal, kind: 'personal', name: 'Personal workspace', organizationId: null, role: 'owner' },
        ...(role ? [{ id: ORG_WS, kind: 'organization', name: this.orgName, organizationId: 'o1', role }] : []),
        ...this.created.map((name, i) => ({ id: `00000000-0000-4000-8000-0000000000d${i}`, kind: 'organization', name, organizationId: `o${i + 2}`, role: 'admin' })),
      ])
    }
    if (pathname === '/organizations' && req.method() === 'POST') {
      this.created.push(body!['name']!)
      const i = this.created.length - 1
      return json({ organizationId: `o${i + 2}`, workspace: { id: `00000000-0000-4000-8000-0000000000d${i}`, kind: 'organization', name: body!['name'], role: 'admin' } }, 201)
    }
    if (pathname === `/workspaces/${ORG_WS}/sync`) {
      if (!this.members.has(me.id)) return json({ error: 'not_found' }, 404)
      return json({ cursor: 1, hasMore: false, records: [{ id: orgAircraft.id, version: 1, deleted: false, profile: orgAircraft }] })
    }
    const m = /^\/workspaces\/([^/]+)\/members(?:\/([^/]+))?$/.exec(pathname)
    if (!m) return json({ error: 'not_found' }, 404)
    if (m[1] !== ORG_WS) return json(req.method() === 'GET' ? [{ userId: me.id, email: me.email, displayName: me.displayName, role: 'admin' }] : {}, req.method() === 'GET' ? 200 : 201)
    if (this.members.get(me.id) !== 'admin') return json({ error: 'forbidden' }, 403)
    if (this.failNext && req.method() !== 'GET') {
      const f = this.failNext
      this.failNext = null
      return json({ error: f.error }, f.status)
    }
    const roster = () =>
      [...this.members].map(([id, role]) => {
        const p = [ADMIN, MEMBER].find((x) => x.id === id)!
        return { userId: id, email: p.email, displayName: p.displayName, role }
      })
    if (req.method() === 'GET') return json(roster())
    if (req.method() === 'POST') {
      const p = [ADMIN, MEMBER].find((x) => x.email === body!['email'])
      if (!p) return json({ error: 'user_not_found' }, 404)
      if (this.members.has(p.id)) return json({ error: 'already_member' }, 409)
      this.members.set(p.id, body!['role']!)
      return json({ userId: p.id, role: body!['role'] }, 201)
    }
    const uid = m[2]!
    if (!this.members.has(uid)) return json({ error: 'not_found' }, 404)
    const lastAdmin = this.members.get(uid) === 'admin' && this.admins() === 1
    if (req.method() === 'PATCH') {
      if (lastAdmin && body!['role'] !== 'admin') return json({ error: 'last_admin' }, 409)
      this.members.set(uid, body!['role']!)
      return json({ userId: uid, role: body!['role'] })
    }
    if (lastAdmin) return json({ error: 'last_admin' }, 409)
    this.members.delete(uid)
    return route.fulfill({ status: 204, headers: CORS })
  }
}

async function newPilot(browser: Browser, width: number, server: SimulatedOrgApi, person: Person): Promise<Page> {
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
  const json = (route: Route, body: unknown) => route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  await page.route(`${ISSUER}/**`, async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/openid-configuration')) return json(route, { authorization_endpoint: `${ISSUER}/authorize`, token_endpoint: `${ISSUER}/token` })
    if (url.pathname.endsWith('/authorize')) {
      const back = new URL(url.searchParams.get('redirect_uri')!)
      back.searchParams.set('code', 'synthetic-code')
      back.searchParams.set('state', url.searchParams.get('state')!)
      return route.fulfill({ status: 302, headers: { location: back.toString() } })
    }
    if (url.pathname.endsWith('/token')) return json(route, { access_token: person.token, expires_in: 600, token_type: 'Bearer' })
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
}

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

test('an Admin adds a Member who then sees the organization fleet read-only; the last Admin cannot be demoted', async ({ browser }, info) => {
  const width = Number(info.project.name.replace('chromium-', ''))
  const server = new SimulatedOrgApi()
  const admin = await newPilot(browser, width, server, ADMIN)
  const member = await newPilot(browser, width, server, MEMBER)
  mkdirSync('../evidence/1778', { recursive: true })

  await signIn(admin)
  const panel = admin.getByTestId('org-panel')
  await expect(panel.getByTestId('org-member')).toHaveCount(1)
  await expect(panel.getByTestId('org-member')).toContainText('Syn Admin')
  await expect(panel.getByTestId('org-add')).toBeVisible()
  expect(await noOverflow(admin)).toBe(true)
  await panel.scrollIntoViewIfNeeded()
  await admin.screenshot({ path: `../evidence/1778/admin-members-${width}.png`, fullPage: true })

  // The last Admin cannot be demoted or removed; the list stays as it was.
  await panel.getByTestId('org-role').selectOption('member')
  await expect(panel.getByTestId('org-message')).toContainText('at least one Admin')
  await expect(panel.getByTestId('org-role')).toHaveValue('admin')
  await panel.getByTestId('org-remove').click()
  await panel.getByTestId('org-remove-confirm').click()
  await expect(panel.getByTestId('org-message')).toContainText('at least one Admin')
  await expect(panel.getByTestId('org-member')).toHaveCount(1)
  expect(server.members.get(ADMIN.id)).toBe('admin')
  expect(await noOverflow(admin)).toBe(true)
  await admin.screenshot({ path: `../evidence/1778/last-admin-refused-${width}.png`, fullPage: true })

  // An address that no account has is reported and nothing is added.
  await panel.getByTestId('org-member-email').fill('nobody@example.test')
  await panel.getByTestId('org-add-submit').click()
  await expect(panel.getByTestId('org-message')).toContainText('No signed-up user')
  await expect(panel.getByTestId('org-member')).toHaveCount(1)

  // The Member is not in the organization yet and sees no organization controls.
  await signIn(member)
  await expect(member.getByTestId('org-members')).toHaveCount(0)
  await expect(member.getByTestId('org-create')).toBeVisible()

  await panel.getByTestId('org-member-email').fill(MEMBER.email)
  await panel.getByTestId('org-member-role').selectOption('member')
  await panel.getByTestId('org-add-submit').click()
  await expect(panel.getByTestId('org-member')).toHaveCount(2)
  await expect(panel.getByTestId('org-message')).toContainText('was added as Member')
  expect(await noOverflow(admin)).toBe(true)
  await admin.screenshot({ path: `../evidence/1778/member-added-${width}.png`, fullPage: true })
  // At 320 px the app header itself is wider than the screen; the panel must still fit its container.
  await admin.setViewportSize({ width: 320, height: 900 })
  const spill = await panel.evaluate((root) => {
    const edge = root.getBoundingClientRect().right
    return [...root.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > edge + 1).length
  })
  expect(spill).toBe(0)
  await admin.setViewportSize({ width, height: 900 })

  // The new Member sees the organization fleet read-only and no management controls.
  await member.reload()
  await signIn(member)
  await expect(member.getByTestId('org-members')).toHaveCount(0)
  await navigate(member, '/fleet')
  await member.getByTestId('workspace-switcher').selectOption({ label: 'Syn Flying Club (Member)' })
  await expect(member.getByTestId('org-access-indicator')).toContainText('read-only for you')
  await expect(member.getByTestId('org-fleet')).toContainText('D-ESYN')
  await expect(member.getByTestId('org-edit')).toBeDisabled()
  await member.screenshot({ path: `../evidence/1778/member-fleet-read-only-${width}.png`, fullPage: true })

  // With two Admins the first may step down; their own management controls disappear.
  await panel.getByTestId('org-member').nth(1).getByTestId('org-role').selectOption('admin')
  await expect(panel.getByTestId('org-message')).toContainText('is now Admin')
  await panel.getByTestId('org-member').nth(0).getByTestId('org-role').selectOption('member')
  await expect(panel.getByTestId('org-members')).toHaveCount(0)
  expect(server.members.get(ADMIN.id)).toBe('member')
})

test('a refused or failed change shows a message and leaves the member list unchanged', async ({ browser }, info) => {
  const width = Number(info.project.name.replace('chromium-', ''))
  const server = new SimulatedOrgApi()
  server.members.set(MEMBER.id, 'member')
  const admin = await newPilot(browser, width, server, ADMIN)
  await signIn(admin)
  const panel = admin.getByTestId('org-panel')
  await expect(panel.getByTestId('org-member')).toHaveCount(2)

  server.failNext = { status: 403, error: 'forbidden' }
  await panel.getByTestId('org-member').nth(1).getByTestId('org-role').selectOption('fleet_admin')
  await expect(panel.getByRole('alert')).toContainText('Only an Admin')
  await expect(panel.getByTestId('org-member').nth(1).getByTestId('org-role')).toHaveValue('member')

  server.failNext = { status: 404, error: 'not_found' }
  await panel.getByTestId('org-member').nth(1).getByTestId('org-remove').click()
  await panel.getByTestId('org-remove-confirm').click()
  await expect(panel.getByRole('alert')).toContainText('no longer exists')
  await expect(panel.getByTestId('org-member')).toHaveCount(2)

  server.down = true
  await panel.getByTestId('org-member').nth(1).getByTestId('org-remove').click()
  await panel.getByTestId('org-remove-confirm').click()
  await expect(panel.getByRole('alert')).toContainText('not reachable')
  await expect(panel.getByTestId('org-member')).toHaveCount(2)
  server.down = false
  expect(server.members.has(MEMBER.id)).toBe(true)
})

test('a signed-in user creates an organization and becomes its Admin', async ({ browser }, info) => {
  const width = Number(info.project.name.replace('chromium-', ''))
  const server = new SimulatedOrgApi()
  server.members.clear()
  const pilot = await newPilot(browser, width, server, ADMIN)
  await signIn(pilot)
  const panel = pilot.getByTestId('org-panel')
  await expect(panel.getByTestId('org-members')).toHaveCount(0)
  await panel.getByTestId('org-name').fill('Syn Gliding Club')
  await panel.getByTestId('org-create-submit').click()
  await expect(panel.getByTestId('org-message')).toContainText('Syn Gliding Club created')
  await expect(panel.getByTestId('org-select')).toContainText('Syn Gliding Club')
  expect(server.created).toEqual(['Syn Gliding Club'])
  expect(await noOverflow(pilot)).toBe(true)
  await panel.scrollIntoViewIfNeeded()
  await pilot.screenshot({ path: `../evidence/1778/organization-created-${width}.png`, fullPage: true })
})
