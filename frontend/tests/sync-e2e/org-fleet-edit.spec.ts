import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test'
import { FakeServer } from '../../src/modules/sync/sync-server.fixtures'

// The API and the identity provider are simulated in the browser; the server rules (versions,
// tombstones, organization wins) come from the double the unit tests use, and the real roles are
// covered by the backend integration matrix. Synthetic aircraft only; not operational data.
const ISSUER = 'http://localhost:8080/default'
const API = 'http://localhost:3000'
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST' }
const PERSONAL_WS = '00000000-0000-4000-8000-0000000000b1'
const ORG_WS = '00000000-0000-4000-8000-0000000000a1'
const EVIDENCE = '../evidence/1777'

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8')) as { version: string }
const baseline = /^(\d+)\.(\d+)\./.exec(pkg.version)!.slice(1, 3).join('.')

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) })

interface Stack {
  org: FakeServer
  /** Simulated outage: Playwright's offline mode does not stop requests that a route fulfils. */
  down: boolean
  /** The server refuses writes, as it does after a role was withdrawn. */
  refuseWrites: boolean
}
const newStack = (): Stack => ({ org: new FakeServer('organization'), down: false, refuseWrites: false })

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
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (req.headers()['authorization'] !== 'Bearer synthetic-access-token') return json(route, {}, 401)
    if (url.pathname === '/me')
      return json(route, { user: { id: `u-${role}`, email: null, displayName: 'Syn Pilot' }, workspace: { id: PERSONAL_WS, kind: 'personal', name: 'Personal workspace' } })
    if (url.pathname === '/workspaces')
      return json(route, [
        { id: PERSONAL_WS, kind: 'personal', name: 'Personal workspace', organizationId: null, role: 'owner' },
        { id: ORG_WS, kind: 'organization', name: 'Syn Flying Club', organizationId: 'o1', role },
      ])
    if (url.pathname !== `/workspaces/${ORG_WS}/sync`) return json(route, { error: 'not_found' }, 404)
    if (req.method() === 'GET') return json(route, await stack.org.pull(Number(url.searchParams.get('since') ?? 0)))
    if (role === 'member' || stack.refuseWrites) return json(route, { error: 'forbidden' }, 403)
    return json(route, { results: await stack.org.push((req.postDataJSON() as { changes: never[] }).changes) })
  })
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

/** Client-side navigation keeps the in-memory session; a page load would sign the pilot out. */
async function navigate(page: Page, path: string) {
  await page.evaluate((to) => {
    window.history.pushState({}, '', to)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
  await expect(page).toHaveURL(new RegExp(`${path.replace('/', '\\/')}$`))
}

async function signInAndOpenOrg(page: Page, label: string) {
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByTestId('account-status')).toHaveText('You are signed in.')
  await navigate(page, '/fleet')
  await page.getByTestId('workspace-switcher').selectOption({ label })
  await expect(page.getByTestId('org-access-indicator')).toBeVisible()
}

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

async function createAircraftWithWizard(page: Page, registration: string) {
  await page.getByTestId('org-add').click()
  await expect(page.getByRole('heading', { name: /Step 1.*Identity/i })).toBeVisible()
  await page.getByLabel('Manufacturer', { exact: true }).selectOption('Tecnam')
  await page.locator('#model-input').selectOption({ label: 'P2008 JC' })
  await page.getByLabel('Registration').fill(registration)
  const icao = page.getByLabel('ICAO Type Designator', { exact: true })
  await icao.clear()
  await icao.fill('P208')
  await page.getByRole('button', { name: 'Continue' }).click()
  const mtom = page.getByLabel(/MTOM.*Maximum Take-Off Mass/i)
  await mtom.fill('630')
  for (const [i, [arm, mass]] of [[0, 0], [0, 1], [1, 1], [1, 0]].entries()) {
    for (const [label, value] of [[`Arm for point ${i + 1}`, arm], [`Mass for point ${i + 1}`, mass]] as const) {
      const input = page.getByLabel(new RegExp(`^${label}`))
      await input.fill(String(value))
      await input.blur()
    }
  }
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('BEM').fill('433')
  await page.getByLabel('Empty CG').fill('1.882')
  await page.getByLabel('Empty CG').blur()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: '+ Add Load Station' }).click()
  const row = page.locator('.load-point-row').last()
  await row.getByLabel('Station Name').fill('Pilot')
  await row.getByLabel(/^Arm(?: \([^)]+\))?$/).fill('1.145')
  await row.getByLabel(/^Arm(?: \([^)]+\))?$/).blur()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  // Performance tables step: optional, skipped here.
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Save as Draft' }).click()
}

test('success signal: a Fleet Admin creates an organization aircraft, a Member on a second device syncs it, cannot modify it and computes M&B offline', async ({ browser }, info) => {
  const width = info.project.name.replace('chromium-', '')
  const stack = newStack()
  const base = { baseURL: info.project.use.baseURL!, viewport: info.project.use.viewport ?? null }
  mkdirSync(EVIDENCE, { recursive: true })

  const adminContext = await browser.newContext(base)
  await ready(adminContext)
  const admin = await adminContext.newPage()
  await simulateStack(admin, 'fleet_admin', stack)
  await signInAndOpenOrg(admin, 'Syn Flying Club (Fleet Admin)')
  await expect(admin.getByTestId('org-access-indicator')).not.toContainText('read-only')
  await expect(admin.getByTestId('org-add')).toBeVisible()
  await admin.screenshot({ path: `${EVIDENCE}/fleet-admin-empty-${width}.png`, fullPage: true })

  await createAircraftWithWizard(admin, 'D-EBPN')
  const chooser = admin.getByRole('dialog', { name: 'Aircraft saved as draft' })
  await expect(chooser).toBeVisible()
  await expect(chooser.getByRole('button', { name: 'Verify now' })).toHaveCount(0)
  await chooser.getByRole('button', { name: 'Back to Fleet', exact: true }).click()
  await expect(admin.getByTestId('org-fleet')).toContainText('D-EBPN')
  expect(stack.org.rows.size).toBe(1)
  expect(await noOverflow(admin)).toBe(true)
  await admin.screenshot({ path: `${EVIDENCE}/fleet-admin-created-${width}.png`, fullPage: true })

  const memberContext = await browser.newContext(base)
  await ready(memberContext)
  const member = await memberContext.newPage()
  await simulateStack(member, 'member', stack)
  await signInAndOpenOrg(member, 'Syn Flying Club (Member)')
  await expect(member.getByTestId('org-fleet')).toContainText('D-EBPN')
  await expect(member.getByTestId('org-access-indicator')).toContainText('read-only for you')
  await expect(member.getByTestId('org-edit')).toBeDisabled()
  await expect(member.getByTestId('org-delete')).toBeDisabled()
  await expect(member.getByTestId('org-add')).toHaveCount(0)
  expect(await noOverflow(member)).toBe(true)
  await member.screenshot({ path: `${EVIDENCE}/member-read-only-${width}.png`, fullPage: true })

  // Even a hand-typed editor address does not open the aircraft for a Member.
  const id = [...stack.org.rows.keys()][0]!
  await navigate(member, `/fleet/${id}/edit`)
  await expect(member.getByText('Your role cannot edit organization aircraft.')).toBeVisible()
  await navigate(member, '/fleet')

  await memberContext.setOffline(true)
  await navigate(member, '/mass-balance')
  await member.getByLabel('Select aircraft').selectOption({ label: 'D-EBPN — Tecnam P2008 JC [Draft]' })
  // A Draft needs the pilot's acknowledgement before it is used, offline as well.
  await member.getByRole('alertdialog', { name: 'Unverified profile acknowledgement' }).getByRole('button', { name: 'Continue anyway' }).click()
  await expect(member.getByRole('region', { name: 'Mass and Balance' })).toBeVisible()
  await expect(member.getByTestId('state-banner').or(member.getByTestId('overall-status')).first()).toBeVisible()
  await member.screenshot({ path: `${EVIDENCE}/member-mb-offline-${width}.png`, fullPage: true })
  await memberContext.setOffline(false)

  await adminContext.close()
  await memberContext.close()
})

test('a Fleet Admin edits and deletes an organization aircraft; the Member sees both on the next sync', async ({ browser }, info) => {
  const width = info.project.name.replace('chromium-', '')
  const stack = newStack()
  const base = { baseURL: info.project.use.baseURL!, viewport: info.project.use.viewport ?? null }
  mkdirSync(EVIDENCE, { recursive: true })

  const adminContext = await browser.newContext(base)
  await ready(adminContext)
  const admin = await adminContext.newPage()
  await simulateStack(admin, 'fleet_admin', stack)
  await signInAndOpenOrg(admin, 'Syn Flying Club (Fleet Admin)')
  await createAircraftWithWizard(admin, 'D-EBPN')
  await admin.getByRole('dialog', { name: 'Aircraft saved as draft' }).getByRole('button', { name: 'Back to Fleet', exact: true }).click()
  await expect(admin.getByTestId('org-fleet')).toContainText('D-EBPN')

  await admin.getByTestId('org-edit').click()
  await expect(admin.getByRole('heading', { name: /Edit/i }).first()).toBeVisible()
  await admin.getByLabel('Registration').fill('D-EBPQ')
  expect(await noOverflow(admin)).toBe(true)
  await admin.screenshot({ path: `${EVIDENCE}/fleet-admin-editor-${width}.png`, fullPage: true })
  await admin.getByRole('button', { name: 'Save Draft' }).click()
  await expect(admin.getByTestId('org-fleet')).toContainText('D-EBPQ')
  expect((stack.org.rows.get([...stack.org.rows.keys()][0]!)!.profile as { registration: string }).registration).toBe('D-EBPQ')

  const memberContext = await browser.newContext(base)
  await ready(memberContext)
  const member = await memberContext.newPage()
  await simulateStack(member, 'member', stack)
  await signInAndOpenOrg(member, 'Syn Flying Club (Member)')
  await expect(member.getByTestId('org-fleet')).toContainText('D-EBPQ')

  // Deleting needs an explicit confirmation; keeping the aircraft changes nothing.
  await admin.getByTestId('org-delete').click()
  const dialog = admin.getByRole('dialog', { name: 'Delete D-EBPQ?' })
  await expect(dialog).toBeVisible()
  await admin.screenshot({ path: `${EVIDENCE}/fleet-admin-delete-confirm-${width}.png`, fullPage: true })
  await dialog.getByRole('button', { name: 'Keep aircraft' }).click()
  await expect(admin.getByTestId('org-fleet')).toContainText('D-EBPQ')
  expect([...stack.org.rows.values()].some((r) => r.deleted)).toBe(false)
  await admin.getByTestId('org-delete').click()
  await admin.getByRole('dialog', { name: 'Delete D-EBPQ?' }).getByRole('button', { name: 'Delete for everyone' }).click()
  await expect(admin.getByTestId('org-fleet')).not.toContainText('D-EBPQ')
  expect([...stack.org.rows.values()].every((r) => r.deleted)).toBe(true)

  await member.getByTestId('workspace-switcher').selectOption({ label: 'Personal workspace (this device)' })
  await member.getByTestId('workspace-switcher').selectOption({ label: 'Syn Flying Club (Member)' })
  await expect(member.getByTestId('org-fleet')).not.toContainText('D-EBPQ')

  await adminContext.close()
  await memberContext.close()
})

test('a refused or stale write shows an ERROR and leaves the device copy unchanged', async ({ browser }, info) => {
  const width = info.project.name.replace('chromium-', '')
  const stack = newStack()
  const base = { baseURL: info.project.use.baseURL!, viewport: info.project.use.viewport ?? null }
  mkdirSync(EVIDENCE, { recursive: true })
  const context = await browser.newContext(base)
  await ready(context)
  const admin = await context.newPage()
  await simulateStack(admin, 'fleet_admin', stack)
  await signInAndOpenOrg(admin, 'Syn Flying Club (Fleet Admin)')
  await createAircraftWithWizard(admin, 'D-EBPN')
  await admin.getByRole('dialog', { name: 'Aircraft saved as draft' }).getByRole('button', { name: 'Back to Fleet', exact: true }).click()
  await expect(admin.getByTestId('org-fleet')).toContainText('D-EBPN')
  const id = [...stack.org.rows.keys()][0]!

  // 403: the server refuses; the editor stays open with the error and nothing changes.
  stack.refuseWrites = true
  await admin.getByTestId('org-edit').click()
  await admin.getByLabel('Registration').fill('D-EBPQ')
  await admin.getByRole('button', { name: 'Save Draft' }).click()
  await expect(admin.getByRole('alert').filter({ hasText: 'refused the change' })).toBeVisible()
  await admin.screenshot({ path: `${EVIDENCE}/fleet-admin-refused-${width}.png`, fullPage: true })
  expect(await admin.evaluate(() => JSON.parse(localStorage.getItem('aerodash:orgFleet:v1') ?? '{}'))).toMatchObject({
    [ORG_WS]: { profiles: [{ registration: 'D-EBPN' }] },
  })
  stack.refuseWrites = false

  // Stale: someone else changed the aircraft first; the edit is not applied and the ERROR is visible.
  const current = stack.org.rows.get(id)!.profile as Record<string, unknown>
  stack.org.setRemote({ ...current, id, model: 'P2008 JC MkII' })
  await admin.getByRole('button', { name: 'Save Draft' }).click()
  await expect(admin.getByRole('alert').filter({ hasText: 'Someone changed this aircraft' })).toBeVisible()
  expect((stack.org.rows.get(id)!.profile as { registration: string }).registration).toBe('D-EBPN')
  await admin.getByRole('button', { name: 'Cancel' }).click().catch(() => undefined)
  await context.close()
})
