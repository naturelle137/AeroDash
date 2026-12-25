import { expect, test, type Page } from '@playwright/test'
import { msg } from '../fixtures/catalogue'
import { saveRunwayInputs } from '../runway-save'

// Synthetic aerodromes; layout only, no aircraft or performance data involved.
const SHOTS = process.env.CONDITIONS_SHOTS
const PREFIXES = ['weather', 'weather-destination', 'weather-alternate']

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

async function prepare(page: Page) {
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  await accept.click()
  await saveRunway(page, 'EDXA', '26')
  await saveRunway(page, 'EDXB', '05')
  await saveRunway(page, 'EDXC', '12')
  await page.locator('#flight-departure').selectOption({ label: 'EDXA runway 26' })
  await page.locator('#flight-destination').selectOption({ label: 'EDXB runway 05' })
}

/** Height from the aerodrome heading down to the METAR/TAF action. */
const entryHeight = (page: Page, prefix: string) => page.locator(`#${prefix}-temperature`).evaluate((input) => {
  const panel = input.closest('.weather-panel')!
  const leg = panel.closest('.leg-conditions') ?? panel.parentElement!.querySelector('[data-testid="conditions-departure"]')!
  const action = panel.querySelector(':scope > fieldset + .advanced-section')!
  return Math.ceil(action.getBoundingClientRect().bottom - leg.querySelector('h3')!.getBoundingClientRect().top)
})

/** Pairs of controls in one panel that are closer than 8 px, and controls below 44 px. */
const touchFaults = (page: Page, prefix: string) => page.locator(`#${prefix}-temperature`).evaluate((input) => {
  const targets = [...input.closest('.weather-panel')!.querySelectorAll<HTMLElement>('input, select, button, summary, textarea')]
    .filter(el => el.checkVisibility() && el.getBoundingClientRect().height > 0)
    .map(el => ({ name: el.id || el.getAttribute('aria-label') || el.textContent!.trim(), box: el.getBoundingClientRect() }))
  const faults = targets.filter(t => t.box.height < 43.5 || t.box.width < 43.5).map(t => `small: ${t.name}`)
  targets.forEach((a, i) => targets.slice(i + 1).forEach((b) => {
    const gapX = Math.max(a.box.left - b.box.right, b.box.left - a.box.right)
    const gapY = Math.max(a.box.top - b.box.bottom, b.box.top - a.box.bottom)
    if (Math.max(gapX, gapY) < 7.5) faults.push(`close: ${a.name} / ${b.name}`)
  }))
  return faults
})

/** Words of the verify labels that wrap inside themselves, plus how many labels were checked. */
const verifyWords = (page: Page) => page.locator('#weather-temperature').evaluate((input) => {
  const labels = [...input.closest('.weather-panel')!.querySelectorAll('.verify label')]
  const broken = labels.flatMap(label => [...label.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
    .flatMap(node => [...node.textContent!.matchAll(/\S+/g)].filter((word) => {
      const range = document.createRange()
      range.setStart(node, word.index)
      range.setEnd(node, word.index + word[0].length)
      return range.getClientRects().length > 1
    }).map(word => word[0])))
  return { labels: labels.length, broken }
})

for (const lang of ['en', 'de'] as const) {
  test(`verify labels stay readable after a retrieved METAR (${lang})`, async ({ page }) => {
    await page.route('https://wxdecoder.com/api/wx/EDXA', async (route) => {
      const now = new Date()
      now.setUTCSeconds(0, 0)
      const stamp = now.toISOString().slice(8, 16).replace(/[T:]/g, '')
      await route.fulfill({ json: { metar: { raw: `EDXA ${stamp}Z 17004KT 9999 BKN020 10/08 Q1013`, station: 'EDXA', reportTime: now.toISOString(), reportTimeKnown: true } } })
    })
    await page.goto('/mass-balance')
    await page.getByTestId('disclaimer-gate-accept').click()
    if (lang === 'de') {
      await page.evaluate(() => localStorage.setItem('aerodash.disclaimer.lang.v1', 'de'))
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    }
    const panel = page.locator('.weather-panel').first()
    await panel.locator('summary', { hasText: msg(lang, 'wx.panel.retrieve') }).click()
    await panel.locator('#weather-icao').fill('EDXA')
    await panel.getByRole('button', { name: msg(lang, 'wx.panel.checkMetar'), exact: true }).click()
    const apply = panel.getByLabel(msg(lang, 'wx.panel.applyObservation')).getByRole('button')
    await expect(apply).toHaveCount(3)
    for (const button of await apply.all()) await button.click()

    await expect(panel.locator('.verify')).toHaveCount(4)
    expect(await verifyWords(page)).toEqual({ labels: 4, broken: [] })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (SHOTS) await panel.locator('fieldset').screenshot({ path: `${SHOTS}/${lang}-${page.viewportSize()!.width}-metar.png`, animations: 'disabled' })
  })

  test(`the conditions of one aerodrome fit one phone screen (${lang})`, async ({ page }, info) => {
    const width = page.viewportSize()!.width
    await prepare(page)
    if (lang === 'de') {
      await page.evaluate(() => localStorage.setItem('aerodash.disclaimer.lang.v1', 'de'))
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    }

    const measure = async (prefixes: string[]) => {
      for (const prefix of prefixes) {
        const height = await entryHeight(page, prefix)
        info.annotations.push({ type: 'height', description: `${lang} ${width} ${prefix}: ${height} px` })
        if (SHOTS && width === 390) await page.locator(`#${prefix}-temperature`).locator('xpath=ancestor::div[contains(@class,"weather-panel")]').screenshot({ path: `${SHOTS}/${lang}-${prefix}.png`, animations: 'disabled' })
        if (width === 390) expect.soft(height, `${prefix} height`).toBeLessThanOrEqual(640)
        expect(await touchFaults(page, prefix), `${prefix} touch targets`).toEqual([])
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await expect(page.getByText(msg(lang, 'wx.panel.notOfficial'))).toHaveCount(1)
      // No select or unit button cuts off its text.
      expect(await page.locator('#prep-card-weather :is(select, .unit-choice__button)').evaluateAll(all => all
        .filter(el => {
          const probe = document.createElement('span')
          probe.textContent = el instanceof HTMLSelectElement ? el.selectedOptions[0]!.text : el.textContent
          probe.style.cssText = `position:absolute;white-space:nowrap;font:${getComputedStyle(el).font}`
          document.body.append(probe)
          const cut = probe.offsetWidth > el.clientWidth - 16
          probe.remove()
          return cut
        }).map(el => el.id || el.textContent))).toEqual([])
    }

    await measure(PREFIXES.slice(0, 2))
    const alternate = page.locator('#flight-alternate')
    await alternate.selectOption((await alternate.locator('option').filter({ hasText: /EDXC \S+ 12/ }).getAttribute('value'))!)
    await measure(PREFIXES)
    // Every heading keeps its help on the heading row.
    for (const legend of await page.locator('.weather-panel legend').all()) {
      const text = (await legend.locator('.heading-text').boundingBox())!
      const toggle = (await legend.locator('summary').boundingBox())!
      expect(toggle.y).toBeLessThan(text.y + text.height)
    }

    if (SHOTS) {
      const card = page.locator('#prep-card-weather')
      await card.screenshot({ path: `${SHOTS}/${lang}-${width}.png`, animations: 'disabled' })
    }

    // Messages and help stay at their input.
    await page.locator('#weather-wind-direction').fill('400')
    const input = (await page.locator('#weather-wind-direction').boundingBox())!
    const message = (await page.locator('#weather-wind-direction-check').boundingBox())!
    expect(message.y).toBeGreaterThanOrEqual(input.y + input.height)
    expect(message.y - (input.y + input.height)).toBeLessThan(80)
    const help = page.locator('.weather-panel').first().locator(`summary[aria-label="${msg(lang, 'perf.help.aria').replace('{label}', 'QNH')}"]`)
    const qnh = (await page.locator('#weather-qnh').boundingBox())!
    const toggle = (await help.boundingBox())!
    expect(Math.abs(toggle.y - qnh.y)).toBeLessThan(5)
    await help.click()
    await expect(help.locator('xpath=../p')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (SHOTS) await page.locator('.weather-panel').first().screenshot({ path: `${SHOTS}/${lang}-${width}-error-help.png`, animations: 'disabled' })
  })
}
