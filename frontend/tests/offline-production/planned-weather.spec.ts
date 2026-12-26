import { expect, test, type Page } from '@playwright/test'
import { msg } from '../fixtures/catalogue'
import { saveRunwayInputs } from '../runway-save'

// Synthetic aerodromes and reports; no live weather service and no aircraft data involved.
const SHOTS = process.env.PLANNED_WEATHER_SHOTS
const AERODROMES = [['EDXA', '26'], ['EDXB', '05'], ['EDXC', '12'], ['EDXD', '30']] as const

async function saveRunway(page: Page, icao: string, designator: string, trueHeading?: string) {
  const fold = page.locator('details.runway-fold')
  if (!(await fold.evaluate((details: HTMLDetailsElement) => details.open))) await fold.locator('> summary').click()
  const runway = page.locator('form[aria-labelledby="manual-runway-heading"]')
  await runway.locator('details').evaluateAll((all) => all.forEach((details) => { (details as HTMLDetailsElement).open = true }))
  await runway.locator('#manual-runway-icao').fill(icao)
  await runway.locator('#manual-runway-designator').fill(designator)
  if (trueHeading) {
    await runway.locator('#manual-runway-bearing').fill(trueHeading)
    await runway.locator('#manual-runway-bearing-reference').selectOption('true')
  }
  await runway.locator('#manual-runway-tora').fill('800')
  await runway.locator('#manual-runway-lda').fill('700')
  await runway.locator('#manual-runway-elevation').fill('100')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
}

/** Today's date as the device writes it, `hours` after 12:00 UTC, for the planned time inputs. */
const localInput = (page: Page, iso: string) => page.evaluate((value) => {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}, iso)

const metar = (station: string) => ({ raw: `${station} 301150Z 17004KT CAVOK 12/08 Q1013`, station, reportTime: '2026-11-30T11:50:00Z', reportTimeKnown: true })
const taf = (station: string, forecast: string, to = '01T12') => ({
  raw: `TAF ${station} 301100Z 3012/${to === '01T12' ? '0112' : '3014'} ${forecast}`, station,
  issueTime: '2026-11-30T11:00:00Z', validFrom: '2026-11-30T12:00:00Z', validTo: to === '01T12' ? '2026-12-01T12:00:00Z' : '2026-11-30T14:00:00Z',
})
const REPORTS: Record<string, { metar: unknown; taf: unknown }> = {
  EDXA: { metar: metar('EDXA'), taf: taf('EDXA', '21005KT 9999 BKN020 TEMPO 3014/3018 27015G28KT') },
  EDXB: { metar: metar('EDXB'), taf: null },
  EDXC: { metar: metar('EDXC'), taf: taf('EDXC', '24006KT CAVOK', '30T14') },
  EDXD: { metar: metar('EDXD'), taf: null },
}

const card = (page: Page) => page.locator('#prep-card-weather')
const values = (page: Page, prefix: string) => Promise.all(['wind-direction', 'wind-speed', 'wind-gust', 'temperature', 'qnh']
  .map((field) => page.locator(`#${prefix}-${field}`).inputValue()))

for (const lang of ['en', 'de'] as const) {
  test(`weather proposals fit the planned time (${lang})`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'))
    await page.route('https://wxdecoder.com/api/wx/*', (route) => route.fulfill({ json: REPORTS[route.request().url().split('/').pop()!], headers: { 'access-control-allow-origin': '*' } }))
    await page.goto('/mass-balance')
    await page.getByTestId('disclaimer-gate-accept').click()
    for (const [icao, designator] of AERODROMES) await saveRunway(page, icao, designator, icao === 'EDXA' ? '260' : undefined)
    await page.locator('#flight-departure').selectOption({ label: 'EDXA runway 26' })
    await page.locator('#flight-destination').selectOption({ label: 'EDXB runway 05' })
    const alternate = page.locator('#flight-alternate')
    await alternate.selectOption((await alternate.locator('option').filter({ hasText: /EDXC \S+ 12/ }).getAttribute('value'))!)
    if (lang === 'de') {
      await page.evaluate(() => localStorage.setItem('aerodash.disclaimer.lang.v1', 'de'))
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    }
    await page.locator('#flight-datetime').fill(await localInput(page, '2026-11-30T15:00:00Z'))
    // No trip time is entered, so the pilot sets the arrival.
    await page.locator('#flight-arrival').fill(await localInput(page, '2026-11-30T16:00:00Z'))

    await card(page).getByRole('button', { name: msg(lang, 'wx.all.button'), exact: true }).click()
    const uses = card(page).getByRole('button', { name: msg(lang, 'wx.panel.use'), exact: true })
    await expect(uses).toHaveCount(3)
    const proposals = card(page).locator('.proposal')
    await expect(proposals.nth(0)).toContainText('(TEMPO')
    await expect(proposals.nth(0)).toContainText('270° / 15 kt')
    await expect(proposals.nth(0)).toContainText('210° / 5 kt')
    await expect(proposals.nth(1)).toContainText(msg(lang, 'wx.panel.tafNone').split('{station}')[0]!)
    await expect(proposals.nth(2)).toContainText(msg(lang, 'wx.panel.tafOutside').split('{station}')[1]!.split('{from}')[0]!)
    // The raw TAF opens from the retrieval the proposal came from.
    const raw = page.getByTestId('conditions-departure').locator('xpath=following-sibling::div[contains(@class,"weather-panel")][1]')
      .locator('details').filter({ hasText: 'TAF EDXA 301100Z' })
    await raw.locator('> summary').click()
    await expect(raw.getByText('TAF EDXA 301100Z', { exact: false })).toBeVisible()
    await raw.locator('> summary').click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const width = page.viewportSize()!.width
    const shot = async (name: string) => { if (SHOTS) await card(page).screenshot({ path: `${SHOTS}/${lang}-${width}-${name}.png`, animations: 'disabled' }) }
    await expect(proposals.nth(0)).toContainText(msg(lang, 'wx.panel.leastFavourable'))
    await shot('proposed')

    for (let index = 0; index < 3; index++) await uses.nth(index).click()
    expect(await values(page, 'weather')).toEqual(['270', '15', '28', '12', '1013'])
    expect(await values(page, 'weather-destination')).toEqual(['170', '4', '', '12', '1013'])
    await expect(card(page)).toContainText(msg(lang, 'wx.mark.notPlanned'))
    // The stronger wind is in the fields; runway 260° is calculated with the weaker headwind and the larger crosswind.
    const components = msg(lang, 'fpx.sum.windComponents').replace('{headwind}', lang === 'de' ? '3,2' : '3.2').replace('{crosswind}', lang === 'de' ? '4,9' : '4.9')
    await expect(page.locator('main')).toContainText(components)

    // Sources and marks of every aerodrome survive a reload; the report itself is not stored.
    await page.waitForTimeout(800)
    await page.reload()
    await expect(page.locator('#weather-destination-temperature')).toHaveValue('12')
    await expect(page.getByTestId('conditions-destination')).toContainText('METAR EDXB')
    await expect(page.getByTestId('conditions-destination')).toContainText(msg(lang, 'wx.mark.notPlanned'))

    // Another destination: what was taken from the former one goes, the typed value stays.
    await page.locator('#weather-destination-qnh').fill('1001')
    await page.locator('#flight-destination').selectOption({ label: lang === 'de' ? 'EDXD Piste 30' : 'EDXD runway 30' })
    expect(await values(page, 'weather-destination')).toEqual(['', '', '', '', '1001'])
    await expect(page.getByTestId('conditions-destination').getByRole('alert')).toContainText('EDXB')
    await expect(page.getByTestId('conditions-destination').getByRole('alert')).toContainText('EDXD')
    await shot('changed-destination')

    // The separate forecast tool takes station and time from the flight.
    const tools = page.getByTestId('more-tools')
    await tools.locator('> summary').click()
    const forecast = tools.locator('section.forecast')
    await forecast.locator('details').first().evaluate((details: HTMLDetailsElement) => { details.open = true })
    await expect(forecast).toContainText(msg(lang, 'wx.fc.flightStation').replace('{station}', 'EDXA'))
    await expect(forecast.getByLabel(msg(lang, 'wx.fc.location'), { exact: true })).toHaveCount(0)
    await expect(forecast.getByLabel(msg(lang, 'wx.fc.localTime'), { exact: true })).toHaveCount(0)
    if (SHOTS) await forecast.screenshot({ path: `${SHOTS}/${lang}-${width}-forecast-tool.png`, animations: 'disabled' })
  })
}
