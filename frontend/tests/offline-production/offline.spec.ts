import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { saveRunwayInputs } from '../runway-save'

test.beforeEach(({ page }) => openAdvancedSections(page))

const connectivity = (page: Page) => page.getByRole('banner').getByRole('status')
// Flight Prep on phones scrolls the header away; its bar carries the offline state instead.
const offlineInView = (page: Page) => page.viewportSize()!.width < 768 && new URL(page.url()).pathname === '/mass-balance'
  ? page.getByTestId('prep-bar-offline')
  : connectivity(page)
const distances = (page: Page) => page.getByRole('region', { name: 'Base performance distances', exact: true })
async function capture(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(`${name}.png`)
  await page.screenshot({ path, fullPage: false })
  await info.attach(name, { path, contentType: 'image/png' })
}
async function selectProfile(page: Page) {
  const select = page.getByLabel('Aircraft profile', { exact: true })
  await expect(select.locator('option')).toHaveCount(2)
  await select.selectOption((await select.locator('option').nth(1).getAttribute('value'))!)
}
async function rawLookup(page: Page) {
  await page.getByLabel('Mass (kg)', { exact: true }).fill('900')
  await page.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await page.getByLabel('Pressure altitude', { exact: true }).fill('1000')
  await page.getByLabel('Temperature (°C)', { exact: true }).fill('10')

  await expect(distances(page).locator('dd')).toHaveText(['220.0 m', '320.0 m', '420.0 m', '520.0 m'])
}

test('cached preparation reopens offline with persisted synthetic data and live browser status', async ({ page, context }, info) => {
  await page.goto('/fleet')
  // Accept the real gate once; no init-script reinjection or service-worker bypass.
  await page.getByTestId('disclaimer-gate-accept').click()
  await expect(connectivity(page)).toHaveText('Browser online')
  await page.getByLabel(/connectivity details$/).click()
  await expect(page.getByText(/Browser-reported connectivity only/)).toBeVisible()
  await capture(page, info, 'online-connectivity-details')
  await page.getByLabel(/connectivity details$/).click()

  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  // Workbox's activated precache must actually contain the app document and scripts.
  const cached = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) => name.includes('precache'))
    const urls = (await Promise.all(names.map(async (name) => (await (await caches.open(name)).keys()).map((r) => r.url)))).flat()
    return { document: urls.some((url) => new URL(url).pathname === '/index.html'), scripts: urls.some((url) => url.includes('/assets/') && url.includes('.js')) }
  })
  expect(cached).toEqual({ document: true, scripts: true })

  const profile = testPohAircraft()
  profile.loadPoints = [{ name: 'Synthetic pilot', kind: 'occupant', occupancy: 'required', arm: 1,
    armLookup: [], operationalLimit: 150, defaultQuantity: 80, unit: 'kg', allowableCategories: null, fuelTank: null }]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'synthetic-offline.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })),
  })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only - no real POH')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const runway = page.locator('form[aria-labelledby="manual-runway-heading"]')
  await runway.getByLabel('ICAO location indicator', { exact: true }).fill('EDXX')
  await runway.getByLabel('Runway designator', { exact: true }).fill('09')
  await runway.getByLabel('TORA — takeoff run available', { exact: true }).fill('1000')
  await runway.getByLabel('LDA — landing distance available', { exact: true }).fill('900')
  await runway.getByLabel('Field elevation', { exact: true }).fill('100')
  for (const label of ['TORA unit', 'LDA unit', 'Field elevation unit']) {
    await runway.getByLabel(label, { exact: true }).selectOption('m')
  }
  await runway.getByLabel('Surface type', { exact: true }).selectOption({ label: 'Paved' })
  await runway.getByLabel('Surface condition', { exact: true }).selectOption({ label: 'Dry' })
  await runway.getByLabel('Effective date', { exact: true }).fill('2026-01-01')
  await runway.getByLabel('Expiry date', { exact: true }).fill('2026-12-31')
  await saveRunwayInputs(runway)
  await expect(page.getByRole('region', { name: 'Saved manual runway', exact: true })).toContainText('EDXX')

  // Exercise recovery of an older declaration carrying its source reference.
  await page.evaluate(() => {
    const key = 'aerodash.performance.manual-runway.v1'
    const record = JSON.parse(localStorage.getItem(key)!)
    record.schemaVersion = 2
    delete record.runway.icao
    record.runway.source = 'Synthetic source reference'
    localStorage.setItem(key, JSON.stringify(record))
  })

  await context.setOffline(true)
  await expect(connectivity(page)).toHaveText('Browser offline')
  await expect(offlineInView(page)).toBeInViewport()
  const reopened = await page.reload()
  expect(reopened?.fromServiceWorker()).toBe(true)
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await expect(connectivity(page)).toHaveText('Browser offline')
  await expect(offlineInView(page)).toBeInViewport()
  const saved = page.getByRole('region', { name: 'Saved manual runway', exact: true })
  const dateCheck = page.getByRole('region', { name: 'Runway date check', exact: true })
  await expect(saved).toContainText('EDXX')
  await expect(saved).toContainText('User-entered, not airport-validated')
  await expect(saved).toContainText('Synthetic source reference (user-declared, unverified)')
  await saved.getByText('Synthetic source reference', { exact: false }).scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-legacy-source')
  await expect(saved).toContainText('Declared effective date2026-01-01')
  await expect(saved).toContainText('Declared expiry date (inclusive)2026-12-31')
  await expect(saved).toContainText('NOTAM/SUP coverage is unknown')
  await dateCheck.getByLabel('Check date').fill('2029-01-01')
  await expect(saved).toContainText('AIRAC cycle unavailable for this date')
  await expect(saved).toContainText('Expired according to the declared date')
  await dateCheck.getByRole('button', { name: 'Use today’s local date' }).click()
  const localDate = await page.evaluate(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })
  await expect(dateCheck.getByLabel('Check date')).toHaveValue(localDate)
  await dateCheck.getByLabel('Check date').fill('2029-01-01')
  await saved.scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-airac-unavailable')
  await dateCheck.getByLabel('Check date').fill('2026-11-26')
  await expect(saved).toContainText('AIRAC cycle starting 2026-11-26')
  await expect(saved).toContainText('source currency remains unverified')
  await capture(page, info, 'offline-airac-supported')
  // The runway form is in Flight Prep, the lookup in Performance.
  await page.goto('/performance')
  await selectProfile(page)
  await rawLookup(page)
  await page.getByRole('button', { name: 'Assess correction sources', exact: true }).click()
  const sources = page.getByRole('region', { name: 'Correction sources', exact: true })
  await expect(sources).toContainText('A source is identified for some corrections')
  await expect(sources).toContainText('Not available')
  await distances(page).scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-raw-distances')
  await page.getByLabel('Mass (kg)', { exact: true }).fill('901')
  await expect(distances(page).locator('dd')).toHaveText(['221.0 m', '321.0 m', '421.0 m', '521.0 m'])
  await page.goto('/mass-balance')
  // An incomplete edit stays an unsaved draft; a complete one would be stored by itself.
  await runway.getByLabel('LDA — landing distance available', { exact: true }).fill('')
  await expect(saved).toHaveCount(0)
  await expect(runway).toContainText('Unsaved changes')
  await page.reload()
  await expect(saved).toContainText('900')
  await saved.scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-saved-runway')

  await runway.getByLabel('Runway designator', { exact: true }).fill('27')
  await runway.getByLabel('Expiry date', { exact: true }).fill('2026-06-30')
  await saveRunwayInputs(runway)
  await page.reload()
  await dateCheck.getByLabel('Check date').fill('2026-11-26')
  const recent = page.getByRole('region', { name: 'Recently used airports', exact: true })
  await expect(recent.getByRole('button', { name: /27: Expired/ })).toBeVisible()
  await expect(recent.getByRole('button', { name: /09: Within the declared dates/ })).toBeVisible()
  await expect(recent).toContainText('Days to declared effect: -329')
  await expect(recent).toContainText('Expiry (inclusive): 2026-06-30')
  await expect(recent).toContainText('Expiry (inclusive): 2026-12-31')
  await expect(recent).toContainText('Source: Unknown (user-declared, unverified)')
  await expect(recent.locator('li').filter({ hasText: '27: Expired' })).toContainText('Days to declared expiry: -149')
  await expect(recent.locator('li').filter({ hasText: '09: Within the declared dates' })).toContainText('Days to declared expiry: 35')
  await recent.getByLabel('Only show declarations missing a source reference, effective date or expiry date').check()
  await expect(recent.getByRole('button', { name: /09: Within/ })).toBeVisible()
  await expect(recent.getByRole('button', { name: /27: Expired/ })).toHaveCount(0)
  await expect(recent).toContainText('Complete details do not verify the source or its currency.')
  await recent.scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-incomplete-source-filter')
  await recent.getByLabel('Only show declarations missing a source reference, effective date or expiry date').uncheck()
  await recent.getByLabel('Search aerodrome, runway or source reference').fill(' SYNTHETIC SOURCE ')
  await expect(recent.getByRole('button', { name: /09: Within/ })).toHaveCount(0)
  await expect(recent.getByRole('button', { name: /27: Expired/ })).toBeVisible()
  await expect(recent).toContainText('user-declared, unverified')
  await recent.scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-recent-search')
  await recent.getByLabel('Search aerodrome, runway or source reference').fill('')
  await recent.getByLabel('Filter by declared date check').selectOption('expired')
  await expect(recent.getByRole('button', { name: /27: Expired/ })).toBeVisible()
  await expect(recent.getByRole('button', { name: /09: Within/ })).toHaveCount(0)
  await recent.evaluate((element) => element.scrollIntoView({ block: 'start' }))
  await capture(page, info, 'offline-recent-filtered')
  await dateCheck.getByLabel('Check date').fill('2026-06-30')
  await expect(recent).toContainText('No declarations match the current filters')
  await dateCheck.getByLabel('Check date').fill('2026-11-26')
  await recent.getByLabel('Filter by declared date check').selectOption('all')
  await recent.scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-recent-runways')
  await recent.getByRole('button', { name: 'Remove EDXX runway 09 from recent airports' }).click()
  await expect(recent.getByRole('button', { name: /09: Within/ })).toHaveCount(0)
  await expect(saved).toContainText('runway 27')
  await recent.scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-recent-removed')
  await page.reload()
  await expect(page.getByRole('region', { name: 'Recently used airports' }).getByRole('button', { name: /09: Within/ })).toHaveCount(0)
  await expect(saved).toContainText('runway 27')

  // Real navigations while disconnected also exercise cached lazy route chunks.
  expect((await page.goto('/fleet'))?.fromServiceWorker()).toBe(true)
  await expect(page.locator('.profile-item')).toContainText('D-TEST')
  await expect(connectivity(page)).toHaveText('Browser offline')
  await expect(offlineInView(page)).toBeInViewport()
  await capture(page, info, 'offline-fleet')
  expect((await page.goto('/mass-balance'))?.fromServiceWorker()).toBe(true)
  const picker = page.getByLabel('Select aircraft', { exact: true })
  const option = picker.locator('option').filter({ hasText: 'D-TEST' }).first()
  await picker.selectOption((await option.getAttribute('value'))!)
  const pilot = page.getByRole('textbox', { name: 'Synthetic pilot', exact: true })
  await pilot.fill('85')
  await expect(page.getByRole('region', { name: 'Calculation results', exact: true })).toContainText('585.0')
  // Session persistence is debounced; wait for the actual stored payload before reload.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('aerodash:session:payload')?.includes('85') ?? false)).toBe(true)
  await page.reload()
  await expect(pilot).toHaveValue('85')
  await expect(page.getByRole('region', { name: 'Calculation results', exact: true })).toContainText('585.0')
  await page.getByRole('region', { name: 'Calculation results', exact: true }).scrollIntoViewIfNeeded()
  await capture(page, info, 'offline-mass-balance')
  await pilot.fill('')
  await expect(page.getByText('WITHIN LIMITS', { exact: true })).toHaveCount(0)
  await expect(connectivity(page)).toHaveText('Browser offline')
  await expect(offlineInView(page)).toBeInViewport()
  await context.setOffline(false)
  await expect(connectivity(page)).toHaveText('Browser online')
  await capture(page, info, 'reconnected')
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(page.viewportSize()!.width)
})
