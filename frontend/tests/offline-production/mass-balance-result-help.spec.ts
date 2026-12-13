import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'

// Synthetic profile; no operational aircraft validation.
for (const theme of ['light', 'dark'] as const) {
  test(`result column and unit help opens by keyboard and fits the viewport (${theme})`, async ({ page }, info) => {
    await page.addInitScript((value) => localStorage.setItem('aerodash-theme', value), theme)
    await page.goto('/fleet')
    await page.getByTestId('disclaimer-gate-accept').click()
    const base = testPohAircraft()
    const profile = {
      ...base, registration: 'D-HELP',
      loadPoints: [{ name: 'Front Seats', arm: 2, armLookup: [], operationalLimit: 200, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null }],
    }
    await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
      name: 'synthetic-help.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })),
    })
    await expect(page.getByRole('button', { name: 'Verify D-HELP', exact: true })).toBeVisible()
    await page.goto('/mass-balance')
    const picker = page.getByLabel('Select aircraft', { exact: true })
    await picker.selectOption({ label: await picker.locator('option').filter({ hasText: 'D-HELP' }).first().innerText() })
    await page.getByRole('button', { name: 'Continue anyway', exact: true }).click()
    await page.locator('.mass-station-input').getByLabel('Front Seats', { exact: true }).fill('80')
    const results = page.getByRole('region', { name: 'Calculation results' })
    await expect(results.getByTestId('load-station-table')).toBeVisible()

    for (const name of ['Result mass unit: Result units info', 'Result arm unit: Result units info', 'Mass column info', 'Arm column info', 'Moment column info']) {
      const button = results.getByRole('button', { name, exact: true })
      await button.focus()
      await page.keyboard.press('Enter')
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      const box = (await button.boundingBox())!
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.keyboard.press('Escape')
      await expect(button).toHaveAttribute('aria-expanded', 'false')
    }
    await results.getByRole('button', { name: 'Moment column info', exact: true }).click()
    await results.scrollIntoViewIfNeeded()
    await results.screenshot({ path: info.outputPath(`result-help-${theme}-${info.project.name}.png`) })
  })
}
