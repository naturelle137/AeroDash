import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Then } = createBdd()

const view = (page: Page) => page.getByTestId('decision-view')
const row = (page: Page, block: string, id: string) => view(page).getByTestId(`decision-row-${block}-${id}`)

Then('the decision view shows the Load, Fuel and Runway blocks above the export tools', async ({ page }) => {
  for (const block of ['load', 'fuel', 'runway']) await expect(view(page).getByTestId(`decision-block-${block}`)).toBeVisible()
  const decision = (await view(page).boundingBox())!
  const tools = (await page.getByText('Export and hand over', { exact: true }).boundingBox())!
  expect(decision.y + decision.height).toBeLessThanOrEqual(tools.y)
})

Then('the decision view marks the fuel as {string}', async ({ page }, text: string) => {
  const fuel = row(page, 'fuel', 'fuel')
  await expect(fuel).toHaveAttribute('data-state', 'failing')
  await expect(fuel).toContainText(text)
})

Then('Flight Prep shows no overall status', async ({ page }) => {
  await expect(page.getByText('Overall status')).toHaveCount(0)
  await expect(page.getByText('Active preparation notifications')).toHaveCount(0)
})

Then('the decision view fits the viewport', async ({ page }) => {
  const box = (await view(page).boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  expect(await page.locator('body').evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})

Then('the decision view pairs the takeoff roll with {string}', async ({ page }, limit: string) => {
  const tor = row(page, 'runway', 'tor')
  await expect(tor).toHaveAttribute('data-state', /^(ok|failing)$/)
  await expect(tor).toContainText(limit)
})

Then('the decision view pairs the takeoff distance with {string}', async ({ page }, limit: string) => {
  const tod = row(page, 'runway', 'tod')
  await expect(tod).toHaveAttribute('data-state', /^(ok|failing)$/)
  await expect(tod).toContainText(limit)
})

Then('the decision view names {string} once', async ({ page }, text: string) => {
  await expect(view(page).getByText(text)).toHaveCount(1)
})

Then('the decision view reads the landing roll as {string}', async ({ page }, text: string) => {
  const landing = row(page, 'runway', 'lr')
  await expect(landing).toHaveAttribute('data-state', 'missing')
  await expect(landing).toContainText(text)
})

Then('the decision view evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  await view(page).scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`decision-view-${name}.png`)
  await view(page).screenshot({ path })
  await $testInfo.attach(`decision-view-${name}`, { path, contentType: 'image/png' })
})
