import { expect, test } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'

test.beforeEach(({ page }) => openAdvancedSections(page))

// Synthetic runway; not a real aerodrome.
test('keeps stored airport source records on the Airport page and every recent-list control in Flight Prep', async ({ page }, info) => {
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()
  const runway = page.locator('#prep-card-performance').getByRole('form', { name: 'Manual runway' })
  await runway.locator('#manual-runway-icao').fill('TEST')
  await runway.locator('#manual-runway-designator').fill('27')
  await runway.locator('#manual-runway-tora').fill('1000')
  await runway.locator('#manual-runway-lda').fill('900')
  await runway.locator('#manual-runway-elevation').fill('100')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await runway.getByRole('button', { name: 'Save runway inputs' }).click()
  await expect(runway.getByRole('region', { name: 'Recently used airports' }).locator('.select-recent')).toHaveCount(1)
  await expect(runway.getByRole('region', { name: 'Stored airport source records' })).toHaveCount(0)
  await expect(runway.locator('#incomplete-source-only')).toBeAttached()
  await expect(runway.getByLabel('Recent declaration date check totals')).toBeAttached()
  await expect(runway.getByText('Days to declared expiry').first()).toBeAttached()
  await expect(runway.getByText('User-entered — not validated against airport data.').first()).toBeAttached()
  await runway.scrollIntoViewIfNeeded()
  const prep = info.outputPath(`flight-prep-compact-${info.project.name}.png`)
  await page.screenshot({ path: prep, animations: 'disabled' })
  await info.attach('flight-prep-compact', { path: prep, contentType: 'image/png' })

  await page.goto('/airport')
  const full = page.getByRole('form', { name: 'Manual runway' })
  await expect(full.getByRole('region', { name: 'Stored airport source records' })).toBeAttached()
  await expect(full.locator('#incomplete-source-only')).toBeAttached()
  await full.getByRole('region', { name: 'Stored airport source records' }).scrollIntoViewIfNeeded()
  const airport = info.outputPath(`airport-full-${info.project.name}.png`)
  await page.screenshot({ path: airport, animations: 'disabled' })
  await info.attach('airport-full', { path: airport, contentType: 'image/png' })
})
