import { expect, test, type Page } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { saveRunwayInputs } from '../runway-save'

// Synthetic aircraft and aerodromes; wiring only, not published declarations or POH values.
const INPUT_BUDGET = 25

async function saveRunway(page: Page, icao: string, designator: string, elevation: string, heading: string, tora: string, lda: string) {
  const runway = page.getByRole('form', { name: 'Manual runway' })
  const fold = page.locator('details.runway-fold')
  if (!(await fold.evaluate((details: HTMLDetailsElement) => details.open))) await fold.locator('> summary').click()
  await runway.locator('details').evaluateAll((all) => all.forEach((details) => { (details as HTMLDetailsElement).open = true }))
  await runway.locator('#manual-runway-icao').fill(icao)
  await runway.locator('#manual-runway-designator').fill(designator)
  await runway.locator('#manual-runway-bearing').fill(heading)
  await runway.locator('#manual-runway-tora').fill(tora)
  await runway.locator('#manual-runway-lda').fill(lda)
  await runway.locator('#manual-runway-elevation').fill(elevation)
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
  await expect(runway.getByText('Manual runway inputs saved on this device.')).toBeVisible()
}

/** Visible controls of the main flow, with More tools closed. */
const visibleInputs = (page: Page) => page.evaluate(() => {
  const shown = (el: Element) => (el as HTMLElement).checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0
  return [...document.querySelectorAll('main input, main select, main textarea')]
    .filter((el) => !(el instanceof HTMLInputElement && ['hidden', 'file'].includes(el.type)) && shown(el))
    .map((el) => `${el.id || el.getAttribute('name') || el.getAttribute('aria-label') || el.tagName}|${el.labels?.[0]?.textContent?.trim().slice(0, 40) ?? ''}`)
})

test('Flight Prep follows the pilot order and asks each value once per aerodrome', async ({ page }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = { ...testPohAircraft(), registration: 'D-EBPN', icaoTypeDesignator: 'P208' }
  profile.weighingReports[0]!.bem = 500
  profile.certificationCategories[0]!.mtom = 650
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-order.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-EBPN', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')

  // Saved aerodromes first, then the flight, as a pilot with a populated library would find it.
  await saveRunway(page, 'LONG', '27', '100', '270', '2000', '1800')
  await saveRunway(page, 'SHRT', '09', '1500', '90', '900', '700')
  // A later session: the library is saved, the form is empty and closed.
  await page.reload()
  await page.getByTestId('disclaimer-gate-accept').click({ timeout: 2000 }).catch(() => undefined)
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-EBPN' }).first().getAttribute('value'))!)
  await page.getByRole('textbox', { name: 'Synthetic payload', exact: true }).fill('100')
  await page.getByRole('textbox', { name: 'Synthetic tank', exact: true }).fill('50')
  await page.getByRole('textbox', { name: 'Synthetic tank', exact: true }).blur()
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await fuel.getByLabel('Planning method').selectOption('direct')
  await fuel.getByLabel('Trip Fuel (kg)').fill('20')
  const flight = page.locator('#prep-card-flight')
  await flight.locator('#flight-departure').selectOption({ label: 'LONG runway 27' })
  await flight.getByLabel('Local flight: destination is the departure aerodrome').uncheck()
  await flight.locator('#flight-destination').selectOption({ label: 'SHRT runway 09' })
  await page.locator('#weather-qnh').fill('1013')
  await page.locator('#weather-temperature').fill('15')
  await page.locator('#weather-wind-direction').fill('270')
  await page.locator('#weather-wind-speed').fill('8')
  await page.locator('#weather-destination-qnh').fill('1003')
  await page.locator('#weather-destination-temperature').fill('18')
  await page.locator('#weather-destination-wind-direction').fill('90')
  await page.locator('#weather-destination-wind-speed').fill('6')

  // Section order and links.
  const order = ['Flight', 'Aircraft', 'Load', 'Fuel & Endurance', 'Conditions', 'Takeoff & landing', 'Summary']
  const titles = await page.locator('main .prep-card__title').allTextContents()
  expect(titles.map((title) => title.trim())).toEqual(order)
  const links = page.getByRole('navigation', { name: 'Flight Prep sections' }).getByRole('link')
  await expect(links).toHaveText(order)
  for (const [index, name] of order.entries()) {
    // Phones show the links only to the keyboard.
    if (page.viewportSize()!.width < 768) await links.nth(index).press('Enter')
    else await links.nth(index).click()
    await expect(page.locator('main .prep-card').nth(index)).toBeInViewport()
    expect(page.url()).toContain(`#${await links.nth(index).getAttribute('href').then((href) => href!.slice(1))}`)
    await expect(page.locator('main .prep-card__title').nth(index)).toHaveText(name)
  }

  // No separate manual runway or wind section after Takeoff & landing; the Summary is the decision view.
  const summary = page.locator('#prep-card-summary')
  await expect(summary.getByTestId('decision-view')).toBeVisible()
  await expect(summary).not.toContainText(/safe for flight|overall status/i)
  expect(await page.locator('main .prep-card').evaluateAll((cards) => cards.map((card) => card.id))).toEqual(
    ['prep-card-flight', 'prep-card-aircraft', 'prep-card-mb', 'prep-card-fuel', 'prep-card-weather', 'prep-card-performance', 'prep-card-summary'])
  await expect(page.locator('#prep-card-performance').getByRole('form', { name: 'Manual runway' })).toHaveCount(0)
  const fold = flight.locator('details.runway-fold')
  await expect(fold).toHaveCount(1)
  await expect(fold).toHaveJSProperty('open', false)

  // One input per physical value and aerodrome: weather values once per leg, runway values in the one saved-runway form.
  const withRunwayForm = (() => fold.locator('> summary').click().then(() => visibleInputs(page)))
  const opened = await withRunwayForm()
  const count = (inputs: string[], pattern: RegExp) => inputs.filter((entry) => pattern.test(entry.split('|')[0]!)).length
  for (const [pattern, expected] of [[/qnh$/i, 2], [/temperature$/i, 2], [/wind-direction$/i, 2], [/wind-speed$/i, 2], [/elevation$/i, 1], [/tora$/i, 1], [/lda$/i, 1]] as const) {
    expect(count(opened, pattern), `${pattern}\n${opened.join('\n')}`).toBe(expected)
  }
  await fold.locator('> summary').click()
  await expect(fold).toHaveJSProperty('open', false)
  const inputs = await visibleInputs(page)

  // Input budget for the main flow with More tools closed.
  await expect(page.getByTestId('more-tools')).toHaveJSProperty('open', false)
  // Unit pickers belong to the value they qualify; each radio group is one input.
  const budgeted = inputs.filter((entry) => !/unit/i.test(entry))
  const radioGroups = budgeted.filter((entry) => entry.startsWith('pa-method|')).length
  const total = budgeted.length - Math.max(radioGroups - 1, 0)
  expect(total, budgeted.join('\n')).toBeLessThanOrEqual(INPUT_BUDGET)
  await info.attach('main-flow-inputs', { body: JSON.stringify({ width: page.viewportSize()!.width, visibleInputs: total }), contentType: 'application/json' })

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(overflow).toBe(false)
  for (const id of ['prep-card-flight', 'prep-card-weather', 'prep-card-summary']) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded()
    const path = info.outputPath(`${id}-${info.project.name}.png`)
    await page.locator(`#${id}`).screenshot({ path, animations: 'disabled' })
    await info.attach(id, { path, contentType: 'image/png' })
  }
})
