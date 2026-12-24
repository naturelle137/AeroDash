import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { testPohAircraft } from '../fixtures/poh-aircraft'

// Accepted serious/critical violations. Each entry names one axe rule on one
// element and states why it stays; anything not listed here fails the scan.
const ALLOWLIST: { rule: string; target: string; reason: string }[] = []

async function scan(page: Page, info: TestInfo, screen: string) {
  // Colour contrast is only meaningful once theme and entry transitions have ended.
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
    .map((animation) => animation.finished.catch(() => undefined))))
  const { violations } = await new AxeBuilder({ page }).analyze()
  const found = violations
    .filter(({ impact }) => impact === 'serious' || impact === 'critical')
    .flatMap(({ id, nodes }) => nodes.map((node) => ({ rule: id, target: node.target.join(' '), detail: node.failureSummary })))
    .filter(({ rule, target }) => !ALLOWLIST.some((entry) => entry.rule === rule && entry.target === target))
  const path = info.outputPath(`a11y-${screen}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach(`a11y-${screen}`, { path, contentType: 'image/png' })
  expect.soft(found, `${screen}: serious or critical axe violations`).toEqual([])
}

// Synthetic aircraft and weather: UI wiring only, no operational data.
async function importVerifiedAircraft(page: Page) {
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
}

for (const theme of ['light', 'dark'] as const) {
  test(`main screens have no serious or critical axe violations in the ${theme} theme`, async ({ page }, info) => {
    test.slow()
    await openAdvancedSections(page)
    await page.addInitScript((value) => localStorage.setItem('aerodash-theme', value), theme)
    await page.clock.install({ time: new Date('2026-11-21T13:00:00Z') })
    await page.route('https://wxdecoder.com/api/wx/EDDF', (route) => route.fulfill({ json: {
      metar: { raw: 'EDDF 211250Z 17004KT 9999 BKN020 10/08 Q1013', station: 'EDDF', reportTime: '2026-11-21T12:50:00.000Z', reportTimeKnown: true },
      taf: { raw: 'TAF EDDF 211100Z 2112/2118 21005KT 9999 BKN020', station: 'EDDF', issueTime: '2026-11-21T11:00:00.000Z', validFrom: '2026-11-21T12:00:00.000Z', validTo: '2026-11-21T18:00:00.000Z' },
    } }))

    await page.goto('/')
    await page.getByTestId('disclaimer-gate-accept').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(page.getByRole('link', { name: 'Start flight preparation', exact: true })).toBeVisible()
    await scan(page, info, 'home')

    await page.goto('/fleet')
    await importVerifiedAircraft(page)
    await expect(page.getByText('D-TEST').first()).toBeVisible()
    await scan(page, info, 'fleet')

    await page.goto('/fleet/new')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await scan(page, info, 'wizard')

    await page.goto('/weather')
    await page.locator('#taf-icao').fill('EDDF')
    await page.getByRole('button', { name: 'Check TAF', exact: true }).click()
    await expect(page.getByText('Forecast retrieved', { exact: false })).toBeVisible()
    await scan(page, info, 'weather')

    await page.goto('/mass-balance')
    const picker = page.getByLabel('Select aircraft', { exact: true })
    await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).getAttribute('value'))!)
    for (const [name, value] of [['Synthetic payload', '100'], ['Synthetic tank', '50']] as const) {
      const input = page.getByRole('textbox', { name, exact: true })
      await input.fill(value)
      await input.blur()
    }
    const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
    await fuel.getByLabel('Planning method').selectOption('direct')
    await fuel.getByLabel('Trip Fuel (kg)').fill('20')
    await page.locator('#weather-icao').fill('EDDF')
    await page.getByRole('button', { name: 'Check METAR' }).first().click()
    const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
    await performance.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
    await performance.getByLabel('Pressure altitude', { exact: true }).fill('1000')
    await performance.getByLabel('Temperature (°C)', { exact: true }).fill('10')
    await expect(performance.getByRole('group', { name: 'Takeoff raw distances' }).locator('dd').first()).toContainText(' m')
    await scan(page, info, 'flight-prep')

    // Pinned headers only exist after scrolling past their cards.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(page.getByRole('navigation', { name: 'Scrolled-past sections' }).getByRole('button', { name: /Aircraft.*scroll to section/ })).toBeVisible()
    await scan(page, info, 'flight-prep-scrolled')

    await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Briefing Pack preview' })).toBeVisible()
    await scan(page, info, 'briefing-pack')
  })
}
