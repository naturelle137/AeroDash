import { expect, test } from '@playwright/test'

test('home links to available modules without placeholders', async ({ page }, info) => {
  await page.goto('/')
  await page.getByTestId('disclaimer-gate-accept').click()
  await expect(page.getByText('Coming Soon', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('link', { name: /^Fuel & Endurance/ })).toBeVisible()
  await page.screenshot({ path: info.outputPath('home-navigation.png'), fullPage: true })
  await page.getByRole('main').getByRole('link', { name: /^Fuel & Endurance/ }).click()
  await expect(page).toHaveURL(/\/mass-balance$/)
  await expect(page.getByRole('region', { name: 'Fuel & Endurance', exact: true })).toBeVisible()
  if (page.viewportSize()!.width >= 768) {
    const weather = page.locator('#app-sidebar').getByRole('link', { name: 'Weather', exact: true })
    await expect(weather).toBeVisible()
    await weather.click()
    await expect(page).toHaveURL(/\/weather$/)
  }
})
