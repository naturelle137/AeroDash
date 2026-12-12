import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()
const warning = (page: Page) => page.locator('[data-notification="WARN-PF-001"]')

When('the pilot enters an obstacle height {string} {string} at distance {string} {string}',
  async ({ page }, height: string, heightUnit: string, distance: string, distanceUnit: string) => {
    await page.locator('#performance-obstacle-height-unit').selectOption(heightUnit)
    await page.locator('#performance-obstacle-distance-unit').selectOption(distanceUnit)
    await page.locator('#performance-obstacle-height').fill(height)
    await page.locator('#performance-obstacle-distance').fill(distance)
  })

When('the pilot clears the obstacle', async ({ page }) => {
  await page.getByRole('button', { name: 'Clear obstacle' }).click()
})

const obstacleSection = (page: Page) => page.locator('details.advanced-section', { has: page.locator('.obstacle-inputs') })
const obstacleSummary = (page: Page) => obstacleSection(page).locator('summary').filter({ hasText: 'Obstacle constraint' })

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
  await expect(page.locator('#performance-obstacle-height')).toBeHidden()
})

When('the pilot reloads the obstacle entry', async ({ page }) => {
  await page.waitForTimeout(500)
  await page.reload()
})

When('the pilot changes and reloads the Flight Prep obstacle', async ({ page }) => {
  await page.locator('#performance-obstacle-height').fill('60')
  await page.locator('#performance-obstacle-height').fill('50')
  await expect.poll(async () => page.evaluate(() => localStorage.getItem('aerodash:flightprep:draft'))).toContain('"distance":"600"')
  await page.reload()
  await expect(page.locator('#performance-obstacle-height')).toHaveValue('50')
  await expect(page.locator('#performance-obstacle-height-unit')).toHaveValue('ft')
  await expect(page.locator('#performance-obstacle-distance')).toHaveValue('600')
  await expect(page.locator('#performance-obstacle-distance-unit')).toHaveValue('m')
})

When('the pilot closes the briefing and clears the obstacle', async ({ page }) => {
  await page.getByRole('dialog', { name: 'Briefing Pack preview' }).getByRole('button', { name: 'Back to preparation' }).click()
  await page.getByRole('button', { name: 'Clear obstacle' }).click()
})

Then('the unverified obstacle warning is shown', async ({ page }) => {
  await expect(warning(page)).toContainText('WARN-PF-001')
  await expect(warning(page)).toContainText('Unverified obstacle data in use')
  await expect(page.locator('[data-obstacle-active]')).toContainText('Unverified, not checked for clearance')
  await expect(page.locator('[data-obstacle-active]')).toContainText('Approximately 2.540%')
  await expect(page.locator('[data-obstacle-active]')).toContainText('clearance cannot be determined')
})

Then('no unverified obstacle warning is shown', async ({ page }) => {
  await expect(warning(page)).toHaveCount(0)
})

Then('the obstacle fields and warning are accessible around mobile navigation', async ({ page, $testInfo }) => {
  if (page.viewportSize()!.width >= 768) return
  for (const selector of ['#performance-obstacle-height', '#performance-obstacle-height-unit',
    '#performance-obstacle-distance', '#performance-obstacle-distance-unit', '[data-notification="WARN-PF-001"]']) {
    const target = page.locator(selector)
    if (selector.startsWith('#')) {
      await page.evaluate(() => window.scrollTo(0, 0))
      await target.focus()
      await expect(target).toBeFocused()
    } else {
      await target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    }
    await expect.poll(async () => target.evaluate((el, centre) => {
      // The warning is tall and the layout above it settles after the first scroll, so it is centred again on every attempt.
      if (centre) el.scrollIntoView({ block: 'center', behavior: 'instant' })
      const rect = el.getBoundingClientRect()
      const stack = document.querySelector('.prep-sticky-stack')?.getBoundingClientRect()
      const action = document.querySelector('.briefing-action')!.getBoundingClientRect()
      // One pixel absorbs sub-pixel rounding of the stacked layout; a real overlap is far larger.
      return rect.top >= (stack?.bottom ?? 56) && rect.bottom <= action.top + 1
    }, !selector.startsWith('#'))).toBe(true)
    if (selector.startsWith('#')) await target.click()
    await $testInfo.attach(`visible-${selector.replace(/\W/g, '-')}`, {
      body: await page.screenshot(), contentType: 'image/png',
    })
  }
})

Then('the obstacle height error {string} is shown', async ({ page }, text: string) => {
  await expect(page.locator('#performance-obstacle-height-error')).toHaveText(text)
})

Then('the obstacle distance error {string} is shown', async ({ page }, text: string) => {
  await expect(page.locator('#performance-obstacle-distance-error')).toHaveText(text)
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

Then('the empty obstacle entry starts in height unit {string} and distance unit {string}', async ({ page }, height: string, distance: string) => {
  await expect(page.locator('#performance-obstacle-height')).toHaveValue('')
  await expect(page.locator('#performance-obstacle-height-unit')).toHaveValue(height)
  await expect(page.locator('#performance-obstacle-distance')).toHaveValue('')
  await expect(page.locator('#performance-obstacle-distance-unit')).toHaveValue(distance)
})
