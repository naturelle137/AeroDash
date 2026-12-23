import { expect, test } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'

test.beforeEach(({ page }) => openAdvancedSections(page))

// Synthetic runway; not a real aerodrome.
test('a runway typed in Flight is used and kept without any save action', async ({ page }, info) => {
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()
  const flight = page.locator('#prep-card-flight')
  const runway = page.getByRole('form', { name: 'Manual runway' })
  await expect(flight.getByTestId('flight-library-empty')).toBeVisible()
  await expect(runway.getByRole('button', { name: 'Save runway inputs' })).toHaveCount(0)

  await runway.locator('#manual-runway-icao').fill('TEST')
  await runway.locator('#manual-runway-designator').fill('27')
  await runway.locator('#manual-runway-tora').fill('900')
  await runway.locator('#manual-runway-elevation').fill('100')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  // The one value still missing is named at its field, nothing is stored yet.
  await expect(runway.locator('#manual-runway-lda-error')).toBeVisible()
  await expect(flight.getByTestId('flight-leg-departure')).not.toContainText('elevation 100 ft')
  await runway.locator('#manual-runway-lda').fill('800')

  const departure = flight.getByTestId('flight-leg-departure')
  await expect(departure).toContainText('elevation 100 ft')
  await expect(departure).toContainText('LDA 800 m')
  const shot = info.outputPath(`flight-runway-autosave-${info.project.name}.png`)
  await flight.scrollIntoViewIfNeeded()
  await page.screenshot({ path: shot, animations: 'disabled' })
  await info.attach('flight-runway-autosave', { path: shot, contentType: 'image/png' })

  await page.reload()
  await expect(flight.getByTestId('flight-leg-departure')).toContainText('elevation 100 ft')
  await expect(flight.locator('#flight-departure option', { hasText: 'TEST runway 27' })).toHaveCount(1)
})
