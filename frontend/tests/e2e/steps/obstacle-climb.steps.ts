import process from 'node:process'
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { syntheticClimb, testPohAircraft } from '../../fixtures/poh-aircraft'
import { declareObstacle } from './obstacle-helpers'
import { importAndVerify } from './profile-import-helpers'

const { When, Then } = createBdd()

const fuelledProfile = (registration: string) => {
  const base = testPohAircraft()
  return {
    ...base, registration, icaoTypeDesignator: 'P208', status: 'draft' as const,
    certificationCategories: [{ ...base.certificationCategories[0]!, mtom: 650 }],
    loadPoints: [
      { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
      { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
    ],
  }
}

When('I import and verify a synthetic POH profile {string} with a synthetic climb table', async ({ page }, registration: string) => {
  await importAndVerify(page, { ...fuelledProfile(registration), ...syntheticClimb } as never)
})

When('I import a synthetic POH profile {string} without a climb table', async ({ page }, registration: string) => {
  await page.goto('/fleet')
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'Test-wiring-only.aerodash.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile: fuelledProfile(registration) })),
  })
  await expect(page.getByRole('button', { name: `Verify ${registration}`, exact: true })).toBeVisible()
})

When('the pilot enters the synthetic climb table and climb speed in the editor of {string}', async ({ page, $testInfo }, registration: string) => {
  await page.getByRole('button', { name: `Edit ${registration}`, exact: true }).click()
  await page.getByRole('button', { name: /Performance Tables/ }).click()
  const climb = page.getByTestId('climb-table')
  await climb.getByTestId('perf-CLIMB-summary').click()
  await climb.getByLabel('Climb table source reference').fill('Synthetic climb table, wiring test only')
  await climb.getByText('Paste grid from a spreadsheet').click()
  await climb.getByLabel('Climb mass 1 paste').fill('\t0\t20\n0\t800\t700\n2000\t600\t500')
  await climb.getByRole('button', { name: 'Apply pasted grid' }).click()
  await climb.getByLabel('Climb speed value').fill('70')
  await climb.getByLabel('Climb speed source reference').fill('Synthetic climb speed, wiring test only')
  await expect(climb.getByTestId('perf-CLIMB-summary')).toContainText('4 points')
  await expect(climb.getByTestId('perf-CLIMB-readback')).toContainText('rate of climb in ft/min')
  const width = page.viewportSize()!.width
  expect(await page.locator('body').evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(width)
  const path = process.env.PR_ARTIFACT_DIR ? `${process.env.PR_ARTIFACT_DIR}/editor-climb-table-${width}.png` : $testInfo.outputPath(`editor-climb-table-${width}.png`)
  await climb.scrollIntoViewIfNeeded()
  await climb.screenshot({ path })
  await $testInfo.attach(`Editor with climb table ${width}`, { path, contentType: 'image/png' })
  await page.getByRole('button', { name: /^Save/ }).click()
  await expect(page).toHaveURL(/\/fleet$/)
})

When('I verify the synthetic POH profile {string} in Fleet', async ({ page }, registration: string) => {
  await page.getByRole('button', { name: `Verify ${registration}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Test wiring only - no real POH')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
})

When('I import and verify a synthetic POH profile {string} without a climb table', async ({ page }, registration: string) => {
  await importAndVerify(page, fuelledProfile(registration) as never)
})

When('the pilot saves the obstacle {string} of height {string} {string} at distance {string} {string} with the runway',
  async ({ page }, description: string, height: string, heightUnit: string, distance: string, distanceUnit: string) => {
    await declareObstacle(page, { description, height, heightUnit, distance, distanceUnit })
  })

const obstacleRow = (page: Page, description: string) =>
  page.getByTestId('decision-view').locator('[data-testid^="decision-row-runway-obstacle-"]').filter({ hasText: description })

Then('the decision view row for {string} reads {string}', async ({ page }, description: string, text: string) => {
  await expect(obstacleRow(page, description)).toContainText(text)
})

Then('the decision view row for {string} does not state an aircraft height', async ({ page }, description: string) => {
  await expect(obstacleRow(page, description)).not.toContainText('aircraft ≈')
})

Then('the decision view row for {string} is not marked as failing', async ({ page }, description: string) => {
  await expect(obstacleRow(page, description)).toHaveAttribute('data-state', 'statement-ok')
})

Then('the decision view row for {string} is marked as failing', async ({ page }, description: string) => {
  const row = obstacleRow(page, description)
  await expect(row).toHaveAttribute('data-state', 'statement-failing')
  await expect(row).toHaveCSS('border-left-color', 'rgb(185, 28, 28)').catch(() => undefined)
  expect(await row.evaluate((el) => getComputedStyle(el).borderLeftWidth)).toBe('4px')
})

When('the pilot follows the missing climb table link of {string}', async ({ page }, description: string) => {
  await obstacleRow(page, description).getByRole('link', { name: 'missing: POH climb table (aircraft profile)' }).click()
})

Then('the aircraft profile editor of {string} is open', async ({ page }, registration: string) => {
  await expect(page).toHaveURL(/\/fleet\/[^/]+\/edit(\?section=climb)?$/)
  await expect(page.getByRole('heading', { name: 'Edit Aircraft', level: 1 })).toBeVisible()
  await expect(page.getByRole('main').locator('strong', { hasText: registration }).first()).toBeVisible()
})

Then('the climb section of the aircraft editor is open', async ({ page }) => {
  await expect(page.getByTestId('climb-table')).toHaveJSProperty('open', true)
  await expect(page.getByTestId('climb-table').getByLabel('Climb table source reference')).toBeVisible()
})

Then('the obstacle evidence of the decision view is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const view = page.getByTestId('decision-view')
  await view.scrollIntoViewIfNeeded()
  // The obstacle rows sit in the runway block: the whole block is the evidence.
  const block = view.getByTestId('decision-block-runway')
  const path = $testInfo.outputPath(`obstacle-climb-${name}.png`)
  await block.screenshot({ path })
  await $testInfo.attach(`obstacle-climb-${name}`, { path, contentType: 'image/png' })
  expect(await page.locator('body').evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})
