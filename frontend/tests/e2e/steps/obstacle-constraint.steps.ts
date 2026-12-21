import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { declareObstacle, deleteAllObstacles, enterRunwayObstacle, saveRunway } from './obstacle-helpers'

const { When, Then } = createBdd()
const warning = (page: Page) => page.locator('[data-notification="WARN-PF-001"]')

const entryOf = (height: string, heightUnit: string, distance: string, distanceUnit: string) => ({ description: 'Synthetic tree line', height, heightUnit, distance, distanceUnit })

When('the pilot declares an obstacle height {string} {string} at distance {string} {string} with the runway',
  async ({ page }, height: string, heightUnit: string, distance: string, distanceUnit: string) => {
    await declareObstacle(page, entryOf(height, heightUnit, distance, distanceUnit))
  })

When('the pilot tries to save an obstacle height {string} {string} at distance {string} {string}',
  async ({ page }, height: string, heightUnit: string, distance: string, distanceUnit: string) => {
    await enterRunwayObstacle(page, entryOf(height, heightUnit, distance, distanceUnit))
    await saveRunway(page)
  })

When('the pilot declares two obstacles with the runway', async ({ page }) => {
  await declareObstacle(page, { description: 'Tree line', height: '50', heightUnit: 'ft', distance: '600', distanceUnit: 'm' })
  await declareObstacle(page, { description: 'Mast', height: '400', heightUnit: 'ft', reference: 'amsl', distance: '1200', distanceUnit: 'm' })
})

When('the pilot deletes the runway obstacles', async ({ page }) => { await deleteAllObstacles(page) })

When('the pilot closes the briefing and deletes the runway obstacles', async ({ page }) => {
  await page.getByRole('dialog', { name: 'Briefing Pack preview' }).getByRole('button', { name: 'Back to preparation' }).click()
  await deleteAllObstacles(page)
})

Then('the Flight Prep lists the obstacle {string} and {string} without input', async ({ page, $testInfo }, first: string, second: string) => {
  const rows = page.locator('[data-obstacle-row]')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText(first)
  await expect(rows.nth(1)).toContainText(second)
  await expect(rows.nth(0)).toContainText('Required geometric gradient: Approximately 2.540%')
  await expect(rows.nth(1)).toContainText('Required geometric gradient: Approximately 7.620%')
  await expect(page.locator('.obstacle-inputs input')).toHaveCount(0)
  const path = $testInfo.outputPath('obstacle-two-rows.png')
  await page.locator('.obstacle-inputs').screenshot({ path })
  await $testInfo.attach('obstacle-two-rows', { path, contentType: 'image/png' })
})

const obstacleSection = (page: Page) => page.locator('details.advanced-section', { has: page.locator('.obstacle-inputs') })
const obstacleSummary = (page: Page) => obstacleSection(page).locator('summary').filter({ hasText: 'Climb-out obstacles' })

When('the pilot expands the obstacle constraint', async ({ page }) => {
  await obstacleSummary(page).click()
})

When('the pilot tries to collapse the obstacle constraint', async ({ page }) => {
  // The toggle event is asynchronous; wait for it so a reopen has happened.
  const toggled = obstacleSection(page).evaluate((details) => new Promise<void>((resolve) => {
    details.addEventListener('toggle', () => setTimeout(resolve), { once: true })
  }))
  await obstacleSummary(page).click()
  await toggled
})

Then('the obstacle constraint stays expanded with its unverified warning', async ({ page, $testInfo }) => {
  await expect(obstacleSection(page)).toHaveAttribute('open', '')
  await expect(warning(page)).toBeVisible()
  const path = $testInfo.outputPath('obstacle-stays-open.png')
  await obstacleSection(page).screenshot({ path })
  await $testInfo.attach('obstacle-stays-open', { path, contentType: 'image/png' })
})

Then('the obstacle constraint is collapsed', async ({ page }) => {
  await expect(obstacleSection(page)).not.toHaveAttribute('open')
  await expect(page.locator('[data-obstacles-empty]')).toBeHidden()
})

When('the pilot reloads the obstacle entry', async ({ page }) => {
  await page.waitForTimeout(500)
  await page.reload()
})

When('the pilot reloads and still sees the obstacle with the runway', async ({ page }) => {
  await page.waitForTimeout(500)
  await page.reload()
  await expect(page.locator('[data-obstacle-row]')).toContainText('50 ft above aerodrome elevation, 600 m beyond the end of TORA')
})

Then('the unverified obstacle warning is shown', async ({ page }) => {
  await expect(warning(page)).toContainText('WARN-PF-001')
  await expect(warning(page)).toContainText('Unverified obstacle data in use')
  await expect(page.locator('[data-obstacle-row]').first()).toContainText('Approximately 2.540%')
  await expect(page.locator('.obstacle-inputs')).toContainText('clearance cannot be determined')
})

Then('no unverified obstacle warning is shown', async ({ page }) => {
  await expect(warning(page)).toHaveCount(0)
})

Then('the obstacle rows and warning are accessible around mobile navigation', async ({ page, $testInfo }) => {
  if (page.viewportSize()!.width >= 768) return
  for (const selector of ['[data-obstacle-row]', '[data-notification="WARN-PF-001"]']) {
    const target = page.locator(selector).first()
    await target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect.poll(async () => target.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      const stack = document.querySelector('.prep-sticky-stack')?.getBoundingClientRect()
      const action = document.querySelector('.briefing-action')!.getBoundingClientRect()
      return rect.top >= (stack?.bottom ?? 56) && rect.bottom <= action.top
    })).toBe(true)
    await $testInfo.attach(`visible-${selector.replace(/\W/g, '-')}`, { body: await page.screenshot(), contentType: 'image/png' })
  }
})

Then('the obstacle height error {string} is shown', async ({ page }, text: string) => {
  await expect(page.locator('fieldset.obstacles [id$="-height-error"]')).toHaveText(text)
})

Then('the obstacle distance error {string} is shown', async ({ page }, text: string) => {
  await expect(page.locator('fieldset.obstacles [id$="-distance-error"]')).toHaveText(text)
})

Then('the obstacle evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const path = $testInfo.outputPath(`obstacle-${name}.png`)
  await page.locator('.obstacle-inputs').screenshot({ path })
  await $testInfo.attach(`obstacle-${name}`, { path, contentType: 'image/png' })
})

When('the pilot prefers field elevation in {string} and runway distances in {string}', async ({ page }, elevation: string, runway: string) => {
  const units = page.getByRole('group', { name: 'Unit preferences' })
  await units.getByLabel('Field elevation', { exact: true }).selectOption(elevation)
  await units.getByLabel('Declared runway distances', { exact: true }).selectOption(runway)
})

Then('a new obstacle row starts in height unit {string} and distance unit {string}', async ({ page }, height: string, distance: string) => {
  const form = page.locator('form[aria-labelledby="manual-runway-heading"]')
  const editor = form.locator('details', { has: page.locator('fieldset.obstacles') })
  if (!(await editor.evaluate((el) => (el as HTMLDetailsElement).open))) await editor.locator('summary').first().click()
  await form.getByRole('button', { name: 'Add obstacle', exact: true }).click()
  const row = form.locator('[data-obstacle-editor]').last()
  await expect(row.locator('input[id$="-height"]')).toHaveValue('')
  await expect(row.locator('select[id$="-height-unit"]')).toHaveValue(height)
  await expect(row.locator('select[id$="-distance-unit"]')).toHaveValue(distance)
})
