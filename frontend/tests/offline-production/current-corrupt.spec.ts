import { expect, test } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { saveRunwayInputs } from '../runway-save'

test.beforeEach(({ page }) => openAdvancedSections(page))

test('preserves an unreadable current declaration when selecting history offline', async ({ page, context }, info) => {
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const runway = page.getByRole('form', { name: 'Manual runway' })
  await runway.locator('#manual-runway-icao').fill('TEST')
  await runway.locator('#manual-runway-designator').fill('27')
  await runway.locator('#manual-runway-tora').fill('1000')
  await runway.locator('#manual-runway-lda').fill('900')
  await runway.locator('#manual-runway-elevation').fill('100')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
  await page.evaluate(() => localStorage.setItem('aerodash.performance.manual-runway.v1', '{broken'))
  await context.setOffline(true)
  await page.reload()
  page.once('dialog', dialog => dialog.accept())
  await runway.locator('.select-recent').first().click()
  await expect(runway).toContainText('Recent runway was not selected; the saved entry was preserved.')
  expect(await page.evaluate(() => localStorage.getItem('aerodash.performance.manual-runway.v1'))).toBe('{broken')
  await runway.getByText('Recent runway was not selected; the saved entry was preserved.').scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('current-corrupt.png'), animations: 'disabled' })
})
