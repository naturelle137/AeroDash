import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'

test.beforeEach(({ page }) => openAdvancedSections(page))

// Synthetic profile; exercises help wiring only, not aircraft performance.
test('POH correction help opens by keyboard, keeps 44 px toggles and fits the viewport', async ({ page, context }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const profile = { ...testPohAircraft(), registration: 'D-HELP' }
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await expect(page.getByRole('button', { name: 'Verify D-HELP', exact: true })).toBeVisible()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-HELP' }).first().getAttribute('value'))!)
  const acknowledgement = page.getByRole('alertdialog', { name: 'Unverified profile acknowledgement' })
  if (await acknowledgement.isVisible()) await acknowledgement.getByRole('button', { name: 'Continue anyway' }).click()

  await context.setOffline(true)
  const takeoff = page.getByRole('group', { name: 'Takeoff corrections' })
  await takeoff.locator('#performance-takeoff-wind-factor').fill('1.1')
  await takeoff.locator('#performance-takeoff-surface-factor').fill('1.1')
  await takeoff.locator('#performance-takeoff-slope-factor').fill('1.1')
  for (const [name, content] of [
    ['POH wind correction info', 'both distances'],
    ['POH surface correction info', 'built-in corrections'],
    ['POH slope correction info', 'for these conditions'],
    ['Ground correction order info', 'applied first'],
    ['Wind correction order info', 'after or before'],
  ] as const) {
    const button = takeoff.getByRole('button', { name, exact: true })
    await button.scrollIntoViewIfNeeded()
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator(`#${await button.getAttribute('aria-controls')}`).filter({ hasText: content })).toBeVisible()
    const box = (await button.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (name === 'Wind correction order info') {
      for (const scheme of ['light', 'dark'] as const) {
        if (await page.locator('html').getAttribute('data-theme') !== scheme) await page.getByRole('button', { name: /^Switch to (dark|light) mode$/ }).click()
        await expect(page.locator('html')).toHaveAttribute('data-theme', scheme)
        await button.scrollIntoViewIfNeeded()
        await page.screenshot({ path: `../docs/pr-artifacts/agent-9139/poh-correction-help-${scheme}-${info.project.name.replace('chromium-', '')}.png`, animations: 'disabled' })
      }
    }
    await page.keyboard.press('Escape')
  }
})
