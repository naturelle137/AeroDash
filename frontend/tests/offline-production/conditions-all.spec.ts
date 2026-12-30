import { expect, test, type Page } from '@playwright/test'
import { msg } from '../fixtures/catalogue'
import { saveRunwayInputs } from '../runway-save'

// Synthetic aerodromes and reports; no live weather service and no aircraft data involved.
const SHOTS = process.env.CONDITIONS_ALL_SHOTS
const AERODROMES = [['EDXA', '26'], ['EDXB', '05'], ['EDXC', '12']] as const

async function saveRunway(page: Page, icao: string, designator: string) {
  const fold = page.locator('details.runway-fold')
  if (!(await fold.evaluate((details: HTMLDetailsElement) => details.open))) await fold.locator('> summary').click()
  const runway = page.getByRole('form', { name: 'Manual runway' })
  await runway.locator('details').evaluateAll((all) => all.forEach((details) => { (details as HTMLDetailsElement).open = true }))
  await runway.locator('#manual-runway-icao').fill(icao)
  await runway.locator('#manual-runway-designator').fill(designator)
  await runway.locator('#manual-runway-bearing').fill(String(Number(designator) * 10))
  await runway.locator('#manual-runway-bearing-reference').selectOption('true')
  await runway.locator('#manual-runway-tora').fill('800')
  await runway.locator('#manual-runway-lda').fill('700')
  await runway.locator('#manual-runway-elevation').fill('100')
  await runway.locator('#manual-runway-slope').fill('0')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await saveRunwayInputs(runway)
  await expect(runway.getByText('Manual runway inputs saved on this device.')).toBeVisible()
}

/** A cross-country flight with alternate. */
async function prepare(page: Page, lang: 'en' | 'de') {
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()
  for (const [icao, designator] of AERODROMES) await saveRunway(page, icao, designator)
  await page.locator('#flight-departure').selectOption({ label: 'EDXA runway 26' })
  await page.locator('#flight-destination').selectOption({ label: 'EDXB runway 05' })
  const alternate = page.locator('#flight-alternate')
  await alternate.selectOption((await alternate.locator('option').filter({ hasText: /EDXC \S+ 12/ }).getAttribute('value'))!)
  if (lang === 'de') {
    await page.evaluate(() => localStorage.setItem('aerodash.disclaimer.lang.v1', 'de'))
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  }
}

/** Answers per station: a report body without station and time, `null` for no report, `'error'` for a service failure. */
async function serve(page: Page, answers: Record<string, string | null>) {
  const requested: string[] = []
  await page.route('https://wxdecoder.com/api/wx/*', async (route) => {
    const station = route.request().url().split('/').pop()!
    requested.push(station)
    const body = answers[station]
    if (body === 'error') return route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' } })
    const now = new Date()
    now.setUTCSeconds(0, 0)
    const stamp = now.toISOString().slice(8, 16).replace(/[T:]/g, '')
    const metar = body ? { raw: `${station} ${stamp}Z ${body}`, station, reportTime: now.toISOString(), reportTimeKnown: true } : null
    return route.fulfill({ json: { metar }, headers: { 'access-control-allow-origin': '*' } })
  })
  return requested
}

const card = (page: Page) => page.locator('#prep-card-weather')
const values = (page: Page, prefix: string) => Promise.all(['wind-direction', 'wind-speed', 'temperature', 'qnh']
  .map((field) => page.locator(`#${prefix}-${field}`).inputValue()))

for (const lang of ['en', 'de'] as const) {
  test(`four taps fill the conditions of a flight with alternate (${lang})`, async ({ page }) => {
    const requested = await serve(page, { EDXA: '26008KT 9999 BKN020 12/08 Q1013', EDXB: '07012G22KT CAVOK 14/07 Q1015', EDXC: '12004KT CAVOK 11/06' })
    await prepare(page, lang)
    const width = page.viewportSize()!.width
    const shot = async (name: string) => {
      if (SHOTS) await card(page).screenshot({ path: `${SHOTS}/${lang}-${width}-${name}.png`, animations: 'disabled' })
    }
    await page.locator('#weather-destination-temperature').fill('9')
    await page.waitForTimeout(500)
    expect(requested).toEqual([])

    const all = card(page).getByRole('button', { name: msg(lang, 'wx.all.button'), exact: true })
    const box = (await all.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(44)
    const heading = (await page.getByTestId('conditions-departure').locator('h3').boundingBox())!
    expect(heading.y - (box.y + box.height)).toBeGreaterThanOrEqual(8)
    await all.click() // tap 1
    const uses = card(page).getByRole('button', { name: msg(lang, 'wx.panel.use'), exact: true })
    await expect(uses).toHaveCount(3)
    expect([...requested].sort()).toEqual(['EDXA', 'EDXB', 'EDXC'])
    for (const prefix of ['weather', 'weather-alternate']) expect(await values(page, prefix)).toEqual(['', '', '', ''])
    const lines = card(page).getByTestId('weather-proposal')
    await expect(lines).toHaveText([/260° \/ 8 kt · 12 °C · QNH 1013 hPa · METAR EDXA/, /070° \/ 12 kt|70° \/ 12 kt/, /EDXC/])
    await expect(card(page)).toContainText(msg(lang, 'wx.panel.replacesTyped').replace('{values}', `${msg(lang, 'wx.vfield.temperature')} 9 °C`))
    await expect(card(page)).toContainText(msg(lang, 'wx.panel.leftOpen').replace('{fields}', 'QNH'))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await shot('proposed')

    for (let index = 0; index < 3; index++) {
      const use = (await uses.nth(index).boundingBox())!
      expect(Math.min(use.width, use.height)).toBeGreaterThanOrEqual(44)
      await uses.nth(index).click() // taps 2 to 4
    }
    expect(await values(page, 'weather')).toEqual(['260', '8', '12', '1013'])
    expect(await values(page, 'weather-destination')).toEqual(['70', '12', '14', '1015'])
    expect(await values(page, 'weather-alternate')).toEqual(['120', '4', '11', ''])
    await shot('used')
  })

  test(`each aerodrome states its own failure and the others still work (${lang})`, async ({ page, context }) => {
    await serve(page, { EDXA: '26008KT CAVOK 12/08 Q1013', EDXB: null, EDXC: 'error' })
    await prepare(page, lang)
    const all = card(page).getByRole('button', { name: msg(lang, 'wx.all.button'), exact: true })
    await all.click()
    await expect(page.getByTestId('conditions-destination').getByRole('status').first()).toHaveText(msg(lang, 'wx.panel.none'))
    await expect(page.getByTestId('conditions-alternate').getByRole('status').first()).toHaveText(msg(lang, 'wx.panel.failed'))
    await expect(card(page).getByRole('button', { name: msg(lang, 'wx.panel.use'), exact: true })).toHaveCount(1)
    await page.locator('#weather-alternate-temperature').fill('7')
    expect((await values(page, 'weather-alternate'))[2]).toBe('7')
    if (SHOTS) await card(page).screenshot({ path: `${SHOTS}/${lang}-${page.viewportSize()!.width}-failures.png`, animations: 'disabled' })

    await context.setOffline(true)
    await expect(all).toBeDisabled()
    await expect(card(page).getByText(msg(lang, 'wx.panel.offline'))).toHaveCount(3)
  })
}

for (const lang of ['en', 'de'] as const) {
  test(`an unreadable wind group is shown as not taken over, never as missing (${lang})`, async ({ page }) => {
    await serve(page, { EDXA: '21004KT 160V400 CAVOK 12/08 Q1013', EDXB: 'VRB00KT CAVOK 14/07 Q1015', EDXC: 'CAVOK 11/06 Q1014' })
    await prepare(page, lang)
    await card(page).getByRole('button', { name: msg(lang, 'wx.all.button'), exact: true }).click()
    await expect(card(page).getByRole('button', { name: msg(lang, 'wx.panel.use'), exact: true })).toHaveCount(3)
    const wind = msg(lang, 'wx.src.wind')
    // One proposal per aerodrome, in flight order.
    const proposals = card(page).locator('.proposal')
    const notTaken = (group: string) => msg(lang, 'wx.panel.notTaken').replace('{fields}', `${wind} (${group})`)
    const absent = msg(lang, 'wx.panel.leftOpen')
    for (const [index, group] of ['21004KT 160V400', 'VRB00KT'].entries()) {
      await expect(proposals.nth(index)).toContainText(notTaken(group))
      await expect(proposals.nth(index)).not.toContainText(absent.split(':')[0]!)
    }
    await expect(proposals.nth(2)).toContainText(absent.replace('{fields}', wind))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (SHOTS) await card(page).screenshot({ path: `${SHOTS}/${lang}-${page.viewportSize()!.width}-variable-wind.png`, animations: 'disabled' })
  })
}
