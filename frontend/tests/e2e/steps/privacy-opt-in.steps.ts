import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then } = createBdd()

Given('the pilot opens Privacy at {int} by {int}', async ({ page }, width: number, height: number) => {
  await page.setViewportSize({ width, height })
  await page.goto('/privacy')
})

Then('cloud sync and usage analytics are off', async ({ page, $testInfo }) => {
  await expect(page.getByTestId('optin-cloudSync')).toHaveText('Cloud sync: Off')
  await expect(page.getByTestId('optin-analytics')).toHaveText('Usage analytics: Off')
  await $testInfo.attach('opt-ins-off', { body: await optInCard(page), contentType: 'image/png' })
})

Given('a cloud sync consent is stored on the device', async ({ page }) => {
  await page.evaluate(() =>
    localStorage.setItem('aerodash:privacy:opt-in', '{"schemaVersion":1,"cloudSync":true,"analytics":false}'),
  )
  await page.reload()
  await expect(page.getByTestId('optin-cloudSync')).toContainText('Cloud sync: On')
})

When('the pilot withdraws the cloud sync consent', async ({ page, $testInfo }) => {
  const button = page.getByRole('button', { name: 'Withdraw cloud sync consent' })
  const box = await button.boundingBox()
  expect(box?.height).toBeGreaterThanOrEqual(44)
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()!.width)
  await $testInfo.attach('opt-in-on', { body: await optInCard(page), contentType: 'image/png' })
  await button.click()
})

function optInCard(page: import('@playwright/test').Page): Promise<Buffer> {
  return page.getByRole('region', { name: 'Optional Data Processing' }).screenshot()
}
