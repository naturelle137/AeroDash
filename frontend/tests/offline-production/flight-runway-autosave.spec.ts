import { expect, test, type Page } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { testPohAircraft } from '../fixtures/poh-aircraft'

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

async function typeRunway(page: Page, icao: string, designator: string, elevation: string, lda: string) {
  const runway = page.getByRole('form', { name: 'Manual runway' })
  await runway.locator('#manual-runway-icao').fill(icao)
  await runway.locator('#manual-runway-designator').fill(designator)
  await runway.locator('#manual-runway-tora').fill('900')
  if (lda) await runway.locator('#manual-runway-lda').fill(lda)
  await runway.locator('#manual-runway-elevation').fill(elevation)
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
}

// Synthetic runway; not a real aerodrome.
test('the decision view names the runway value still missing and links to its field', async ({ page }) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = { ...testPohAircraft(), registration: 'D-EBPN', icaoTypeDesignator: 'P208' }
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-aircraft.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-EBPN', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-EBPN' }).first().getAttribute('value'))!)
  await typeRunway(page, 'TEST', '27', '100', '')
  const link = page.getByTestId('decision-view').getByRole('link', { name: 'missing: LDA' }).first()
  await link.scrollIntoViewIfNeeded()
  await expect(link).toBeVisible()
  await link.click()
  await expect(page.locator('#manual-runway-lda')).toBeFocused()
  // Once the value is there the runway is stored and the row no longer asks for it.
  await page.locator('#manual-runway-lda').fill('800')
  await expect(page.locator('#prep-card-flight').getByTestId('flight-leg-departure')).toContainText('LDA 800 m')
  await expect(page.getByTestId('decision-view').getByRole('link', { name: 'missing: LDA' })).toHaveCount(0)
})

for (const leg of ['destination', 'alternate'] as const) {
  // Synthetic runways; not real aerodromes.
  test(`a new ${leg} aerodrome/runway typed in Flight is stored, used for that leg only and kept`, async ({ page }, info) => {
    await page.goto('/mass-balance')
    await page.getByTestId('disclaimer-gate-accept').click()
    const flight = page.locator('#prep-card-flight')
    await typeRunway(page, 'TEST', '27', '100', '800')
    const departure = flight.getByTestId('flight-leg-departure')
    await expect(departure).toContainText('elevation 100 ft')
    if (leg === 'destination') await flight.getByLabel('Local flight: destination is the departure aerodrome').uncheck()

    await flight.getByTestId(`flight-new-${leg}`).click()
    const runway = page.getByRole('form', { name: 'Manual runway' })
    await expect(runway.getByText(`New aerodrome and runway for the ${leg}`)).toBeVisible()
    await typeRunway(page, 'ABCD', '09', '300', '700')

    const target = flight.getByTestId(`flight-leg-${leg}`)
    await expect(target).toContainText('elevation 300 ft')
    await expect(target).toContainText('LDA 700 m')
    await expect(departure).toContainText('elevation 100 ft')
    await expect(runway.getByRole('button', { name: 'Save runway inputs' })).toHaveCount(0)
    const shot = info.outputPath(`flight-new-${leg}-${info.project.name}.png`)
    await target.scrollIntoViewIfNeeded()
    await page.screenshot({ path: shot, animations: 'disabled' })
    await info.attach(`flight-new-${leg}`, { path: shot, contentType: 'image/png' })

    await page.reload()
    await expect(flight.locator(`#flight-${leg} option`, { hasText: 'ABCD runway 09' })).toHaveCount(1)
    await expect(flight.locator('#flight-departure option', { hasText: 'TEST runway 27' })).toHaveCount(1)
  })
}
