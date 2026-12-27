import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { readFile } from 'node:fs/promises'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { msg } from '../fixtures/catalogue'

test.beforeEach(({ page }) => openAdvancedSections(page))

test('exports current inputs locally online and cached offline', async ({ page, context }, info) => {
  await page.clock.setFixedTime(new Date(2026, 7, 1, 12))
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const profile = testPohAircraft()
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  // The import seals and stores asynchronously; navigate only once the profile is listed.
  await expect(page.locator('.profile-item').filter({ hasText: 'D-TEST' })).toBeVisible()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
  const ack = page.getByRole('button', { name: /continue/i })
  if (await ack.isVisible()) await ack.click()
  const performance = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  await performance.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await performance.getByLabel('Pressure altitude', { exact: true }).fill('1234')
  await performance.getByLabel('Temperature (°C)', { exact: true }).fill('12')
  const runwayIn = (locale: 'en' | 'de') => page.getByRole('form', { name: msg(locale, 'apt.title'), exact: true })
  let runway = runwayIn('en')
  let lang: 'en' | 'de' = 'en'
  await runway.getByLabel('ICAO location indicator', { exact: true }).fill('EDXX')
  await runway.locator('#manual-runway-designator').fill('09')
  await runway.locator('#manual-runway-tora').fill('1000')
  await runway.locator('#manual-runway-lda').fill('900')
  await runway.locator('#manual-runway-elevation').fill('100')
  await runway.locator('#manual-runway-surface-type').selectOption('paved')
  await runway.locator('#manual-runway-surface-condition').selectOption('dry')
  await runway.locator('#runway-effective').fill('2026-07-01')
  await runway.locator('#runway-expiry').fill('2026-07-31')
  await runway.locator('#runway-assessment-date').fill('2026-07-01')
  const save = runway.getByRole('button', { name: msg(lang, 'apt.save'), exact: true })
  if (await save.count()) await save.click()
  else await expect(runway.getByLabel(msg(lang, 'apt.sum.label'))).toBeVisible({ timeout: 10_000 })
  for (const offline of [false, true]) {
    await context.setOffline(offline)
    if (offline) {
      await page.addInitScript(() => Object.defineProperty(navigator, 'language', { get: () => 'de-DE' }))
      await page.reload()
      lang = 'de'
      runway = runwayIn(lang)
      await runway.locator('#runway-assessment-date').fill('2026-07-01')
    }
    await runway.locator('#manual-runway-lda').fill('')
    const button = page.getByTestId('flight-prep-export')
    await runway.getByRole('region', { name: msg(lang, 'apt.dateCheck.title') }).scrollIntoViewIfNeeded()
    const path = info.outputPath(`flight-prep-json-${offline ? 'offline' : 'online'}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(`flight-prep-json-${offline ? 'offline' : 'online'}`, { path, contentType: 'image/png' })
    await button.click()
    const gate = page.getByTestId('export-gate')
    const help = gate.getByRole('button', { name: offline ? 'Nicht verifizierte Daten info' : 'Unverified data info' })
    await expect(gate.getByRole('button', { name: msg(lang, 'notif.export.gateCancel'), exact: true })).toBeFocused()
    await help.click()
    await expect(gate.getByRole('note')).toContainText(offline ? 'die Einträge bleiben unverifiziert' : 'entries stay unverified')
    const box = await help.boundingBox()
    expect(box!.width).toBeGreaterThanOrEqual(44)
    expect(box!.height).toBeGreaterThanOrEqual(44)
    expect(await gate.evaluate(element => {
      const bounds = element.getBoundingClientRect()
      return bounds.left >= 0 && bounds.right <= innerWidth && element.scrollWidth <= element.clientWidth
    })).toBe(true)
    const boxes = await gate.locator('button:visible, [role=note]:visible').evaluateAll(elements => elements.map(element => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x, y, width, height }
    }))
    for (let i = 0; i < boxes.length; i++) for (const other of boxes.slice(i + 1)) {
      const b = boxes[i]!
      expect(b.x + b.width <= other.x || other.x + other.width <= b.x || b.y + b.height <= other.y || other.y + other.height <= b.y).toBe(true)
    }
    if (!offline && ['chromium-390', 'chromium-1440'].includes(info.project.name)) {
      const viewport = page.viewportSize()!
      await page.setViewportSize({ width: viewport.width, height: 1600 })
      for (const theme of ['light', 'dark']) {
        await page.evaluate(value => { document.documentElement.dataset.theme = value }, theme)
        await gate.screenshot({ path: `../docs/pr-artifacts/agent-9121/${info.project.name}-${theme}.png`, animations: 'disabled' })
      }
      await page.setViewportSize(viewport)
    }
    await page.keyboard.press('Escape')
    await expect(gate.getByRole('note')).toBeHidden()
    await expect(gate).toBeVisible()
    const [download] = await Promise.all([page.waitForEvent('download'), gate.getByRole('button', { name: msg(lang, 'notif.export.gateAcknowledge') }).click()])
    const data = JSON.parse(await readFile((await download.path())!, 'utf8'))
    expect(data).toMatchObject({ format: 'aerodash-flight-preparation', version: 1, runway: { draft: { icao: 'EDXX', designator: '09', lda: '', toda: '' }, saved: null, assessmentDate: '2026-07-01', deviceDate: '2026-08-01', automaticDate: false, dateCheck: { selected: 'unknown', device: 'unknown', draft: { selected: 'within-declared-dates', device: 'expired' } } }, units: { pressureAltitudeDirect: 'ft unless entries.performance.pressureAltitude.directUnit is m' } })
    expect(data.runway.dateCheck.intervals).toEqual({ selected: { effect: null, expiry: null }, device: { effect: null, expiry: null }, draft: { selected: { effect: 0, expiry: 30 }, device: { effect: -31, expiry: -1 } } })
    if (!offline) expect(data).toMatchObject({ aircraft: { registration: 'D-TEST' }, entries: { performance: { temperature: '12', pressureAltitude: { direct: '1234' } } } })
    expect(data.notice).toContain('Unverified')
  }
})
