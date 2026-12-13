import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'

// Synthetic two-category profile; no operational aircraft validation.
test('aircraft and category help opens by keyboard and stays inside the viewport, online and offline', async ({ page, context }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  const base = testPohAircraft()
  const normal = { ...base.certificationCategories[0]!, category: 'Normal' }
  const utility = { ...normal, category: 'Utility' }
  const profile = { ...base, registration: 'D-HELP', certificationCategories: [normal, utility] }
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'synthetic-help.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })),
  })
  await expect(page.getByRole('button', { name: 'Verify D-HELP', exact: true })).toBeVisible()
  await page.goto('/mass-balance')
  async function loadAircraft() {
    const picker = page.getByLabel('Select aircraft', { exact: true })
    await picker.selectOption({ label: await picker.locator('option').filter({ hasText: 'D-HELP' }).first().innerText() })
    await page.getByRole('button', { name: 'Continue anyway', exact: true }).click()
    await expect(page.getByLabel('Certification category', { exact: true })).toBeVisible()
  }
  await loadAircraft()

  for (const offline of [false, true]) {
    if (offline) {
      await context.setOffline(true)
      await page.reload()
      await loadAircraft()
    }
    for (const [name, content] of [['Aircraft info', 'local fleet'], ['Certification category info', 'according to the POH']] as const) {
      const button = page.getByRole('button', { name, exact: true })
      await button.focus()
      await page.keyboard.press('Enter')
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      await expect(page.locator('[role="note"]').filter({ hasText: content })).toBeVisible()
      const box = (await button.boundingBox())!
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    await page.screenshot({ path: info.outputPath(`selector-help-${offline ? 'offline' : 'online'}.png`) })
    await page.keyboard.press('Escape')
  }
  await page.setViewportSize({ width: 320, height: 700 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
