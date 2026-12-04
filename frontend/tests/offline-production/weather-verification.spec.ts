import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'

test('wind verification survives gust edits and calm is marked in briefing outputs', async ({ page }, info) => {
  await page.route('https://wxdecoder.com/api/wx/EDDF', route => route.fulfill({ json: {
    metar: { raw: 'EDDF 211620Z 17004G09KT 12/08 Q1013', station: 'EDDF', reportTime: '2026-11-21T16:20:00Z', reportTimeKnown: true },
  } }))
  await page.clock.setFixedTime(new Date('2026-11-21T17:00:00Z'))
  await page.goto('/fleet')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
  await page.locator('#weather-icao').fill('EDDF')
  await page.getByRole('button', { name: 'Check METAR' }).click()
  await page.getByRole('button', { name: 'Replace wind with METAR' }).click()
  await page.getByLabel('Verify wind direction', { exact: true }).check()
  await page.getByLabel('Verify wind speed', { exact: true }).check()
  await page.locator('#weather-wind-gust').fill('10')
  await expect(page.getByLabel('Verify wind direction', { exact: true })).toBeChecked()
  await expect(page.getByLabel('Verify wind speed', { exact: true })).toBeChecked()
  await expect(page.getByLabel('Verify gust speed', { exact: true })).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('aerodash:flightprep:draft'))).toContain('windSpeed')
  await page.reload()
  await expect(page.getByLabel('Verify wind direction', { exact: true })).toBeChecked()
  await expect(page.getByLabel('Verify wind speed', { exact: true })).toBeChecked()
  await page.locator('#weather-wind-direction').fill('')
  await page.locator('#weather-wind-speed').fill('0')
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  const weather = preview.getByRole('region', { name: 'Current weather' })
  await expect(weather).toContainText('Calm [UNVERIFIED]')
  await weather.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `../docs/pr-artifacts/agent-7625/calm-${info.project.name}.png` })
  await preview.getByRole('button', { name: 'Download PDF' }).click()
  const gate = page.getByRole('alertdialog')
  await gate.getByRole('button', { name: 'Review unverified data' }).click()
  await expect(gate.getByRole('region', { name: 'Unverified data review' })).toContainText('Wind direction')
  const download = page.waitForEvent('download')
  await gate.getByRole('button', { name: 'Acknowledge unverified data and download PDF' }).click()
  const file = info.outputPath('calm.pdf')
  await (await download).saveAs(file)
  expect(execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ')).toContain('Calm [UNVERIFIED]')
})
