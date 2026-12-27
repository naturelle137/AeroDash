import process from 'node:process'
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'

import { onPerformancePage } from '../../fixtures/overrides'
const { When, Then } = createBdd()
const PHASES = [['TOR', 0], ['TOD', 1], ['LR', 2], ['LD', 3]] as const

/** Same synthetic formula as the fixture: 100 + 100 * phase + (mass - 800) + PA / 100 + temperature. */
const grid = (phase: number, mass: number) => {
  const d = (pa: number, t: number) => 100 + 100 * phase + (mass - 800) + pa / 100 + t
  return ['\t0\t20', `0\t${d(0, 0)}\t${d(0, 20)}`, `2000\t${d(2000, 0)}\t${d(2000, 20)}`].join('\n')
}

When('I import a synthetic Test aircraft without performance tables', async ({ page }) => {
  const { performanceProfiles: _omit, ...profile } = testPohAircraft()
  await page.goto('/fleet')
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'Test-wiring-only.aerodash.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })),
  })
  await expect(page.getByRole('button', { name: 'Edit D-TEST', exact: true })).toBeVisible()
})

When('the pilot opens the Performance Tables of {string} in the aircraft editor', async ({ page }, registration: string) => {
  await page.goto('/fleet')
  await page.getByRole('button', { name: `Edit ${registration}`, exact: true }).click()
  await page.getByRole('button', { name: /Performance Tables/ }).click()
})

async function table(page: Page, short: string) {
  const details = page.locator('details.perf-table', { has: page.getByTestId(`perf-${short}-summary`) })
  if (!(await details.evaluate((el: HTMLDetailsElement) => el.open))) await details.locator('summary').first().click()
  return details
}

async function addMasses(page: Page, short: string, masses: string[]) {
  const details = await table(page, short)
  for (const [i, mass] of masses.entries()) {
    await details.getByRole('button', { name: '+ Add mass' }).click()
    await details.getByLabel(`${short} mass ${i + 1}`, { exact: true }).fill(mass)
  }
  return details
}

async function paste(page: Page, short: string, massNumber: number, text: string) {
  const details = await table(page, short)
  const block = details.getByRole('region', { name: `${short} distances for mass ${massNumber}`, exact: true })
  await block.getByText(`Paste mass ${massNumber} grid from a spreadsheet`).click()
  await block.getByLabel(`${short} mass ${massNumber} paste`).fill(text)
  await block.getByRole('button', { name: 'Apply pasted grid' }).click()
}

When('the pilot enters the four synthetic tables by pasting spreadsheet grids', async ({ page }) => {
  for (const [short, phase] of PHASES) {
    await addMasses(page, short, ['800', '1000'])
    await paste(page, short, 1, grid(phase, 800))
    await paste(page, short, 2, grid(phase, 1000))
  }
})

// PR_ARTIFACT_DIR lets the author write the committed PR screenshots; otherwise they are only attached.
function evidencePath(testInfo: { outputPath: (name: string) => string }, name: string) {
  return process.env.PR_ARTIFACT_DIR ? `${process.env.PR_ARTIFACT_DIR}/${name}` : testInfo.outputPath(name)
}

Then('every entered table is rendered back for review and the layout fits the screen', async ({ page, $testInfo }) => {
  for (const [short] of PHASES) {
    const details = await table(page, short)
    await expect(details.getByTestId(`perf-${short}-summary`)).toContainText('8 points')
    await expect(details.getByTestId(`perf-${short}-readback`)).toContainText('Mass 1000 kg')
  }
  const width = page.viewportSize()!.width
  expect(await page.locator('body').evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(width)
  const path = evidencePath($testInfo, `editor-performance-tables-${width}.png`)
  const tor = await table(page, 'TOR')
  await tor.scrollIntoViewIfNeeded()
  await tor.screenshot({ path })
  await $testInfo.attach(`Editor with entered tables ${width}`, { path, contentType: 'image/png' })
})

When('the pilot saves the aircraft editor', async ({ page }) => {
  await page.getByRole('button', { name: /^Save/ }).click()
  await expect(page).toHaveURL(/\/fleet$/)
})

Then('Flight Prep computes the four synthetic raw distances from the entered tables', async ({ page }) => {
  await onPerformancePage(page)
  await page.locator('nav a[href="/"]:visible').first().click()
  await page.getByRole('main').getByRole('link', { name: /^Performance/ }).click()
  const select = page.getByLabel('Aircraft profile', { exact: true })
  await expect(select.locator('option')).toHaveCount(2)
  await select.selectOption(await select.locator('option').nth(1).getAttribute('value'))
  await page.getByLabel('Mass (kg)', { exact: true }).fill('900')
  await page.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await page.getByLabel('Pressure altitude', { exact: true }).fill('1000')
  await page.locator('#performance-temperature').fill('10')
  await expect(page.getByRole('region', { name: 'Base performance distances', exact: true }).locator('dd'))
    .toHaveText(['220.0 m', '320.0 m', '420.0 m', '520.0 m'])
})

Then('the entered table evidence is captured', async ({ page, $testInfo }) => {
  const width = page.viewportSize()!.width
  const path = evidencePath($testInfo, `flight-prep-lookup-${width}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`Lookup from entered tables ${width}`, { path, contentType: 'image/png' })
})

When('the pilot pastes a synthetic grid with a missing cell into the takeoff roll table', async ({ page }) => {
  await addMasses(page, 'TOR', ['800'])
  await paste(page, 'TOR', 1, '\t0\t20\n0\t100\t120\n2000\t120')
})

Then('the missing cell is named and saving is blocked', async ({ page }) => {
  await expect(page.getByRole('alert').filter({ hasText: 'Missing distance at mass 800 kg, pressure altitude 2000 ft, temperature 20 °C.' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Save/ })).toBeDisabled()
})

When('the pilot completes the missing cell with a falling distance', async ({ page }) => {
  await page.getByLabel('TOR mass 1 distance, altitude 2, temperature 2').fill('90')
})

Then('a monotonicity warning is shown and saving is allowed', async ({ page, $testInfo }) => {
  await expect(page.getByRole('status').filter({ hasText: 'as temperature rises' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Save/ })).toBeEnabled()
  const path = evidencePath($testInfo, 'editor-monotonicity-warning-390.png')
  await (await table(page, 'TOR')).screenshot({ path })
  await $testInfo.attach('Monotonicity warning', { path, contentType: 'image/png' })
})

When('the pilot changes one synthetic takeoff roll distance', async ({ page }) => {
  await page.getByLabel('TOR mass 1 distance, altitude 1, temperature 1').fill('101')
})

Then('the aircraft {string} is a Draft again', async ({ page }, registration: string) => {
  await expect(page.getByRole('status', { name: 'Profile status: Draft', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: `Verify ${registration}`, exact: true })).toBeVisible()
})

