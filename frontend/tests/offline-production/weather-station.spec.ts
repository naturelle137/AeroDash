import { expect, test } from '@playwright/test'
import { msg } from '../fixtures/catalogue'
import { testPohAircraft } from '../fixtures/poh-aircraft'

// Synthetic strip, station and report; no live weather service and no aircraft data involved.
const RUNWAY = { schemaVersion: 8, savedAt: '2026-03-01T00:00:00.000Z', runway: { aerodrome: 'Testwiese', airportName: 'Testwiese', designator: '27', tora: { value: 700, unit: 'm' }, lda: { value: 650, unit: 'm' }, fieldElevation: { value: 900, unit: 'ft' }, surface: { type: 'grass', condition: 'dry-short-grass' } } }

for (const lang of ['en', 'de'] as const) {
  test(`a strip without report asks once for a station, names it and keeps it (${lang})`, async ({ page }) => {
    const requested: string[] = []
    await page.route('https://wxdecoder.com/api/wx/*', (route) => {
      const station = route.request().url().split('/').pop()!
      requested.push(station)
      const headers = { 'access-control-allow-origin': '*' }
      // As the service answers for a station it has no weather for.
      if (station !== 'ZZZM') return route.fulfill({ status: 404, json: { error: `${station}: no weather` }, headers })
      const now = new Date()
      now.setUTCSeconds(0, 0)
      const stamp = now.toISOString().slice(8, 16).replace(/[T:]/g, '')
      return route.fulfill({ json: { metar: { raw: `${station} ${stamp}Z 27008KT CAVOK 12/08 Q0998`, station, reportTime: now.toISOString(), reportTimeKnown: true }, taf: null }, headers })
    })
    await page.goto('/fleet')
    await page.getByTestId('disclaimer-gate-accept').click()
    // The Summary exists only with an aircraft.
    await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile: testPohAircraft() })) })
    await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Verifier initials').fill('TS')
    await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
    await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
    await expect(dialog).toBeHidden()
    await page.goto('/mass-balance')
    // A library and departure stored before this version, without a station.
    await page.evaluate(([record, language]) => {
      localStorage.setItem('aerodash.performance.manual-runway.v1', JSON.stringify(record))
      localStorage.setItem('aerodash.performance.recent-airports.v1', JSON.stringify([record]))
      localStorage.setItem('aerodash.disclaimer.lang.v1', language as string)
    }, [RUNWAY, lang] as const)
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    const picker = page.locator('#aircraft-select')
    await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).getAttribute('value'))!)

    const card = page.locator('#prep-card-weather')
    const all = card.getByRole('button', { name: msg(lang, 'wx.all.button'), exact: true })
    const ask = page.getByTestId('weather-station-ask')
    await expect(ask).toHaveCount(0)
    await all.click()
    const input = ask.locator('input')
    await expect(input).toHaveValue('')
    expect(requested).toEqual([])
    await input.fill('zzzm')
    const save = ask.getByRole('button', { name: msg(lang, 'wx.station.save'), exact: true })
    const box = (await save.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    await save.click()

    const note = msg(lang, 'wx.station.note').replace('{station}', 'ZZZM').replace('{aerodrome}', 'Testwiese')
    await expect(page.getByTestId('weather-station-note')).toHaveText(note)
    await expect(ask).toHaveCount(0)
    await card.getByRole('button', { name: msg(lang, 'wx.panel.use'), exact: true }).click()
    await expect(page.locator('#weather-qnh')).toHaveValue('998')
    await expect(page.getByTestId('weather-station-source')).toContainText('ZZZM')
    await expect(page.getByTestId('decision-view')).toContainText('ZZZM')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    await page.reload()
    requested.length = 0
    await all.click()
    await expect(page.getByTestId('weather-station-note')).toHaveText(note)
    expect(requested).toEqual(['ZZZM'])
    await expect(ask).toHaveCount(0)

    // Removed in the aerodrome library: the retrieved values leave with the station.
    const editor = page.locator('.weather-station').first()
    await editor.evaluate((element) => { for (let node: Element | null = element; node; node = node.parentElement) if (node instanceof HTMLDetailsElement) node.open = true })
    await editor.getByRole('button', { name: msg(lang, 'apt.station.remove'), exact: true }).click()
    await expect(editor.locator('summary')).toHaveText(msg(lang, 'apt.station.none'))
    await expect(page.locator('#weather-qnh')).toHaveValue('')
    await expect(page.getByTestId('weather-station-note')).toHaveCount(0)
  })
}
