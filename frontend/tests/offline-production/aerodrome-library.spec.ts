import { expect, test, type Page } from '@playwright/test'
import { saveRunwayInputs } from '../runway-save'

// Synthetic aerodromes; not published declarations.
const LIBRARY_KEY = 'aerodash.performance.recent-airports.v1'
const RECORD_VERSION = 8
const LANGUAGE_KEY = 'aerodash.disclaimer.lang.v1'

async function inGerman(page: Page) {
  await page.evaluate((key) => localStorage.setItem(key, 'de'), LANGUAGE_KEY)
  await page.reload()
}

async function saveRunway(page: Page, icao: string, designator: string) {
  const runway = page.getByRole('form', { name: 'Manual runway' })
  const fold = page.locator('details.runway-fold')
  if (!(await fold.evaluate((details: HTMLDetailsElement) => details.open))) await fold.locator('> summary').click()
  await runway.locator('details').evaluateAll((all) => all.forEach((details) => { (details as HTMLDetailsElement).open = true }))
  await runway.locator('#manual-runway-icao').fill(icao)
  await runway.locator('#manual-runway-designator').fill(designator)
  await runway.locator('#manual-runway-tora').fill('900')
  await runway.locator('#manual-runway-lda').fill('800')
  await runway.locator('#manual-runway-elevation').fill('200')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
  await expect(page.locator('#flight-departure')).toHaveValue(`${icao.toLowerCase()}|${designator}`)
}

const optionTexts = (page: Page, select: string) => page.locator(`${select} option`).evaluateAll((all) => all.slice(1).map((option) => option.textContent!.trim()))
const noPageOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
const shot = (page: Page, path: string) => page.locator('#prep-card-flight').screenshot({ path, animations: 'disabled', style: '* { position: static !important }' })

test.beforeEach(async ({ page }) => {
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()
})

test('a sixth aerodrome keeps the first, which stays the destination after a reload', async ({ page }, info) => {
  await saveRunway(page, 'EDXA', '09')
  for (const icao of ['EDXB', 'EDXC', 'EDXD', 'EDXE']) await saveRunway(page, icao, '09')
  await page.locator('#flight-destination').selectOption({ label: 'EDXA runway 09' })
  // The destination counts as used: it follows the departure in the list.
  expect((await optionTexts(page, '#flight-destination')).slice(0, 3)).toEqual(['EDXE runway 09', 'EDXA runway 09', 'EDXD runway 09'])

  await saveRunway(page, 'EDXF', '09')
  await expect(page.locator('#flight-destination')).toHaveValue('edxa|09')
  await page.reload()
  await expect(page.locator('#flight-departure')).toHaveValue('edxf|09')
  await expect(page.locator('#flight-destination')).toHaveValue('edxa|09')
  await expect(page.getByTestId('flight-leg-destination')).toContainText('Pressure altitude at EDXA runway 09')
  expect(await optionTexts(page, '#flight-destination')).toEqual(['EDXF', 'EDXA', 'EDXE', 'EDXD', 'EDXC', 'EDXB'].map((icao) => `${icao} runway 09`))
  expect(await noPageOverflow(page)).toBe(true)
  await shot(page, info.outputPath(`six-en-${info.project.name}.png`))
  await inGerman(page)
  await expect(page.locator('#flight-destination')).toHaveValue('edxa|09')
  await shot(page, info.outputPath(`six-de-${info.project.name}.png`))
})

test('a stored library of 30 aerodromes loads whole and the selects stay usable', async ({ page }, info) => {
  const names = Array.from({ length: 30 }, (_, index) => `ED${index < 26 ? 'Y' : 'Z'}${String.fromCharCode(65 + (index % 26))}`)
  const records = names.flatMap((icao, index) => (index % 5 === 0 ? ['09', '27'] : ['09']).map((designator) => ({
    schemaVersion: RECORD_VERSION,
    savedAt: '2026-01-01T00:00:00.000Z',
    runway: { aerodrome: icao, icao, designator, tora: { value: 900, unit: 'm' }, lda: { value: 800, unit: 'm' }, fieldElevation: { value: 200, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' } },
  })))
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [LIBRARY_KEY, JSON.stringify(records)])
  await page.reload()

  const destination = page.locator('#flight-destination')
  await expect(destination.locator('optgroup')).toHaveCount(30)
  await expect(destination.locator('option')).toHaveCount(records.length + 1)
  // Loading alone rewrites nothing.
  expect(await page.evaluate((key) => localStorage.getItem(key), LIBRARY_KEY)).toBe(JSON.stringify(records))
  await destination.selectOption({ label: `${names[29]} runway 09` })
  await page.locator('#flight-alternate').selectOption({ label: `${names[20]} runway 27` })
  expect((await optionTexts(page, '#flight-destination')).slice(0, 4)).toEqual([`${names[20]} runway 09`, `${names[20]} runway 27`, `${names[29]} runway 09`, `${names[0]} runway 09`])
  await page.reload()
  await expect(destination).toHaveValue(`${names[29]!.toLowerCase()}|09`)
  await expect(page.locator('#flight-alternate')).toHaveValue(`${names[20]!.toLowerCase()}|27`)
  const box = (await destination.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  expect(box.height).toBeGreaterThanOrEqual(44)
  await page.locator('details.runway-fold > summary').click()
  await expect(page.locator('details.runway-fold summary', { hasText: 'Aerodrome library (30)' })).toBeVisible()
  expect(await noPageOverflow(page)).toBe(true)
  await shot(page, info.outputPath(`thirty-en-${info.project.name}.png`))
  await inGerman(page)
  await page.locator('details.runway-fold > summary').click()
  await expect(page.locator('details.runway-fold summary', { hasText: 'Flugplatzbibliothek (30)' })).toBeVisible()
  await shot(page, info.outputPath(`thirty-de-${info.project.name}.png`))
})

test('a full browser storage is reported and leaves the library intact', async ({ page }, info) => {
  await saveRunway(page, 'EDXA', '09')
  await saveRunway(page, 'EDXB', '09')
  const stored = await page.evaluate((key) => localStorage.getItem(key), LIBRARY_KEY)
  await page.addInitScript((key) => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name: string, value: string) {
      if (name === key) throw new DOMException('full', 'QuotaExceededError')
      write.call(this, name, value)
    }
  }, LIBRARY_KEY)
  for (const [locale, message] of [['en', 'The runway could not be saved to the library. Browser storage may be full; saved aerodromes are unchanged.'], ['de', 'Die Bahn konnte nicht in der Bibliothek gespeichert werden. Der Browserspeicher ist möglicherweise voll; gespeicherte Flugplätze bleiben unverändert.']] as const) {
    await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [LANGUAGE_KEY, locale])
    await page.reload()
    await page.getByTestId('flight-new-destination').click()
    const runway = page.locator('#prep-card-flight form.manual-runway, #prep-card-flight .manual-runway').first()
    await runway.locator('details').evaluateAll((all) => all.forEach((details) => { (details as HTMLDetailsElement).open = true }))
    await runway.locator('#manual-runway-icao').fill('EDXC')
    await runway.locator('#manual-runway-designator').fill('09')
    await runway.locator('#manual-runway-tora').fill('900')
    await runway.locator('#manual-runway-lda').fill('800')
    await runway.locator('#manual-runway-elevation').fill('200')
    await runway.locator('#manual-runway-surface-type').selectOption('paved')
    await runway.locator('#manual-runway-surface-condition').selectOption('dry')
    await expect(runway.getByText(message)).toBeVisible()
    expect(await page.evaluate((key) => localStorage.getItem(key), LIBRARY_KEY)).toBe(stored)
    expect(await noPageOverflow(page)).toBe(true)
    await runway.getByText(message).scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`full-${locale}-${info.project.name}.png`), animations: 'disabled' })
  }
})
