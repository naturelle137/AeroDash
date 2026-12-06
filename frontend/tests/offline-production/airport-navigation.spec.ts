import { expect, test } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'

test.beforeEach(({ page }) => openAdvancedSections(page))

test('Airport navigation saves and edits a manual runway offline', async ({ page, context }, info) => {
  await page.goto('/')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  if (info.project.name === 'chromium-1440') {
    await page.getByRole('navigation', { name: 'Main navigation', exact: true }).getByRole('link', { name: 'Airport', exact: true }).click()
  } else {
    await page.getByRole('link', { name: 'Open Airport', exact: true }).click()
  }
  await expect(page).toHaveURL(/\/airport$/)
  const runway = page.getByRole('form', { name: 'Manual runway' })
  await expect(runway).toContainText('User-entered — not validated against airport data.')
  await expect(runway).toContainText('No airport database or online lookup is used.')
  await context.setOffline(true)
  await runway.locator('#manual-runway-aerodrome').fill('TEST')
  await runway.locator('#manual-runway-designator').fill('09')
  await runway.locator('#manual-runway-tora').fill('1000')
  await runway.locator('#manual-runway-lda').fill('900')
  await runway.locator('#manual-runway-elevation').fill('100')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await runway.getByRole('button', { name: 'Save runway inputs', exact: true }).click()
  const saved = page.getByRole('region', { name: 'Saved manual runway' })
  await expect(saved).toContainText('User-entered, not airport-validated')
  await runway.locator('#manual-runway-lda').fill('850')
  await expect(saved).toHaveCount(0)
  await runway.getByRole('button', { name: 'Save runway inputs', exact: true }).click()
  const response = await page.reload()
  expect(response?.fromServiceWorker()).toBe(true)
  await expect(runway.locator('#manual-runway-lda')).toHaveValue('850')
  await expect(saved).toContainText('TEST')
  await expect(saved).toContainText('User-entered, not airport-validated')
  await saved.scrollIntoViewIfNeeded()
  const path = info.outputPath('airport-offline.png')
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach('airport-offline', { path, contentType: 'image/png' })
})
