import { expect, type Page, type TestInfo } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { readFile } from 'node:fs/promises'

const { Given, When, Then } = createBdd()

const preview = (page: Page) => page.getByRole('dialog', { name: 'Briefing Pack preview' })
const savedRunway = (page: Page) => page.getByRole('region', { name: 'Saved manual runway', exact: true })

async function capture(page: Page, info: TestInfo, name: string): Promise<void> {
  const path = info.outputPath(`${name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach(name, { path, contentType: 'image/png' })
}

// ─── Night preparation without connectivity ────────────────────────────────

When('the pilot switches to the dark theme', async ({ page }) => {
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
})

When('connectivity is lost and the app is reopened', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByLabel('Select aircraft')).toBeVisible()
})

Then('the dark theme is active', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

Then('the journey evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  await capture(page, $testInfo, name)
})

// ─── Runway verification ───────────────────────────────────────────────────

Given('the pilot prepares a flight with the verified Test profile', async ({ page }) => {
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).getAttribute('value'))!)
})

When('the pilot saves runway {string} {string} with source {string}', async ({ page }, aerodrome: string, designator: string, source: string) => {
  const form = page.getByRole('form', { name: 'Manual runway', exact: true })
  await form.getByLabel('ICAO location indicator', { exact: true }).fill(aerodrome)
  await form.getByLabel('Runway designator', { exact: true }).fill(designator)
  await form.getByLabel('TORA — takeoff run available', { exact: true }).fill('900')
  await form.getByLabel('LDA — landing distance available', { exact: true }).fill('800')
  await form.getByLabel('Field elevation', { exact: true }).fill('100')
  await form.getByLabel('Surface type', { exact: true }).selectOption('paved')
  await form.getByLabel('Surface condition', { exact: true }).selectOption('dry')
  await form.getByLabel('Source reference', { exact: true }).fill(source)
  await form.getByRole('button', { name: 'Save runway inputs', exact: true }).click()
})

When('the pilot verifies the runway field {string}', async ({ page }, field: string) => {
  await savedRunway(page).getByRole('button', { name: `Unverified ${field}`, exact: true }).click()
})

Then(/^the runway fields "([^"]*)" are (verified|unverified)$/, async ({ page }, fields: string, state: string) => {
  const label = state === 'verified' ? 'Verified' : 'Unverified'
  for (const field of fields.split(', ')) {
    await expect(savedRunway(page).getByRole('button', { name: `${label} ${field}`, exact: true }))
      .toHaveAttribute('aria-pressed', String(state === 'verified'))
  }
})

Then('the briefing runway carries no unverified marker', async ({ page }) => {
  const runway = preview(page).getByRole('region', { name: 'Current manual runway' })
  await expect(runway).toContainText('TEST')
  await expect(runway).not.toContainText('[UNVERIFIED]')
  await runway.evaluate((el) => el.scrollIntoView())
})

// ─── Contribution routes ───────────────────────────────────────────────────

Given('the pilot reaches Contribute from the app at {int} px', async ({ page, context }, width: number) => {
  // Keeps the hand-off deterministic and offline from the real GitHub.
  await context.route('https://github.com/**', (route) => route.fulfill({ body: 'ok' }))
  await page.setViewportSize({ width, height: 900 })
  await page.goto('/')
  // The sidebar is hidden on narrow screens; Home carries the entry there.
  await page.getByRole('link', { name: width < 768 ? 'Open contribution hub →' : 'Open the contribution hub', exact: true }).click()
})

Then('three report channels and the other ways to help are offered', async ({ page }) => {
  await expect(page.getByRole('list', { name: 'Pick a contribution category' }).locator('.category-card__label'))
    .toHaveText(['Report a defect', 'Request a feature', 'Report a security vulnerability'])
  const help = page.getByRole('region', { name: 'How else can you help?' })
  await expect(help.getByRole('listitem')).toHaveCount(4)
  await expect(help.getByRole('link')).toHaveCount(2)
})

let handoff: URL
async function submit(page: Page, testId: string): Promise<void> {
  const popup = page.context().waitForEvent('page')
  await page.getByTestId(testId).click()
  const tab = await popup
  handoff = new URL(tab.url() === 'about:blank' ? (await tab.waitForURL(/github\.com/), tab.url()) : tab.url())
  await tab.close()
}

When('the pilot hands off a defect report', async ({ page }) => {
  await page.getByTestId('category-defect').click()
  await expect(page.getByTestId('bug-submit')).toBeDisabled()
  await expect(page.getByTestId('bug-environment')).not.toHaveValue('')
  await expect(page.getByTestId('bug-hazard-ref')).toBeHidden()
  await page.getByTestId('bug-title').fill('Test CG value')
  await page.getByTestId('bug-description').fill('Test description.')
  await page.getByTestId('bug-reproduction').fill('1. Switch aircraft.')
  await page.getByTestId('bug-severity').selectOption({ index: 2 })
  await submit(page, 'bug-submit')
})

When('the pilot hands off a feature request', async ({ page }) => {
  await page.getByTestId('category-feature').click()
  await expect(page.getByTestId('feature-dod')).toHaveValue('- [ ] ')
  await page.getByTestId('feature-title').fill('Test wind on runway diagram')
  await page.getByTestId('feature-problem').fill('Test problem.')
  await page.getByTestId('feature-solution').fill('Test solution.')
  await page.getByTestId('feature-dod').fill('- [ ] Test item')
  await submit(page, 'feature-submit')
})

Then('GitHub opens the prefilled {string} template', async ({ page }, template: string) => {
  expect(handoff.pathname).toBe('/naturelle137/AeroDash/issues/new')
  expect(handoff.searchParams.get('template')).toBe(template)
  expect(handoff.searchParams.get('title')).toContain('Test ')
  expect([...handoff.searchParams.values()].join('\n')).toContain(template === 'bug_report.yml' ? '1. Switch aircraft.' : 'Test solution.')
  await expect(page.getByTestId('contribute-category-grid')).toBeVisible()
})

When('the pilot chooses to report a security vulnerability', async ({ page }) => {
  await page.getByTestId('category-security').click()
})

Then('only the private security form is offered, without input fields', async ({ page }) => {
  const card = page.getByTestId('contribute-security-card')
  await expect(card).toContainText('Security reports are handled privately')
  await expect(page.getByRole('main').locator('input, textarea, select')).toHaveCount(0)
  await expect(card.getByTestId('security-open')).toHaveAttribute('href', 'https://github.com/naturelle137/AeroDash/security/advisories/new')
  await expect(card.getByTestId('security-open')).toHaveAttribute('target', '_blank')
})

Then('the contribution evidence is captured', async ({ page, $testInfo }) => {
  await capture(page, $testInfo, `uj-d-003-${page.viewportSize()!.width}`)
})

// ─── Keep, erase and restore ───────────────────────────────────────────────

let backup = ''

When('the pilot downloads a fleet backup from Privacy', async ({ page }) => {
  await page.goto('/privacy')
  const download = page.waitForEvent('download')
  await page.getByTestId('fleet-backup-btn').click()
  backup = await readFile((await (await download).path())!, 'utf8')
  await expect(page.getByTestId('privacy-export-notice')).toBeVisible()
})

When('the pilot starts deleting all data and cancels', async ({ page }) => {
  await page.getByTestId('wipe-request-btn').click()
  await expect(page.getByTestId('wipe-confirm-btn')).toBeDisabled()
  await page.getByTestId('wipe-cancel-btn').click()
  await expect(page.getByTestId('wipe-dialog')).toHaveCount(0)
})

Then('the fleet still counts {int} profile', async ({ page }, count: number) => {
  await expect(page.getByTestId('profile-count')).toHaveText(`Profiles available: ${count}`)
})

When('the pilot confirms deletion of all data', async ({ page }) => {
  await page.getByTestId('wipe-request-btn').click()
  await page.getByTestId('wipe-confirm-input').fill('DELETE ALL DATA')
  await page.getByTestId('wipe-confirm-btn').click()
})

Then('Privacy reports successful erasure', async ({ page }) => {
  await expect(page.getByTestId('privacy-wipe-notice')).toContainText('Local data cleared')
  await expect(page.getByTestId('profile-count')).toHaveText('Profiles available: 0')
})

async function chooseBackup(page: Page): Promise<void> {
  await page.getByLabel('Fleet backup (.json, up to 5 MB / 100 profiles)')
    .setInputFiles({ name: 'synthetic-backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await expect(page.getByTestId('restore-preview')).toContainText('Review 1 aircraft. All will be imported as Draft.')
}

When('the pilot previews the saved backup in Fleet and cancels', async ({ page }) => {
  await page.goto('/fleet')
  await chooseBackup(page)
  await page.getByRole('button', { name: 'Cancel restore', exact: true }).click()
})

Then('no aircraft was restored', async ({ page }) => {
  await expect(page.getByTestId('restore-preview')).toHaveCount(0)
  await expect(page.locator('.profile-item')).toHaveCount(0)
})

When('the pilot restores the saved backup', async ({ page }) => {
  await chooseBackup(page)
  await page.getByRole('button', { name: 'Confirm restore', exact: true }).click()
})

Then('the restored aircraft {string} is an unverified Draft', async ({ page }, registration: string) => {
  await expect(page.locator('.profile-item').filter({ hasText: registration })).toContainText('Draft')
})

Then('the restore evidence is captured', async ({ page, $testInfo }) => {
  await capture(page, $testInfo, `uj-d-004-${page.viewportSize()!.width}`)
})
