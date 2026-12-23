import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'
import { saveRunwayInputs } from '../../runway-save'

import { onPerformancePage } from '../../fixtures/overrides'
const { Given, When, Then } = createBdd()
const performance = (page: Page) => page.getByRole('region', { name: 'Takeoff & landing', exact: true })
const takeoff = (page: Page) => performance(page).getByRole('group', { name: 'Takeoff raw distances' })
const runway = (page: Page) => page.getByRole('form', { name: 'Manual runway', exact: true })
const preview = (page: Page) => page.getByRole('dialog', { name: 'Briefing Pack preview' })

Given('a synthetic preparation at {int} pixels wide', async ({ page }, width: number) => {
  await onPerformancePage(page)
  await page.setViewportSize({ width, height: 900 })
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.goto('/fleet')
  const upload = page.getByLabel('Or import from Exchange File (.json)')
  for (const aircraft of [profile, { ...profile, id: '00000000-0000-4000-a000-000000000429', registration: 'D-NEXT', performanceProfiles: [] }]) {
    await upload.setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile: aircraft })) })
  }
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
  await performance(page).getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await performance(page).getByLabel('Pressure altitude', { exact: true }).fill('1000')
  await performance(page).getByLabel('Temperature (°C)', { exact: true }).fill('10')
  await expect(takeoff(page).locator('dd')).toHaveText(['220.0 m', '320.0 m'])
})

When('the pilot rapidly alternates aircraft, runway and wind inputs', async ({ page }) => {
  await onPerformancePage(page)
  const picker = page.getByLabel('Select aircraft', { exact: true })
  const wind = page.getByRole('region', { name: 'Manual wind components', exact: true })
  for (const [registration, designator, direction] of [['D-NEXT', '09', '90'], ['D-TEST', '27', '270'], ['D-NEXT', '09', '90']]) {
    await picker.selectOption((await picker.locator('option').filter({ hasText: registration! }).first().getAttribute('value'))!)
    if (registration === 'D-NEXT') await page.getByRole('button', { name: 'Continue anyway' }).click()
    await runway(page).getByLabel('Runway designator', { exact: true }).fill(designator!)
    await wind.getByLabel('Wind from (°, 1–360)', { exact: true }).fill(direction!)
    if (registration === 'D-NEXT') await expect(takeoff(page).locator('dd')).toHaveCount(0)
  }
})

Then('only results for the current preparation are visible', async ({ page, $testInfo }) => {
  await onPerformancePage(page)
  await expect(takeoff(page).locator('dd')).toHaveCount(0)
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  await expect(preview(page)).not.toContainText('220.0 m')
  const path = $testInfo.outputPath(`stress-${page.viewportSize()!.width}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await $testInfo.attach('current briefing', { path, contentType: 'image/png' })
})

When('an input changes with the briefing open', async ({ page }) => {
  await onPerformancePage(page)
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  await expect(preview(page).getByRole('region', { name: 'Departure: runway unavailable' })).toContainText('10 °C')
  const guarded = await performance(page).getByLabel('Temperature (°C)', { exact: true }).evaluate((input: HTMLInputElement) => {
    input.value = '11'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    window.dispatchEvent(new Event('beforeprint'))
    return document.querySelector('.mb-print-root')?.getAttribute('data-print-invalid')
  })
  expect(guarded).toBe('true')
})

Then('the stale briefing cannot be printed or downloaded', async ({ page }) => {
  await expect(preview(page)).not.toContainText('10 °C')
  await expect(preview(page).getByRole('button', { name: 'Print Briefing Pack' })).toBeDisabled()
  await expect(preview(page).getByRole('button', { name: 'Download PDF' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  await expect(preview(page).getByRole('region', { name: 'Departure: runway unavailable' })).toContainText('11 °C')
})

When('the pilot reloads during preparation', async ({ page }) => {
  await onPerformancePage(page)
  const form = runway(page)
  await form.getByLabel('ICAO location indicator', { exact: true }).fill('EDXX')
  await form.getByLabel('Runway designator', { exact: true }).fill('18')
  await form.getByLabel('TORA — takeoff run available', { exact: true }).fill('1000')
  await form.getByLabel('LDA — landing distance available', { exact: true }).fill('900')
  await form.getByLabel('Field elevation', { exact: true }).fill('1000')
  await form.getByLabel('Surface type', { exact: true }).selectOption('paved')
  await form.getByLabel('Surface condition', { exact: true }).selectOption('dry')
  await saveRunwayInputs(form)
  await form.getByLabel('Runway designator', { exact: true }).fill('27')
  const payload = page.getByRole('textbox', { name: 'Synthetic payload', exact: true })
  await payload.fill('120')
  await payload.blur()
  await performance(page).getByLabel('Temperature (°C)', { exact: true }).fill('11')
  await expect(takeoff(page).locator('dd').first()).toHaveText('241.0 m')
  // No settling wait: the autosave debounce is still pending when the page is left.
  await page.reload()
})

Then('the saved runway and the latest preparation entries return', async ({ page, $testInfo }) => {
  await onPerformancePage(page)
  // The banner marks the finished restore; entry fields are empty before it.
  await expect(page.getByTestId('restored-draft-banner')).toBeVisible()
  await expect(runway(page).getByLabel('Runway designator', { exact: true })).toHaveValue('18')
  await expect(performance(page).getByLabel('Temperature (°C)', { exact: true })).toHaveValue('11')
  await expect(page.getByRole('textbox', { name: 'Synthetic payload', exact: true })).toHaveValue('120')
  await expect(takeoff(page).locator('dd').first()).toHaveText('241.0 m')
  await expect(preview(page)).toHaveCount(0)
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await performance(page).getByLabel('Temperature (°C)', { exact: true }).scrollIntoViewIfNeeded()
    const path = $testInfo.outputPath(`reload-${width}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await $testInfo.attach(`restored after reload ${width}`, { path, contentType: 'image/png' })
  }
})
