import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { saveRunwayInputs } from '../../runway-save'

import { openOverrides, runwayPairsComputed } from '../../fixtures/overrides'
const { When, Then } = createBdd()

When('a synthetic METAR wind of 240 degrees and 12 knots is retrieved', async ({ page }) => {
  const form = page.locator('form[aria-labelledby="manual-runway-heading"]')
  await form.locator('#manual-runway-bearing').fill('210')
  await form.locator('#manual-runway-bearing-reference').selectOption('true')
  await form.getByLabel('Runway designator').fill('21')
  await saveRunwayInputs(form)
  const time = new Date(); time.setUTCSeconds(0, 0)
  const stamp = `${String(time.getUTCDate()).padStart(2, '0')}${String(time.getUTCHours()).padStart(2, '0')}${String(time.getUTCMinutes()).padStart(2, '0')}Z`
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({ json: { metar: { station: 'EDDF', raw: `EDDF ${stamp} 24012KT CAVOK 10/08 Q1013`, reportTime: time.toISOString(), reportTimeKnown: true } }, headers: { 'access-control-allow-origin': '*' } }))
  await page.locator('#weather-icao').fill('EDDF')
  await page.getByRole('button', { name: 'Check METAR' }).click()
  await expect(page.locator('#prep-card-weather')).toContainText('24012KT')
})

Then('the METAR wind feeds conservative performance corrections at {string}', async ({ page }, width: string) => {
  await openOverrides(page)
  for (const phase of ['takeoff', 'landing']) await page.locator(`#performance-${phase}-slope`).fill('0')
  const tor = async () => (await runwayPairsComputed(page, ['tor'])).join('|')
  await expect.poll(async () => (await runwayPairsComputed(page, ['tor', 'tod'])).join('|')).toMatch(/^(ok|failing):.*\|(ok|failing):/)
  const metar = await tor()
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(Number(width))
  await page.locator('#performance-takeoff-headwind').fill('-2')
  await expect.poll(tor).not.toBe(metar)
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  const briefing = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await expect(briefing).toContainText('-2 kt (pilot-entered override)')
  await page.getByRole('button', { name: 'Back to preparation' }).click()
  await page.locator('#performance-takeoff-headwind').fill('')
  await expect.poll(tor).toBe(metar)
})

When('the pilot saves a synthetic runway with a heading', async ({ page }) => {
  const form = page.locator('form[aria-labelledby="manual-runway-heading"]')
  await form.getByLabel('ICAO location indicator', { exact: true }).fill('EDDF')
  await form.getByLabel('Runway designator').fill('17')
  await form.locator('#manual-runway-bearing').fill('170')
  await form.locator('#manual-runway-bearing-reference').selectOption('true')
  await form.getByLabel('TORA — takeoff run available').fill('1000')
  await form.getByLabel('LDA — landing distance available').fill('1000')
  await form.getByLabel('Field elevation', { exact: true }).fill('0')
  await form.getByLabel('Surface type').selectOption('paved')
  await form.getByLabel('Surface condition', { exact: true }).selectOption('dry')
  await saveRunwayInputs(form)
  await expect(form.getByRole('status').filter({ hasText: 'saved on this device' })).toBeVisible()
})

Then('current METAR wind is used for the runway at {string}', async ({ page, $testInfo }, width: string) => {
  const panel = page.locator('#prep-card-performance')
  await expect(panel.locator('[aria-label="Wind components"]')).toContainText('Headwind4.0 kt')
  await expect(page.locator('#weather-wind-speed')).toHaveValue('')
  await expect(page.locator('#weather-qnh')).toHaveValue('')
  await panel.locator('[aria-label="Wind components"]').evaluate(element => element.scrollIntoView({ block: 'center' }))
  const path = $testInfo.outputPath(`metar-runway-${width}.png`)
  await page.screenshot({ path })
  await $testInfo.attach(`METAR runway ${width}`, { path, contentType: 'image/png' })
  const qnhPath = $testInfo.outputPath(`metar-qnh-${width}.png`)
  await page.screenshot({ path: qnhPath })
  await $testInfo.attach(`METAR QNH ${width}`, { path: qnhPath, contentType: 'image/png' })
})

When('the pilot enters a gust and the METAR wind changes at {string}', async ({ page, $testInfo }, width: string) => {
  await page.locator('#wind-gust').fill('20')
  await expect(page.getByLabel('Gust components')).toContainText('20.0 kt')
  await page.unroute('https://wxdecoder.com/api/wx/EDDF')
  const time = new Date(); time.setUTCSeconds(0, 0)
  const stamp = `${String(time.getUTCDate()).padStart(2, '0')}${String(time.getUTCHours()).padStart(2, '0')}${String(time.getUTCMinutes()).padStart(2, '0')}Z`
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({ json: { metar: { station: 'EDDF', raw: `EDDF ${stamp} 17008KT CAVOK`, reportTime: time.toISOString(), reportTimeKnown: true } }, headers: { 'access-control-allow-origin': '*' } }))
  await page.getByRole('button', { name: 'Check METAR' }).click()
  await expect(page.locator('#prep-card-weather')).toContainText('17008KT')
  await expect(page.locator('#wind-gust')).toHaveValue('')
  await expect(page.getByLabel('Gust components')).toHaveCount(0)
  await expect(page.locator('[aria-label="Wind components"]')).toContainText('Headwind8.0 kt')
  await page.locator('#wind-gust').scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`metar-gust-cleared-${width}.png`)
  await page.screenshot({ path })
  await $testInfo.attach(`METAR gust cleared ${width}`, { path, contentType: 'image/png' })
})

When('the METAR reports a gust at {string}', async ({ page, $testInfo }, width: string) => {
  await page.unroute('https://wxdecoder.com/api/wx/EDDF')
  const time = new Date(); time.setUTCSeconds(0, 0)
  const stamp = `${String(time.getUTCDate()).padStart(2, '0')}${String(time.getUTCHours()).padStart(2, '0')}${String(time.getUTCMinutes()).padStart(2, '0')}Z`
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({ json: { metar: { station: 'EDDF', raw: `EDDF ${stamp} 17008G25KT CAVOK`, reportTime: time.toISOString(), reportTimeKnown: true } }, headers: { 'access-control-allow-origin': '*' } }))
  await page.getByRole('button', { name: 'Check METAR' }).click()
  await expect(page.locator('#prep-card-weather')).toContainText('17008G25KT')
  await expect(page.getByLabel('Gust components')).toContainText('25.0 kt')
  await expect(page.locator('#wind-gust-help')).toContainText('METAR gust (retrieved, unverified)')
  await page.locator('#wind-gust').scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`metar-gust-${width}.png`)
  await page.screenshot({ path })
  await $testInfo.attach(`METAR gust ${width}`, { path, contentType: 'image/png' })
})

When('the pilot overrides and clears the runway wind', async ({ page }) => {
  await page.locator('#weather-wind-reference').selectOption('true')
  await page.locator('#wind-direction').fill('170')
  await page.locator('#wind-speed').fill('10')
  await expect(page.locator('[aria-label="Wind components"]')).toContainText('Headwind10.0 kt')
  await page.locator('#wind-direction').fill('')
  await page.locator('#wind-speed').fill('')
})

Then('unavailable METAR wind produces no components', async ({ page }) => {
  await page.unroute('https://wxdecoder.com/api/wx/EDDF')
  const time = new Date(); time.setUTCSeconds(0, 0)
  const stamp = `${String(time.getUTCDate()).padStart(2, '0')}${String(time.getUTCHours()).padStart(2, '0')}${String(time.getUTCMinutes()).padStart(2, '0')}Z`
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({ json: { metar: { station: 'EDDF', raw: `EDDF ${stamp} VRB04KT CAVOK`, reportTime: time.toISOString(), reportTimeKnown: true } }, headers: { 'access-control-allow-origin': '*' } }))
  await page.getByRole('button', { name: 'Check METAR' }).click()
  await expect(page.locator('#prep-card-weather')).toContainText('VRB04KT')
  // Every direction counts: the full speed is tailwind and crosswind.
  await expect(page.locator('[aria-label="Wind components"]')).toContainText('Tailwind4.0 kt')
  await expect(page.locator('[aria-label="Wind components"]')).toContainText('Crosswind4.0 kt')
  await page.unroute('https://wxdecoder.com/api/wx/EDDF')
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({ json: { metar: { station: 'EDDF', raw: `EDDF ${stamp} /////KT CAVOK`, reportTime: time.toISOString(), reportTimeKnown: true } }, headers: { 'access-control-allow-origin': '*' } }))
  await page.getByRole('button', { name: 'Check METAR' }).click()
  await expect(page.locator('#prep-card-weather')).toContainText('/////KT')
  await expect(page.locator('[aria-label="Wind components"]')).toContainText('No wind components')
})
