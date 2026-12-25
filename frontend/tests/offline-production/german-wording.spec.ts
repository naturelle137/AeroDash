import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { saveRunwayInputs } from '../runway-save'
import { msg } from '../fixtures/catalogue'

test.beforeEach(({ page }) => openAdvancedSections(page))

// Synthetic aerodromes, tables and corrections; they prove wiring only and are not POH data.
async function saveRunway(page: Page, icao: string, designator: string, heading: string) {
  const runway = page.getByRole('form', { name: 'Manual runway' })
  const fold = page.locator('details.runway-fold')
  if (!(await fold.evaluate((details: HTMLDetailsElement) => details.open))) await fold.locator('> summary').click()
  await runway.locator('details').evaluateAll((all) => all.forEach((details) => { (details as HTMLDetailsElement).open = true }))
  await runway.locator('#manual-runway-icao').fill(icao)
  await runway.locator('#manual-runway-designator').fill(designator)
  await runway.locator('#manual-runway-bearing').fill(heading)
  await runway.locator('#manual-runway-bearing-reference').selectOption('true')
  await runway.locator('#manual-runway-tora').fill('2000')
  await runway.locator('#manual-runway-lda').fill('1800')
  await runway.locator('#manual-runway-elevation').fill('100')
  await runway.locator('#manual-runway-slope').fill('0')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
  await expect(runway.getByText('Manual runway inputs saved on this device.')).toBeVisible()
}

async function prepare(page: Page) {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const rule = (reference: string) => ({ percent: -10, perUnits: 10, appliesTo: 'total', reference })
  const base = testPohAircraft()
  const profile = {
    ...base, registration: 'D-EBPN', icaoTypeDesignator: 'P208', status: 'draft', schemaVersion: 4,
    weighingReports: [{ ...base.weighingReports[0]!, bem: 500 }],
    loadPoints: [
      { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
      { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
    ],
    performanceCorrections: { takeoff: { headwind: rule('SYNTHETIC p. 1') }, landing: { headwind: rule('SYNTHETIC p. 2') } },
  }
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-german.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-EBPN', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-EBPN' }).first().getAttribute('value'))!)
  await page.getByRole('textbox', { name: 'Synthetic payload', exact: true }).fill('100')
  await page.getByRole('textbox', { name: 'Synthetic tank', exact: true }).fill('50')
  await page.getByRole('textbox', { name: 'Synthetic tank', exact: true }).blur()
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await fuel.getByLabel('Planning method').selectOption('duration')
  await fuel.locator('#fe-consumption').fill('20')
  await fuel.locator('#fe-trip').fill('60')
  await fuel.locator('#fe-reserve').fill('30')

  await saveRunway(page, 'LONG', '27', '270')
  await saveRunway(page, 'DEST', '05', '50')
  await saveRunway(page, 'ALTN', '09', '90')
  const flight = page.locator('#prep-card-flight')
  await flight.locator('#flight-departure').selectOption({ label: 'LONG runway 27' })
  await flight.locator('#flight-destination').selectOption({ label: 'DEST runway 05' })
  await flight.locator('#flight-alternate').selectOption({ label: 'ALTN runway 09' })
  await fuel.locator('#fe-alternate-time').fill('20')
  for (const prefix of ['', 'destination-', 'alternate-']) {
    await page.locator(`#weather-${prefix}qnh`).fill('1013')
    await page.locator(`#weather-${prefix}temperature`).fill('15')
  }
  await page.locator('#weather-alternate-wind-direction').fill('90')
  await page.locator('#weather-alternate-wind-speed').fill('5')
  await page.locator('#weather-alternate-wind-reference').selectOption('true')
  const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  for (const operation of ['takeoff', 'landing']) {
    await performance.locator(`#performance-${operation}-headwind`).fill('10')
    await performance.locator(`#performance-${operation}-slope`).fill('0')
  }
}

// English condition, wind, surface and fuel words the German answers must not contain, and machine dates.
const ENGLISH = /\b(dry|wet|head ?wind|tail ?wind|cross ?wind|surface|paved|grass|uphill|downhill|slope|trip|to spare|observed|aircraft profile|verified by)\b/i
// A stored timestamp as written by the machine; German shows no year-first date at all.
const MACHINE = { de: /\d{4}-\d\d-\d\d/, en: /\d{4}-\d\d-\d\dT\d/ }
// "Reserve" is the fuel reserve only: it never follows a quantity as the name of a surplus.
const SURPLUS_AS_RESERVE = /\d (kg|lb|m|ft|L|USG) Reserve/

async function reopen(page: Page, language: 'en' | 'de') {
  await prepare(page)
  // The draft is written after a short pause; the reload must restore the whole flight.
  await page.waitForTimeout(1500)
  await page.evaluate((value) => localStorage.setItem('aerodash.disclaimer.lang.v1', value), language)
  await page.reload()
  await expect(page.getByTestId('decision-block-alternate-landing').getByTestId('decision-row-alternate-landing-ld')).toHaveAttribute('data-state', 'ok')
}

async function shot(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(`${name}-${info.project.name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach(name, { path, contentType: 'image/png' })
}

/** Text of the pack without the legal disclaimer, which prints in both languages by design. */
const packText = (page: Page) => page.locator('.mb-print-sheet').evaluate((sheet: HTMLElement) => {
  const legal = [sheet.querySelector<HTMLElement>('[data-pdf-small]')!]
  legal.forEach((element) => { element.style.display = 'none' })
  const text = sheet.innerText
  legal.forEach((element) => { element.style.display = '' })
  return text
})

for (const language of ['de', 'en'] as const) {
  test(`a cross-country flight with alternate reads in ${language} with readable dates`, async ({ page }, info) => {
    test.setTimeout(180_000)
    await reopen(page, language)
    const stamp = language === 'de' ? /\d\d\.\d\d\.\d{4}, \d\d:\d\d UTC/ : /\d{4}-\d\d-\d\d \d\d:\d\d UTC/
    const surplus = language === 'de' ? '550,0 kg übrig' : '550.0 kg to spare'
    const main = page.locator('main')
    await expect(page.getByTestId('decision-view')).toContainText(surplus)
    await expect(main).toContainText(stamp)
    const screen = await main.innerText()
    expect(screen).not.toMatch(MACHINE[language])
    await page.getByTestId('decision-view').scrollIntoViewIfNeeded()
    await shot(page, info, `${language}-answers`)
    await page.getByRole('button', { name: msg(language, 'bp.open'), exact: true }).click()
    await expect(page.locator('.mb-print-sheet')).toContainText(surplus)
    const pack = await packText(page)
    expect(pack).toMatch(new RegExp(`${msg(language, 'bp.generated')} ${stamp.source}`))
    expect(pack).not.toMatch(MACHINE[language])
    await shot(page, info, `${language}-pack`)
    if (language === 'de') for (const text of [screen, pack]) {
      // Synthetic names typed by the test are not app wording.
      const worded = text.replaceAll('Synthetic wiring only', '')
      expect(worded.match(ENGLISH)?.[0] ?? null).toBeNull()
      expect(worded.match(SURPLUS_AS_RESERVE)?.[0] ?? null).toBeNull()
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
  })
}

for (const language of ['de', 'en'] as const) {
  test(`a retrieved METAR wind reads in ${language} before and after replacing the wind`, async ({ page }, info) => {
    test.setTimeout(180_000)
    // Synthetic report, observed ten minutes ago so it counts as current.
    const observed = new Date(Date.now() - 10 * 60_000)
    observed.setUTCSeconds(0, 0)
    const iso = observed.toISOString()
    const group = `${iso.slice(8, 10)}${iso.slice(11, 13)}${iso.slice(14, 16)}Z`
    await page.route('https://wxdecoder.com/api/wx/LONG', (route) => route.fulfill({ json: {
      metar: { raw: `LONG ${group} 27008KT 9999 FEW030 15/08 Q1013`, station: 'LONG', reportTime: iso, reportTimeKnown: true },
    } }))
    await reopen(page, language)
    const day = language === 'de' ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)},` : iso.slice(0, 10)
    const when = `${day} ${iso.slice(11, 16)} UTC`
    await page.locator('#weather-icao').fill('LONG')
    await page.locator('form').filter({ has: page.locator('#weather-icao') }).getByRole('button', { name: msg(language, 'wx.panel.checkMetar'), exact: true }).click()
    // Flight Prep names the observation once, on the Conditions card; the wind panel does not repeat it.
    const used = page.locator('#prep-card-weather p:visible').filter({ hasText: when })
    const check = async (name: string) => {
      await expect(used.first()).toBeVisible()
      const screen = await page.locator('main').innerText()
      expect(screen).not.toMatch(MACHINE[language])
      if (language === 'de') for (const line of await used.allInnerTexts()) expect(line.match(ENGLISH)?.[0] ?? null).toBeNull()
      await used.first().evaluate((element) => element.scrollIntoView({ block: 'center' }))
      await shot(page, info, `${language}-${name}`)
    }
    await check('metar-wind')
    await page.getByRole('button', { name: msg(language, 'wx.panel.replaceWindMetar').replace('{direction}', '270').replace('{speed}', '8').replace('{unit}', 'kt'), exact: true }).click()
    await check('replaced-wind')
  })
}
