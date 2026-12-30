import { expect, type Locator, type Page, type TestInfo } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'
import { saveRunwayInputs } from '../../runway-save'
import { importAndVerify } from './profile-import-helpers'

const { Given, When, Then } = createBdd()

const view = (page: Page) => page.getByTestId('decision-view')
const rowOf = (block: Locator, id: string) => block.locator(`[data-testid^="decision-row-"][data-testid$="-${id}"]`)
/** The block that answers landing on one direction; its title names the direction. */
const landingBlock = (root: Locator, place: string) => {
  const page = root.page()
  // A further direction is named by its title; the planned one by its condition note.
  return root.locator('[data-testid^="decision-block-"]').filter({ has: page.locator('h3', { hasText: new RegExp(`: ${place}$`) }).or(page.locator('.decision-group-note', { hasText: place })) })
}

// Type and maximum mass make the accepted manual excerpt's correction rules selectable.
async function importCrossCountryProfile(page: Page, registration: string, payloadArm: number, limits: { station?: number; mzfm?: number; mlm?: number } = {}): Promise<void> {
  const base = testPohAircraft()
  await importAndVerify(page, {
    ...base, registration, icaoTypeDesignator: 'P208', status: 'draft',
    // The envelope tops out at MTOM, so a heavier loading has no CG answer.
    certificationCategories: [{
      ...base.certificationCategories[0]!, mtom: 650,
      ...(limits.mzfm === undefined ? {} : { maxZeroFuelMass: limits.mzfm }),
      ...(limits.mlm === undefined ? {} : { maxLandingMass: limits.mlm }),
      envelope: base.certificationCategories[0]!.envelope.map(point => ({ ...point, mass: Math.min(point.mass, 650) })),
    }],
    loadPoints: [
      { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: payloadArm, armLookup: [], operationalLimit: limits.station ?? 1000, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
      { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
    ],
  })
}

Given('I import and verify a synthetic POH profile for registration {string} with the accepted manual excerpt reachable', async ({ page }, registration: string) => {
  await importCrossCountryProfile(page, registration, 1)
})

const LIMITS = { 'station': 'station', 'zero fuel mass': 'mzfm', 'landing mass': 'mlm' } as const

Given('I import and verify a synthetic POH profile for registration {string} with a {string} limit of {int} kg', async ({ page }, registration: string, limit: keyof typeof LIMITS, kg: number) => {
  await importCrossCountryProfile(page, registration, 1, { [LIMITS[limit]]: kg })
})

Given('I import and verify a synthetic POH profile for registration {string} with a payload station far aft', async ({ page }, registration: string) => {
  await importCrossCountryProfile(page, registration, 10)
})

async function enterDirections(page: Page, leg: 'destination' | 'alternate', icao: string, first: string, second: string, lda: string, condition = 'dry'): Promise<void> {
  const flight = page.locator('#prep-card-flight')
  const form = page.getByRole('form', { name: 'Manual runway' })
  for (const designator of [second, first]) {
    await flight.getByTestId(`flight-new-${leg}`).click()
    await form.locator('#manual-runway-icao').fill(icao)
    await form.locator('#manual-runway-designator').fill(designator)
    await form.locator('#manual-runway-bearing').fill(String(Number(designator) * 10))
    await form.locator('#manual-runway-bearing-reference').selectOption('true')
    await form.locator('#manual-runway-tora').fill(lda)
    await form.locator('#manual-runway-lda').fill(lda)
    await form.locator('#manual-runway-slope').fill('0')
    await form.locator('#manual-runway-elevation').fill('300')
    await form.locator('#manual-runway-surface-type').selectOption('paved')
    await form.locator('#manual-runway-surface-condition').selectOption(condition)
    await saveRunwayInputs(form)
    await expect(flight.locator(`#flight-${leg} option:checked`)).toHaveText(`${icao} runway ${designator}`)
  }
}

Given('the pilot enters destination {string} with level runways {string} and {string}, LDA {string} m each', async ({ page }, icao: string, first: string, second: string, lda: string) => {
  await enterDirections(page, 'destination', icao, first, second, lda)
})

Given('the pilot enters alternate {string} with level runways {string} and {string}, LDA {string} m each, {string} kg alternate fuel', async ({ page }, icao: string, first: string, second: string, lda: string, fuel: string) => {
  await enterDirections(page, 'alternate', icao, first, second, lda)
  await page.locator('#fe-alternate-fuel').fill(fuel)
})

Given('the pilot enters alternate aerodrome {string} with level runways {string} and {string}, LDA {string} m each', async ({ page }, icao: string, first: string, second: string, lda: string) => {
  await enterDirections(page, 'alternate', icao, first, second, lda)
})

Given('the pilot enters destination {string} with level {string} runways {string} and {string}, LDA {string} m each', async ({ page }, icao: string, condition: string, first: string, second: string, lda: string) => {
  await enterDirections(page, 'destination', icao, first, second, lda, condition)
})

Given('the pilot enters alternate {string} with level {string} runways {string} and {string}, LDA {string} m each, {string} kg alternate fuel', async ({ page }, icao: string, condition: string, first: string, second: string, lda: string, fuel: string) => {
  await enterDirections(page, 'alternate', icao, first, second, lda, condition)
  await page.locator('#fe-alternate-fuel').fill(fuel)
})

async function enterWeather(page: Page, leg: 'destination' | 'alternate', direction: string, speed: string, qnh: string, temperature: string): Promise<void> {
  await page.locator(`#weather-${leg}-qnh`).fill(qnh)
  await page.locator(`#weather-${leg}-temperature`).fill(temperature)
  await page.locator(`#weather-${leg}-wind-direction`).fill(direction)
  await page.locator(`#weather-${leg}-wind-speed`).fill(speed)
  await page.locator(`#weather-${leg}-wind-reference`).selectOption('true')
}

Given('the pilot enters destination wind from {string} degrees true at {string} kt with QNH {string} and {string} °C', async ({ page }, direction: string, speed: string, qnh: string, temperature: string) => {
  await enterWeather(page, 'destination', direction, speed, qnh, temperature)
})

Given('the pilot enters alternate wind from {string} degrees true at {string} kt with QNH {string} and {string} °C', async ({ page }, direction: string, speed: string, qnh: string, temperature: string) => {
  await enterWeather(page, 'alternate', direction, speed, qnh, temperature)
})

When('the pilot views Flight Preparation {int} pixels wide', async ({ page }, width: number) => {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 })
})

When('the pilot fixes the destination runway in use to {string}', async ({ page }, designator: string) => {
  await page.locator('#flight-destination-in-use').selectOption({ label: `fixed ${designator}` })
})

Then('the destination runway in use is still {string}', async ({ page }, designator: string) => {
  await expect(page.locator('#flight-destination-in-use option:checked')).toHaveText(`fixed ${designator}`)
})

async function expectPair(root: Locator, place: string, wind: string): Promise<void> {
  const block = landingBlock(root, place)
  await expect(block).toHaveCount(1)
  const [side, speed] = wind.split(' ') as [string, string]
  await expect(block).toContainText(`${side === 'headwind' ? 'HW' : 'TW'} ${speed} kt`)
  for (const text of ['Landing distance from 50 ft', 'Landing roll', 'LDA 600 m']) await expect(block).toContainText(text)
}

Then('the decision view answers landing on {string} with {string}', async ({ page }, place: string, wind: string) => {
  await expectPair(view(page), place, wind)
})

Then('the briefing pack answers landing on {string} with {string}', async ({ page }, place: string, wind: string) => {
  await expectPair(page.getByTestId('decision-view-print'), place, wind)
})

Then('the decision view has no landing answer on {string}', async ({ page }, place: string) => {
  await expect(view(page)).not.toContainText(place)
})

Then('the decision view shows {string}', async ({ page }, text: string) => {
  await expect(view(page)).toContainText(text)
})

Then('the landing distance on {string} is longer than on {string}', async ({ page }, longer: string, shorter: string) => {
  const distance = async (place: string) => {
    const text = await rowOf(landingBlock(view(page), place), 'ld').innerText()
    return Number(/([\d,]+) m/.exec(text)![1]!.replace(/,/g, ''))
  }
  expect(await distance(longer)).toBeGreaterThan(await distance(shorter))
})

Then('the landing pair on {string} reads {string} with a link to the aircraft profile', async ({ page }, place: string, text: string) => {
  const block = landingBlock(view(page), place)
  for (const id of ['ld', 'lr']) {
    const row = rowOf(block, id)
    await expect(row).toHaveAttribute('data-state', 'missing')
    await expect(row).toContainText(text)
    await expect(row.getByRole('link')).toHaveAttribute('href', /\/fleet\/.+\/edit\?section=poh-corrections/)
  }
})

async function capture(target: Locator, testInfo: TestInfo, name: string): Promise<void> {
  const directory = process.env.LANDING_EVIDENCE_DIR
  const path = directory ? `${directory}/${name}.png` : testInfo.outputPath(`${name}.png`)
  // Fixed and sticky chrome would be drawn over the middle of a tall picture.
  await target.page().evaluate(() => document.querySelectorAll<HTMLElement>('body *').forEach((element) => {
    const { position } = getComputedStyle(element)
    if (position === 'sticky') element.style.position = 'static'
  }))
  await target.screenshot({ path, animations: 'disabled' })
  await testInfo.attach(name, { path, contentType: 'image/png' })
}

Then('the landing directions are captured as {string}', async ({ page, $testInfo }, name: string) => {
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('body *').forEach((element) => {
    if (getComputedStyle(element).position === 'fixed') element.style.position = 'static'
  }))
  await capture(view(page), $testInfo, name)
})

Then('the briefing pack landing directions are captured as {string}', async ({ page, $testInfo }, name: string) => {
  // The preview scrolls inside itself; a tall viewport shows the whole first page at once.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 3000 })
  await capture(page.getByTestId('decision-view-print'), $testInfo, name)
})

Then('the briefing pack states the appendix for {string}', async ({ page }, title: string) => {
  await expect(page.getByRole('dialog', { name: 'Briefing Pack preview' }).getByRole('region', { name: title })).toHaveCount(1)
})

Given('the pilot enters destination {string} runway {string} without a slope', async ({ page }, icao: string, designator: string) => {
  const flight = page.locator('#prep-card-flight')
  const form = page.getByRole('form', { name: 'Manual runway' })
  await flight.getByTestId('flight-new-destination').click()
  await form.locator('#manual-runway-icao').fill(icao)
  await form.locator('#manual-runway-designator').fill(designator)
  await form.locator('#manual-runway-bearing').fill(String(Number(designator) * 10))
  await form.locator('#manual-runway-bearing-reference').selectOption('true')
  await form.locator('#manual-runway-tora').fill('900')
  await form.locator('#manual-runway-lda').fill('900')
  await form.locator('#manual-runway-slope').fill('')
  await form.locator('#manual-runway-slope-direction').selectOption('')
  await form.locator('#manual-runway-elevation').fill('300')
  await form.locator('#manual-runway-surface-type').selectOption('paved')
  await form.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(form)
  await expect(flight.locator('#flight-destination option:checked')).toHaveText(`${icao} runway ${designator}`)
})

Then('the landing pairs read {string}', async ({ page }, text: string) => {
  for (const id of ['ld', 'lr']) await expect(view(page).getByTestId(`decision-row-runway-${id}`)).toContainText(text)
})

When('the pilot follows the missing landing roll', async ({ page }) => {
  await view(page).getByTestId('decision-row-runway-lr').getByRole('link').click()
})
