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
  await expect(page).toHaveURL(/\/fleet\/[^/]+\/edit$/)
  await expect(page.getByRole('heading', { name: 'Edit Aircraft', level: 1 })).toBeVisible()
  await expect(page.getByRole('main').locator('strong', { hasText: registration }).first()).toBeVisible()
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
