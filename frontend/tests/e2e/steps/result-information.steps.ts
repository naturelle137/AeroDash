import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Then } = createBdd()

Then('the result information is available at {int} pixels', async ({ page, $testInfo }, width: number) => {
  for (const label of ['Loading envelope chart', 'Fuel planning']) {
    const info = page.getByRole('button', { name: `${label} info`, exact: true })
    await info.click()
    await expect(info).toHaveAttribute('aria-expanded', 'true')
    const explanation = page.locator(`#${await info.getAttribute('aria-controls')}`)
    await expect(explanation).toBeVisible()
    if (label === 'Loading envelope chart') {
      const box = await explanation.boundingBox()
      expect(box!.width).toBeGreaterThan(width < 400 ? 180 : 200)
    }
    await $testInfo.attach(`${label}-${width}`, { body: await page.screenshot(), contentType: 'image/png' })
    await page.keyboard.press('Escape')
    await expect(info).toHaveAttribute('aria-expanded', 'false')
    await expect(info).toBeFocused()
  }
  await page.getByRole('button', { name: /Switch to (dark|light) mode/ }).click()
  const help = page.getByRole('button', { name: 'Loading envelope chart info', exact: true })
  await help.click()
  await expect(page.locator(`#${await help.getAttribute('aria-controls')}`)).toBeVisible()
  const path = $testInfo.outputPath(`chart-help-other-theme-${width}.png`)
  await page.screenshot({ path })
  await $testInfo.attach(`chart-help-other-theme-${width}`, { path, contentType: 'image/png' })
})
