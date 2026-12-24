import { expect, test, type Page } from '@playwright/test'
import { saveRunwayInputs } from '../runway-save'

// Synthetic aerodromes; not published declarations.
async function saveRunway(page: Page, icao: string, designator: string, elevation: string, heading: string) {
  const runway = page.getByRole('form', { name: 'Manual runway' })
  const fold = page.locator('details.runway-fold')
  if (!(await fold.evaluate((details: HTMLDetailsElement) => details.open))) await fold.locator('> summary').click()
  await runway.locator('details').evaluateAll((all) => all.forEach((details) => { (details as HTMLDetailsElement).open = true }))
  await runway.locator('#manual-runway-icao').fill(icao)
  await runway.locator('#manual-runway-designator').fill(designator)
  await runway.locator('#manual-runway-bearing').fill(heading)
  await runway.locator('#manual-runway-tora').fill('900')
  await runway.locator('#manual-runway-lda').fill('800')
  await runway.locator('#manual-runway-elevation').fill(elevation)
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
  await expect(runway.getByText('Manual runway inputs saved on this device.')).toBeVisible()
}

test('departure and destination: conditions are entered once per aerodrome', async ({ page }, info) => {
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()

  await saveRunway(page, 'TEST', '27', '100', '270')
  await saveRunway(page, 'ABCD', '09', '300', '90')

  const flight = page.locator('#prep-card-flight')
  await expect(flight.getByRole('heading', { name: 'Flight' })).toBeVisible()
  // The Flight section is the first card of Flight Prep.
  expect(await page.locator('section.prep-card[id^="prep-card-"]').first().getAttribute('id')).toBe('prep-card-flight')

  await flight.locator('#flight-departure').selectOption({ label: 'TEST runway 27' })
  await flight.locator('#flight-datetime').fill('2026-12-24T09:30')
  await expect(flight.getByLabel('Local flight: destination is the departure aerodrome')).not.toBeChecked()
  await flight.locator('#flight-destination').selectOption({ label: 'ABCD runway 09' })

  await page.locator('#weather-qnh').fill('1013.25')
  await page.locator('#weather-wind-direction').fill('270')
  await page.locator('#weather-wind-speed').fill('10')
  await page.locator('#weather-destination-qnh').fill('1003.25')
  await page.locator('#weather-destination-temperature').fill('5')
  await page.locator('#weather-destination-wind-direction').fill('90')
  await page.locator('#weather-destination-wind-speed').fill('4')

  const departure = flight.getByTestId('flight-leg-departure')
  const destination = flight.getByTestId('flight-leg-destination')
  await expect(departure).toContainText('Pressure altitude at TEST runway 27')
  await expect(departure).toContainText('100 ft (QNH 1013.25 hPa, elevation 100 ft)')
  await expect(destination).toContainText('Pressure altitude at ABCD runway 09')
  await expect(destination).toContainText('QNH 1003.25 hPa, elevation 300 ft')
  await expect(destination).toContainText('Wind components on ABCD runway 09')

  // QNH, temperature and wind: exactly one visible input per aerodrome. The performance overrides stay collapsed.
  await expect(page.locator('input[id$="-qnh"]:visible')).toHaveCount(2)
  await expect(page.locator('input[id$="-temperature"]:visible')).toHaveCount(2)
  await expect(page.locator('input[id$="-wind-speed"]:visible')).toHaveCount(2)
  await expect(page.locator('input[id$="-wind-direction"]:visible')).toHaveCount(2)
  // Elevation is typed once, in the saved runway; pressure altitude needs no second QNH or elevation input.
  await expect(page.locator('#pa-qnh')).toHaveCount(0)
  await expect(page.locator('#pa-elevation')).toHaveCount(0)
  await expect(page.getByTestId('pa-automatic')).toContainText('Departure TEST 27: pressure altitude 100 ft')

  // The takeoff result names the departure; the landing note says what it was calculated for.
  await expect(page.getByTestId('flight-library-empty')).toHaveCount(0)

  await expect(departure).toContainText('Wind components on TEST runway 27')

  // Fixed and sticky chrome would be drawn over the middle of a tall clip; the pictures show the cards only.
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('body *').forEach((element) => {
    const { position } = getComputedStyle(element)
    if (position === 'fixed' || position === 'sticky') element.style.position = 'static'
  }))
  for (const [name, locator] of [['flight-section', flight], ['conditions-per-aerodrome', page.locator('#prep-card-weather')]] as const) {
    await locator.scrollIntoViewIfNeeded()
    const box = (await locator.boundingBox())!
    const scrollY = await page.evaluate(() => window.scrollY)
    const shot = info.outputPath(`${name}-${info.project.name}.png`)
    await page.screenshot({ path: shot, fullPage: true, clip: { x: box.x, y: box.y + scrollY, width: box.width, height: box.height }, animations: 'disabled' })
    await info.attach(name, { path: shot, contentType: 'image/png' })
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(overflow).toBe(false)

  // Reloading keeps the destination and its conditions; the departure is the active saved runway.
  await page.reload()
  await expect(page.locator('#flight-destination')).toHaveValue('abcd|09')
  await expect(page.locator('#weather-destination-qnh')).toHaveValue('1003.25')
  await expect(page.locator('#flight-departure')).toHaveValue('test|27')
})

test('a new preparation is a cross-country flight until local flight is chosen, and keeps that choice', async ({ page }) => {
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()
  await expect(page.getByTestId('flight-library-empty')).toBeVisible()
  await expect(page.locator('#flight-local')).not.toBeChecked()
  await expect(page.locator('#flight-destination')).toBeVisible()

  await saveRunway(page, 'TEST', '27', '100', '270')
  await page.reload()
  await expect(page.locator('#flight-local')).not.toBeChecked()

  await page.locator('#flight-local').check()
  await expect(page.getByTestId('flight-leg-destination')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('#flight-local')).toBeChecked()
})

test('a runway saved before the default changed stays a local flight after the update', async ({ page }) => {
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()
  await saveRunway(page, 'TEST', '27', '100', '270')
  // What an installation from before the update holds: a saved runway and no flight plan.
  await page.evaluate(() => localStorage.removeItem('aerodash.flight-plan.v1'))
  await page.reload()
  await expect(page.locator('#flight-local')).toBeChecked()
  await expect(page.getByTestId('flight-leg-destination')).toHaveCount(0)
})
