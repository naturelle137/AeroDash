import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Then } = createBdd()

Then('the result information is available at {int} pixels', async ({ page, $testInfo }, width: number) => {
  for (const label of ['Center of gravity', 'Center of gravity with tanks empty', 'Usable and unusable fuel', 'Fuel planning']) {
    const info = page.getByRole('button', { name: `${label} info`, exact: true })
    await info.click()
    await expect(info).toHaveAttribute('aria-expanded', 'true')
    const explanation = page.locator(`#${await info.getAttribute('aria-controls')}`)
    await expect(explanation).toBeVisible()
    if (label === 'Center of gravity with tanks empty') {
      const box = await explanation.boundingBox()
      expect(box!.width).toBeGreaterThan(width < 400 ? 180 : 200)
    }
    await $testInfo.attach(`${label}-${width}`, { body: await page.screenshot(), contentType: 'image/png' })
    await page.keyboard.press('Escape')
    await expect(info).toHaveAttribute('aria-expanded', 'false')
    await expect(info).toBeFocused()
  }
  await page.getByRole('button', { name: /Switch to (dark|light) mode/ }).click()
  const help = page.getByRole('button', { name: 'Center of gravity with tanks empty info', exact: true })
  await help.click()
  await expect(page.locator(`#${await help.getAttribute('aria-controls')}`)).toBeVisible()
  const path = $testInfo.outputPath(`landing-cg-other-theme-${width}.png`)
  await page.screenshot({ path })
  await $testInfo.attach(`landing-cg-other-theme-${width}`, { path, contentType: 'image/png' })
})
