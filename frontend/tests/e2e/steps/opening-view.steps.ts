import { writeFile } from 'node:fs/promises'
import process from 'node:process'
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

const inFirstViewport = async (page: Page, testId: string) => {
  const box = await page.getByTestId('decision-view').getByTestId(testId).boundingBox()
  expect(box, `${testId} is rendered`).not.toBeNull()
  expect(box!.y).toBeGreaterThanOrEqual(0)
  expect(box!.y).toBeLessThan(page.viewportSize()!.height)
}

When('the pilot reloads Flight Prep', async ({ page }) => {
  await page.reload()
  await expect(page.getByLabel('Select aircraft')).toBeVisible()
})

When('the pilot chooses to edit the flight', async ({ page }) => {
  await page.getByTestId('edit-flight').click()
})

Then('the load, fuel and runway answers are in the first viewport', async ({ page }) => {
  // The scroll happens once the restored flight has computed.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  for (const id of ['load', 'fuel', 'runway']) await inFirstViewport(page, `decision-block-${id}`)
})

Then('the Flight step is in the first viewport', async ({ page }) => {
  const box = await page.locator('#prep-card-flight').boundingBox()
  expect(box!.y).toBeLessThan(page.viewportSize()!.height)
})

Then('the opening view evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const body = await page.screenshot()
  await $testInfo.attach(`Opening view ${name}`, { body, contentType: 'image/png' })
  if (process.env.PR_ARTIFACTS) await writeFile(`${process.env.PR_ARTIFACTS}/opening-${name}.png`, body)
})
