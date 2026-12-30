import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { saveRunwayInputs } from '../../runway-save'

const { Given, When, Then } = createBdd()

When('a synthetic METAR is retrieved', async ({ page }) => {
  const time = new Date()
  time.setUTCSeconds(0, 0)
  const stamp = `${String(time.getUTCDate()).padStart(2, '0')}${String(time.getUTCHours()).padStart(2, '0')}${String(time.getUTCMinutes()).padStart(2, '0')}Z`
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({ json: { metar: { station: 'EDDF', raw: `EDDF ${stamp} AUTO 17004KT CAVOK 12/08 Q1013`, reportTime: time.toISOString(), reportTimeKnown: true } }, headers: { 'access-control-allow-origin': '*' } }))
  await page.locator('#weather-icao').fill('EDDF')
  await page.getByRole('button', { name: 'Check METAR' }).click()
})

Then('the synthetic METAR is displayed at {string}', async ({ page, $testInfo }, width: string) => {
  const panel = page.locator('#prep-card-weather')
  await expect(panel).toContainText('EDDF')
  await expect(panel).toContainText('AUTO 17004KT CAVOK 12/08 Q1013')
  await expect(panel).toContainText('wxdecoder.com')
  const temperature = page.locator('#weather-temperature')
  await temperature.fill('25')
  await expect(temperature).toHaveValue('25')
  await expect(panel).toContainText('Use replaces your typed temperature 25 °C.')
  await panel.getByRole('button', { name: 'Use', exact: true }).click()
  await expect(temperature).toHaveValue('12')
  await expect(page.locator('#weather-wind-direction')).toHaveValue('170')
  await expect(page.locator('#weather-wind-speed')).toHaveValue('4')
  await page.getByRole('radio', { name: 'Derive from QNH and field elevation', exact: true }).check()
  await expect(page.locator('#weather-qnh')).toHaveValue('1013')
  await expect(panel).toContainText('temperature source: METAR EDDF via wxdecoder.com')
  const path = $testInfo.outputPath(`metar-${width}.png`)
  await panel.locator('.weather-panel').screenshot({ path })
  await $testInfo.attach(`METAR ${width}`, { path, contentType: 'image/png' })
  await temperature.fill('26')
  await expect(panel).not.toContainText('temperature source: METAR')
  await page.unroute('https://wxdecoder.com/api/wx/EDDF')
  const time = new Date()
  time.setUTCSeconds(0, 0)
  const stamp = `${String(time.getUTCDate()).padStart(2, '0')}${String(time.getUTCHours()).padStart(2, '0')}${String(time.getUTCMinutes()).padStart(2, '0')}Z`
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({ json: { metar: { station: 'EDDF', raw: `EDDF ${stamp} 18010KT 140V420 12/08 Q1013`, reportTime: time.toISOString(), reportTimeKnown: true } }, headers: { 'access-control-allow-origin': '*' } }))
  await panel.getByRole('button', { name: 'Check METAR' }).click()
  await expect(panel).toContainText('18010KT 140V420')
  await expect(panel).toContainText('In this report but not taken over: wind (18010KT 140V420). Enter by hand; nothing is changed.')
  await panel.getByRole('button', { name: 'Use', exact: true }).click()
  await expect(page.locator('#weather-wind-direction')).toHaveValue('170')
  await expect(page.locator('#weather-wind-speed')).toHaveValue('4')
  const variablePath = $testInfo.outputPath(`metar-unreadable-${width}.png`)
  await panel.locator('.weather-panel').screenshot({ path: variablePath })
  await $testInfo.attach(`Unreadable METAR range ${width}`, { path: variablePath, contentType: 'image/png' })
  await page.unroute('https://wxdecoder.com/api/wx/EDDF')
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({ json: { metar: { station: 'EDDF', raw: `EDDF ${stamp} 17004KT 9999 -RA BKN020 12/08 Q1013`, reportTime: time.toISOString(), reportTimeKnown: true } }, headers: { 'access-control-allow-origin': '*' } }))
  const runway = page.locator('form[aria-labelledby="manual-runway-heading"]')
  await runway.getByLabel('ICAO location indicator', { exact: true }).fill('EDDF')
  await runway.getByLabel('Runway designator', { exact: true }).fill('18')
  await runway.getByLabel('TORA — takeoff run available').fill('1000')
  await runway.getByLabel('LDA — landing distance available').fill('1000')
  await runway.getByLabel('Field elevation', { exact: true }).fill('0')
  await runway.getByLabel('Surface type').selectOption('paved')
  await panel.getByLabel('Paste METAR for runway surface').fill(`EDDF ${stamp} 17004KT 9999 -RA BKN020 12/08 Q1013`)
  await panel.getByRole('button', { name: 'Use pasted METAR' }).click()
  await expect(panel).toContainText('Manual METAR EDDF')
  await expect(runway.getByLabel('Surface condition', { exact: true })).toHaveValue('wet')
  await expect(runway).toContainText('Wet suggested by manual METAR EDDF')
  const surfacePath = $testInfo.outputPath(`metar-surface-${width}.png`)
  await runway.screenshot({ path: surfacePath })
  await $testInfo.attach(`METAR surface ${width}`, { path: surfacePath, contentType: 'image/png' })
  await saveRunwayInputs(runway)
  const saved = page.getByRole('region', { name: 'Saved manual runway' })
  await expect(saved).toContainText('manual METAR EDDF')
  await runway.getByLabel('Surface condition', { exact: true }).selectOption('dry')
  await saveRunwayInputs(runway)
  await expect(saved).not.toContainText('manual METAR EDDF')
})

const pad = (value: number) => String(value).padStart(2, '0')

When('a synthetic TAF and METAR are retrieved', async ({ page }) => {
  const now = new Date()
  const from = new Date(now); from.setUTCMinutes(0, 0, 0); from.setUTCHours(from.getUTCHours() - 2)
  const to = new Date(from.getTime() + 24 * 3600000)
  const issued = new Date(from.getTime() - 3600000)
  const observed = new Date(now); observed.setUTCSeconds(0, 0)
  const group = (date: Date) => `${pad(date.getUTCDate())}${pad(date.getUTCHours())}`
  const metarRaw = `EDDF ${group(observed)}${pad(observed.getUTCMinutes())}Z 17004KT CAVOK 12/08 Q1013`
  const tafRaw = `TAF EDDF ${group(issued)}00Z ${group(from)}/${group(to)} 25012KT 9999 BKN020`
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({
    json: {
      metar: { station: 'EDDF', raw: metarRaw, reportTime: observed.toISOString(), reportTimeKnown: true },
      taf: { station: 'EDDF', raw: tafRaw, issueTime: issued.toISOString(), validFrom: from.toISOString(), validTo: to.toISOString() },
    },
    headers: { 'access-control-allow-origin': '*' },
  }))
  const flight = new Date(now.getTime() + 2 * 3600000)
  const localFlight = new Date(flight.getTime() - flight.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  await page.locator('#flight-datetime').fill(localFlight)
  await page.locator('#weather-icao').fill('EDDF')
  await page.getByRole('button', { name: 'Check METAR' }).click()
})

Then('the forecast wind is applied and the observation values are marked as observed now at {string}', async ({ page, $testInfo }, width: string) => {
  const panel = page.locator('#prep-card-weather')
  const proposal = panel.getByTestId('weather-proposal')
  await expect(proposal).toContainText('Forecast wind for')
  await expect(proposal).toContainText('250° / 12 kt')
  await expect(proposal).toContainText('TAF EDDF · issued')
  await expect(panel).toContainText('Temperature, QNH: observation from now, not for the planned')
  await expect(page.locator('#weather-wind-direction')).toHaveValue('')
  await panel.getByRole('button', { name: 'Use', exact: true }).click()
  await expect(page.locator('#weather-wind-direction')).toHaveValue('250')
  await expect(page.locator('#weather-wind-speed')).toHaveValue('12')
  await expect(page.locator('#weather-temperature')).toHaveValue('12')
  await expect(panel).toContainText('wind source: TAF EDDF via wxdecoder.com')
  await expect(panel).toContainText(/temperature source: METAR EDDF via wxdecoder.com.*not for the planned time/)
  const path = $testInfo.outputPath(`taf-planned-${width}.png`)
  await panel.locator('.weather-panel').screenshot({ path })
  await $testInfo.attach(`TAF wind for the planned time ${width}`, { path, contentType: 'image/png' })
})

Given('the browser clock is controlled', async ({ page }) => {
  await page.clock.install({ time: new Date() })
})

When('ten minutes pass', async ({ page }) => {
  await page.clock.runFor(10 * 60 * 1000)
})

Then('the displayed METAR age has advanced', async ({ page }) => {
  await expect(page.locator('#prep-card-weather')).toContainText(/\((9|10|11) min ago\)/)
})

When('a synthetic METAR with a trend wind only is retrieved', async ({ page }) => {
  const time = new Date()
  time.setUTCSeconds(0, 0)
  const stamp = `${pad(time.getUTCDate())}${pad(time.getUTCHours())}${pad(time.getUTCMinutes())}Z`
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({ json: { metar: { station: 'EDDF', raw: `EDDF ${stamp} /////KT 9999 FEW030 10/05 Q1013 BECMG 27015G25KT`, reportTime: time.toISOString(), reportTimeKnown: true } }, headers: { 'access-control-allow-origin': '*' } }))
  await page.locator('#weather-icao').fill('EDDF')
  await page.getByRole('button', { name: 'Check METAR' }).click()
})

Then('no METAR wind is offered while temperature and QNH remain available', async ({ page }) => {
  const panel = page.locator('#prep-card-weather')
  await expect(panel).toContainText('BECMG 27015G25KT')
  await expect(panel.getByTestId('weather-proposal')).toContainText('10 °C · QNH 1013 hPa')
  await expect(panel.getByTestId('weather-proposal')).not.toContainText(/wind/i)
  await expect(panel.getByRole('button', { name: 'Use', exact: true })).toBeVisible()
})
