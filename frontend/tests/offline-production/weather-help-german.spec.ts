import { expect, test } from '@playwright/test'
import { helpToggle, msg } from '../fixtures/catalogue'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

test.use({ locale: 'de-DE' })

test('weather help is German, keyboard operable and fits the viewport', async ({ page, context }, info) => {
  await openAdvancedSections(page)
  await page.route('https://wxdecoder.com/api/airports/kdfw/weather/forecast', route => route.fulfill({ json: { airportIdent: 'KDFW', freshness: { forecastFetchedAt: new Date().toISOString(), stale: false }, hourly: [{ time: '2099-06-01T12:00:00Z', tempF: 68, windDir: 'N', windSpeedKt: 10 }] } }))
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()
  const forecast = page.getByRole('region', { name: msg('de', 'wx.fc.aria') })
  await forecast.getByLabel(msg('de', 'wx.fc.location'), { exact: true }).fill('KDFW')
  await forecast.getByLabel(msg('de', 'wx.fc.utcLabel')).fill('2099-06-01T12:00')
  await forecast.getByRole('button', { name: msg('de', 'wx.fc.utcUse') }).click()
  await forecast.getByRole('button', { name: msg('de', 'wx.fc.retrieveUs') }).click()
  await expect(helpToggle(page, 'de', 'Quellen der US-Vorhersage')).toBeVisible()

  // Going offline drops a retrieved forecast, so its source help is checked first.
  for (const [name, content, shot] of [
    ['Quellen der US-Vorhersage', 'Quellen: NOAA/NWS', 'us-sources'],
    ['Wettereingaben', 'mit einer zugelassenen Quelle prüfen', 'inputs'],
    ['Eingefügtes METAR', 'den tatsächlichen Bahnzustand prüfen', 'pasted-metar'],
    ['Zeitbezogene Vorhersage', 'keine amtliche Vorhersage', 'forecast'],
    ['Selbst eingegebene Vorhersagewerte', 'nicht durch den Modell-Luftdruck', 'pilot-values'],
  ]) {
    const summary = helpToggle(page, 'de', name)
    const details = summary.locator('..')
    await summary.scrollIntoViewIfNeeded()
    const box = (await summary.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
    await summary.focus()
    await page.keyboard.press('Enter')
    await expect(details).toContainText(content!)
    await details.evaluate(element => element.scrollIntoView({ block: 'center' }))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (shot === 'inputs') {
      // An unfloated legend straddles the top border, which then crosses the opened help.
      const legend = (await page.locator('fieldset.inputs > legend').boundingBox())!
      const fieldset = (await page.locator('fieldset.inputs').boundingBox())!
      expect(legend.y).toBeGreaterThan(fieldset.y)
    }
    const path = info.outputPath(`${shot}-${info.project.name}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(`${shot}-${info.project.name}`, { path, contentType: 'image/png' })
    await page.keyboard.press('Space')
    await expect(details).not.toHaveAttribute('open', '')
    await context.setOffline(true)
  }
})
