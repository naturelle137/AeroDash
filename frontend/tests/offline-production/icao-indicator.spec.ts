import { expect, test, type Page } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'

test.beforeEach(({ page }) => openAdvancedSections(page))

async function open(page: Page) {
  await page.route('https://wxdecoder.com/api/wx/EDDF', async (route) => {
    const now = new Date()
    now.setUTCSeconds(0, 0)
    const stamp = `${String(now.getUTCDate()).padStart(2, '0')}${String(now.getUTCHours()).padStart(2, '0')}${String(now.getUTCMinutes()).padStart(2, '0')}Z`
    await route.fulfill({ json: { metar: { raw: `EDDF ${stamp} 17004KT 9999 -RA BKN020 10/08 Q1013`, station: 'EDDF', reportTime: now.toISOString(), reportTimeKnown: true } } })
  })
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  return page.getByRole('form', { name: 'Manual runway', exact: true })
}

async function declare(runway: ReturnType<Page['getByRole']>) {
  await runway.getByLabel('Runway designator').fill('18')
  await runway.getByLabel('Surface type', { exact: true }).selectOption('paved')
  await runway.locator('#manual-runway-tora').fill('1000')
  await runway.locator('#manual-runway-tora-unit').selectOption('m')
  await runway.locator('#manual-runway-lda').fill('1000')
  await runway.locator('#manual-runway-lda-unit').selectOption('m')
  await runway.locator('#manual-runway-elevation').fill('0')
  await runway.locator('#manual-runway-elevation-unit').selectOption('m')
}

test('a validated ICAO indicator is uppercased, saved, restored and matches the METAR surface suggestion', async ({ page }, info) => {
  const runway = await open(page)
  const icao = runway.getByLabel('ICAO location indicator', { exact: true })
  await icao.fill('ed1f')
  await declare(runway)
  await runway.getByRole('button', { name: 'Save runway inputs' }).click()
  await expect(runway).toContainText('four-letter ICAO location indicator')
  await icao.fill('eddf')
  await expect(icao).toHaveValue('EDDF')
  await page.locator('#weather-icao').fill('EDDF')
  await page.getByRole('button', { name: 'Check METAR' }).click()
  await expect(runway.getByLabel('Surface condition', { exact: true })).toHaveValue('wet')
  await runway.getByRole('button', { name: 'Save runway inputs' }).click()
  await expect(page.getByRole('region', { name: 'Saved manual runway' })).toContainText('EDDF')
  await page.reload()
  await expect(runway.getByLabel('ICAO location indicator', { exact: true })).toHaveValue('EDDF')
  const path = info.outputPath(`icao-indicator-${info.project.name}.png`)
  await runway.getByLabel('ICAO location indicator', { exact: true }).scrollIntoViewIfNeeded()
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach('icao-indicator', { path, contentType: 'image/png' })
})

test('a strip without an ICAO indicator needs a name and gets no automatic weather match', async ({ page }, info) => {
  const runway = await open(page)
  await runway.locator('summary', { hasText: 'Airport name and bearing' }).click()
  await runway.getByLabel('No ICAO indicator', { exact: true }).check()
  await expect(runway.getByLabel('ICAO location indicator', { exact: true })).toBeDisabled()
  await declare(runway)
  await runway.getByRole('button', { name: 'Save runway inputs' }).click()
  await expect(runway).toContainText('Enter the airport name')
  await runway.getByLabel('Airport name', { exact: true }).fill('EDDF')
  await page.locator('#weather-icao').fill('EDDF')
  await page.getByRole('button', { name: 'Check METAR' }).click()
  await expect(page.getByRole('button', { name: 'Check METAR' })).toBeEnabled()
  await expect(runway.getByLabel('Surface condition', { exact: true })).toHaveValue('')
  await expect(runway).not.toContainText('suggested by METAR')
  await runway.getByLabel('Surface condition', { exact: true }).selectOption('dry')
  await runway.getByRole('button', { name: 'Save runway inputs' }).click()
  await page.reload()
  await expect(runway.getByLabel('No ICAO indicator', { exact: true })).toBeChecked()
  await expect(runway.getByLabel('Airport name', { exact: true })).toHaveValue('EDDF')
  const path = info.outputPath(`no-icao-${info.project.name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach('no-icao', { path, contentType: 'image/png' })
})
