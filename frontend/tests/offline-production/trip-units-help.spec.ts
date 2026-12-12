import { expect, test, type Page } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'

test.beforeEach(({ page }) => openAdvancedSections(page))

async function expectInfo(page: Page, name: string, content: string) {
  const button = page.getByRole('button', { name, exact: true })
  await button.scrollIntoViewIfNeeded()
  const box = await button.boundingBox()
  expect(box!.width).toBeGreaterThanOrEqual(44)
  expect(box!.height).toBeGreaterThanOrEqual(44)
  await button.focus()
  await page.keyboard.press('Enter')
  const note = page.getByRole('note').filter({ hasText: content })
  await expect(note).toBeVisible()
  await note.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  const noteBox = await note.boundingBox()
  const overlaps = await note.evaluate((element) => {
    const note = element.getBoundingClientRect()
    return [...document.querySelectorAll('input, select, button')].filter((control) => {
      const box = control.getBoundingClientRect()
      return box.width > 0 && box.height > 0 && note.left < box.right && note.right > box.left && note.top < box.bottom && note.bottom > box.top
    }).map((control) => control.getAttribute('aria-label') || control.textContent?.trim() || control.tagName)
  })
  expect(overlaps).toEqual([])
  expect(noteBox!.x).toBeGreaterThanOrEqual(0)
  expect(noteBox!.x + noteBox!.width + 0.5).toBeLessThanOrEqual(page.viewportSize()!.width)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(note).toBeHidden()
}

test('trip time, unit preferences and manual configuration help is reachable and fits the viewport', async ({ page }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = testPohAircraft()
  profile.registration = 'D-EBPN'; profile.icaoTypeDesignator = 'P208'
  profile.weighingReports[0]!.bem = 560
  profile.weighingReports[0]!.emptyCg = 1080 / 560
  profile.loadPoints = [1, 3].map((arm, i) => ({
    name: `Synthetic tank ${i + 1}`, kind: 'fuel' as const, arm, armLookup: [],
    operationalLimit: 100, defaultQuantity: 30, unit: 'kg', allowableCategories: null,
    fuelTank: { unusableFuel: 10, permissibleFuelTypes: ['AvGas 100LL' as const], burnSequences: [
      { sequenceName: 'A first', ordinalPosition: i + 1 }, { sequenceName: 'B first', ordinalPosition: 2 - i },
    ] },
  }))
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-EBPN', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-EBPN' }).first().getAttribute('value'))!)

  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await fuel.getByLabel('Planning method').selectOption('duration')
  const distance = fuel.getByLabel('Trip distance (nm)', { exact: true })
  await distance.fill('100')
  await expectInfo(page, 'Trip distance info', 'gives the trip time')
  await expectInfo(page, 'Planned ground speed info', 'does not correct it for wind')
  await expectInfo(page, 'Apply trip time info', 'No wind correction')
  await expect(distance).toHaveValue('100')
  await fuel.getByRole('group', { name: 'Trip time from distance and ground speed' }).scrollIntoViewIfNeeded()
  await page.screenshot({ path: `../docs/pr-artifacts/agent-8780-1644/trip-time-${info.project.name}.png`, animations: 'disabled' })

  await expectInfo(page, 'Unit preferences info', 'only the unit of an entry that is still empty')
  await expectInfo(page, 'Applicable manual configuration info', 'only when it matches your choice')
  await page.getByRole('button', { name: 'Applicable manual configuration info', exact: true }).click()
  await page.screenshot({ path: `../docs/pr-artifacts/agent-8780-1644/manual-configuration-${info.project.name}.png`, animations: 'disabled' })
})
