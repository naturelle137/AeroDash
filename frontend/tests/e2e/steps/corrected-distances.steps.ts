import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'
import { importAndVerify } from './profile-import-helpers'
import { saveRunwayInputs, submitRunwayInputs } from '../../runway-save'
import { atRunwayForm } from './runway-page'

import { runwayPairsComputed, closeBriefing, comparisonOf, correctedView, enterDerivation, rawView } from '../../fixtures/overrides'
const { Given, When, Then } = createBdd()
const takeoff = (page: Page) => correctedView(page, 'Takeoff')

Then('the low safety factor export warning is shown', async ({ page }) => {
  await page.getByRole('button', { name: 'Acknowledge unverified data and print' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('CRITICAL CRIT-UI-002')
  await expect(page.getByRole('alertdialog')).toContainText('Takeoff:')
})

When('the pilot continues with the low safety factor', async ({ page }) => {
  await page.getByRole('button', { name: 'Continue with low safety factor' }).click()
})

Then('the briefing pack is sent to print', async ({ page }) => {
  const unverified = page.getByRole('button', { name: 'Acknowledge unverified data and print' })
  if (await unverified.isVisible()) await unverified.click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { __printCalls: number }).__printCalls)).toBe(1)
})

Given('the production app is cached for offline performance', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
})

When('the pilot clears the runway surface condition', async ({ page }) => {
  await atRunwayForm(page, async () => {
    await page.getByLabel('Surface condition', { exact: true }).selectOption('')
    await submitRunwayInputs(page.getByRole('form', { name: 'Manual runway' }))
  })
})

When('I import and verify a synthetic POH profile for registration {string} declaring type {string} and maximum mass {int} kg',
  async ({ page }, registration: string, icaoTypeDesignator: string, mtom: number) => {
    const base = testPohAircraft()
    await importAndVerify(page, { ...base, registration, icaoTypeDesignator, certificationCategories: [{ ...base.certificationCategories[0]!, mtom }], status: 'draft' })
  })

When('I import and verify a synthetic POH profile for registration {string} declaring type {string} with a payload station and a fuel tank',
  async ({ page }, registration: string, icaoTypeDesignator: string) => {
    const base = testPohAircraft()
    await importAndVerify(page, {
      ...base, registration, icaoTypeDesignator, status: 'draft',
      weighingReports: [{ ...base.weighingReports[0]!, bem: 750 }],
      loadPoints: [
        { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
        { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
      ],
    })
  })

When('the pilot loads {string} kg payload and {string} kg fuel and plans {string} kg trip fuel', async ({ page }, payload: string, fuelKg: string, trip: string) => {
  for (const [name, value] of [['Synthetic payload', payload], ['Synthetic tank', fuelKg]]) {
    const input = page.getByRole('textbox', { name, exact: true })
    await input.fill(value!)
    await input.blur()
  }
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await fuel.getByLabel('Planning method').selectOption('direct')
  await fuel.getByLabel('Trip Fuel (kg)').fill(trip)
})

Then('the estimated arrival mass is {string}', async ({ page }, mass: string) => {
  const arrival = page.getByRole('region', { name: 'Estimated trip arrival', exact: true })
  await expect(arrival.locator('dt', { hasText: 'Estimated arrival mass' }).locator('xpath=following-sibling::dd[1]')).toHaveText(mass)
})

Then('the landing runway comparison is {string} with {string}', async ({ page }, verdict: string, distances: string) => {
  if (new URL(page.url()).pathname !== '/performance') {
    const wanted = verdict.includes('Insufficient') ? 'failing' : 'ok'
    await expect.poll(async () => (await runwayPairsComputed(page, ['ld', 'lr'])).map(row => row.split(':')[0])).toContain(wanted)
    return
  }
  await enterDerivation(page)
  const landing = correctedView(page, 'Landing')
  await expect(comparisonOf(page, landing)).toContainText(verdict)
  await expect(comparisonOf(page, landing)).toContainText(distances)
  await expect(landing).toContainText('no applicable correction applied for wind, surface, slope')
  await closeBriefing(page)
})

When('I import and verify a synthetic POH profile for registration {string} publishing only the takeoff roll', async ({ page }, registration: string) => {
  const base = testPohAircraft()
  await importAndVerify(page, {
    ...base, registration, status: 'draft',
    weighingReports: [{ ...base.weighingReports[0]!, bem: 900 }],
    performanceProfiles: base.performanceProfiles!.filter((table) => table.flightPhase !== 'TakeoffDistance50ft'),
  })
})

Then('the takeoff distance {string} is marked {string}', async ({ page, $testInfo }, value: string, marker: string) => {
  await enterDerivation(page)
  const group = rawView(page, 'Takeoff')
  await expect(group).toContainText(`${value}${marker}`)
  await group.scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`takeoff-estimate-${page.viewportSize()!.width}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await $testInfo.attach('Takeoff distance estimate', { path, contentType: 'image/png' })
  await closeBriefing(page)
})

Then('the downloaded briefing PDF marks {string} as {string}', async ({ page, $testInfo }, value: string, marker: string) => {
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF' }).click()
  const gate = page.getByRole('button', { name: 'Acknowledge unverified data and download PDF' })
  if (await gate.isVisible()) await gate.click()
  const path = $testInfo.outputPath('estimate-briefing.pdf')
  await (await download).saveAs(path)
  const pdf = execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' })
  const lines = pdf.split('\n')
  const row = lines.findIndex((line) => line.includes(value))
  expect(row, pdf).toBeGreaterThanOrEqual(0)
  const rowText = lines.slice(row, row + 3).join(' ').replace(/\s+/g, ' ')
  // PDF extraction interleaves adjacent columns when the marker wraps within its cell.
  for (const fragment of marker.split(' ')) expect(rowText, pdf).toContain(fragment)
})

Then('corrected briefing distances have no unverified marker', async ({ page }) => {
  const section = page.getByRole('dialog', { name: 'Briefing Pack preview' }).getByTestId('decision-block-runway')
  const rows = section.getByRole('row').filter({ hasText: /Takeoff (roll|distance)/ })
  expect(await rows.count()).toBeGreaterThan(0)
  for (const row of await rows.all()) {
    await expect(row).toContainText('m')
    await expect(row).not.toContainText('[UNVERIFIED]')
  }
  await section.scrollIntoViewIfNeeded()
})

When('the pilot enters takeoff headwind {string} kt and slope {string} %', async ({ page }, headwind: string, slope: string) => {
  await page.getByLabel('Headwind component (kt, negative = tailwind)').first().fill(headwind)
  await page.getByLabel('Runway slope (%, positive = uphill)').first().fill(slope)
})

Then('the corrected takeoff distances are {string}', async ({ page }, expected: string) => {
  await enterDerivation(page)
  const region = takeoff(page)
  await expect(region).toBeVisible()
  if (expected.startsWith('unavailable: ')) {
    await expect(region).toContainText(`Not corrected: ${expected.slice('unavailable: '.length)}`)
    return
  }
  const [, value] = /final (\d+ m)/.exec(expected)!
  await expect(region).toContainText('Tecnam P2008 JC Aircraft Flight Manual')
  await expect(region.locator('dd').first()).toContainText(value!)
  await closeBriefing(page)
})

Then('the corrected takeoff distances are marked as an estimate from the LBA advisory', async ({ page }) => {
  await enterDerivation(page)
  const region = takeoff(page)
  await expect(region).toContainText('LBA Flugsicherheitsmitteilung FSM 3/75')
  await expect(region).toContainText('ESTIMATED (FSM 3/75)')
  await expect(region).toContainText('not validated by it')
  await expect(region).toContainText('supplies no wind correction')
  await closeBriefing(page)
})

When('the pilot saves the standing water depth {string} cm', async ({ page }, depth: string) => {
  await atRunwayForm(page, async () => {
    await page.getByLabel('Depth (cm), optional', { exact: true }).fill(depth)
    await saveRunwayInputs(page)
    await expect(page.getByRole('status').filter({ hasText: 'saved on this device' })).toBeVisible()
  })
})

Then('the corrected takeoff distances apply the LBA standing water estimate for {string} cm', async ({ page }, depth: string) => {
  await enterDerivation(page)
  const region = takeoff(page)
  await expect(region).toContainText('ESTIMATED (FSM 3/75)')
  await expect(region).toContainText(`pilot-entered depth of ${depth} cm`)
  await closeBriefing(page)
})

Then('the corrected takeoff distances disclose the unapplied standing water correction', async ({ page }) => {
  await enterDerivation(page)
  const region = takeoff(page)
  await expect(region).toContainText('standing water correction was not applied')
  await expect(region).toContainText('explicit depth above 0 and at most 1 cm')
  await closeBriefing(page)
})

When('the pilot saves the snow type {string} and depth {string} cm', async ({ page }, snowType: string, depth: string) => {
  await atRunwayForm(page, async () => {
    await page.getByLabel('Snow type', { exact: true }).selectOption({ label: snowType })
    await page.getByLabel('Depth (cm), optional', { exact: true }).fill(depth)
    await saveRunwayInputs(page)
    await expect(page.getByRole('status').filter({ hasText: 'saved on this device' })).toBeVisible()
  })
})

When('the pilot saves the damp grass confirmation', async ({ page }) => {
  await atRunwayForm(page, async () => {
    await page.getByLabel('Damp grass, no standing water', { exact: true }).check()
    await saveRunwayInputs(page)
    await expect(page.getByRole('status').filter({ hasText: 'saved on this device' })).toBeVisible()
  })
})

Then('the corrected takeoff distances apply the LBA snow estimate for {string} cm', async ({ page }, depth: string) => {
  await enterDerivation(page)
  const region = takeoff(page)
  await expect(region).toContainText('ESTIMATED (FSM 3/75)')
  await expect(region).toContainText(`snow of ${depth} cm`)
  await closeBriefing(page)
})

Then('the corrected takeoff distances disclose the unapplied snow correction', async ({ page }) => {
  await enterDerivation(page)
  const region = takeoff(page)
  await expect(region).toContainText('snow correction was not applied')
  await expect(region).toContainText('explicitly selected snow type and depth')
  await closeBriefing(page)
})

Then('the corrected takeoff distances compound the grass surcharge with the snow row', async ({ page }) => {
  await enterDerivation(page)
  await expect(takeoff(page)).toContainText('rows 5a (grass): +20 % then 6c (powder snow, maximum 8 cm): +25 %')
  await closeBriefing(page)
})

When('the pilot returns from the briefing pack to preparation', async ({ page }) => {
  await page.getByRole('dialog', { name: 'Briefing Pack preview' }).getByRole('button', { name: 'Back to preparation' }).click()
})

Then('the exported preparation carries {string} snow of {int} cm on grass', async ({ page }, snowType: string, depthCm: number) => {
  await page.getByTestId('flight-prep-export').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Acknowledge unverified data and continue' }).click()])
  const data = JSON.parse(await readFile((await download.path())!, 'utf8'))
  expect(data.runway.saved.runway.surface).toEqual({ type: 'grass', condition: 'snow-ice', snowType, depthCm })
})

Then('a reload restores the {string} snow type and depth {string} cm', async ({ page }, snowType: string, depth: string) => {
  await page.reload()
  await expect(page.getByLabel('Snow type', { exact: true })).toHaveValue(snowType)
  await expect(page.getByLabel('Depth (cm), optional', { exact: true })).toHaveValue(depth)
})

When('the pilot changes the saved surface condition to {string}', async ({ page }, condition: string) => {
  await atRunwayForm(page, async () => {
    await page.getByLabel('Surface condition', { exact: true }).selectOption({ label: condition })
    await saveRunwayInputs(page)
    await expect(page.getByRole('status').filter({ hasText: 'saved on this device' })).toBeVisible()
  })
})

Then('the damp grass confirmation is withdrawn', async ({ page }) => {
  await atRunwayForm(page, async () => {
    await expect(page.getByLabel('Damp grass, no standing water', { exact: true })).not.toBeChecked()
  })
})

Then('the corrected takeoff distances apply the LBA damp grass estimate', async ({ page }) => {
  await enterDerivation(page)
  const region = takeoff(page)
  await expect(region).toContainText('ESTIMATED (FSM 3/75)')
  await expect(region).toContainText('rows 5a and 5b (damp grass)')
  await closeBriefing(page)
})

Then('the corrected takeoff distances disclose the unapplied wet grass correction', async ({ page }) => {
  await enterDerivation(page)
  await expect(takeoff(page)).toContainText('wet grass correction was not applied')
  await closeBriefing(page)
})

Then('the corrected distance evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  await enterDerivation(page)
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  await takeoff(page).scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`corrected-distances-${name}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`Corrected distances ${name}`, { path, contentType: 'image/png' })
  await closeBriefing(page)
})

Then('the takeoff runway comparison is {string}', async ({ page }, verdict: string) => {
  if (new URL(page.url()).pathname === '/performance') {
    await expect(comparisonOf(page, takeoff(page))).toContainText(verdict)
    return
  }
  // Flight Prep states the verdict as runway pair rows: sufficient pairs are "ok", a shortfall is "failing".
  const wanted = verdict.includes('Insufficient') ? 'failing' : 'ok'
  await expect.poll(async () => (await runwayPairsComputed(page, ['tor', 'tod'])).map(row => row.split(':')[0])).toContain(wanted)
})

Then('the takeoff runway comparison is not {string}', async ({ page }, text: string) => {
  await enterDerivation(page)
  await expect(comparisonOf(page, takeoff(page))).not.toContainText(text)
  await closeBriefing(page)
})

When('the pilot selects runway distance unit {string}', async ({ page }, unit: string) => {
  await page.getByRole('group', { name: 'Unit preferences' }).getByLabel('Declared runway distances').selectOption(unit)
})

Then('the takeoff runway comparison shows feet', async ({ page }) => {
  await enterDerivation(page)
  await expect(comparisonOf(page, takeoff(page))).toContainText(/difference \+[\d,.]+ m \(\+[\d,]+ ft\)/)
  await closeBriefing(page)
})

When('the pilot selects the takeoff safety factor {string}', async ({ page }, preset: string) => {
  await page.getByRole('combobox', { name: 'Safety factor', exact: true }).first().selectOption({ label: preset })
})

Then('the takeoff safety factor warning is {string}', async ({ page }, state: string) => {
  const warning = page.locator('[data-warning="WARN-PF-002"]')
  if (state === 'shown') await expect(warning.first()).toContainText('WARN-PF-002')
  else await expect(warning).toHaveCount(0)
})

When('the pilot enters landing headwind {string} kt and slope {string} %', async ({ page }, headwind: string, slope: string) => {
  await page.getByLabel('Headwind component (kt, negative = tailwind)').last().fill(headwind)
  await page.getByLabel('Runway slope (%, positive = uphill)').last().fill(slope)
})

Then('the partial takeoff and unavailable landing disclose missing corrections', async ({ page }) => {
  await enterDerivation(page)
  const result = takeoff(page)
  await expect(result).toContainText('ESTIMATED (FSM 3/75)')
  await expect(result).toContainText('no applicable correction applied for wind')
  await expect(result).toContainText('partially corrected distances')
  await expect(comparisonOf(page, result)).toContainText('tailwind correction missing')
  const landing = correctedView(page, 'Landing')
  await expect(landing).toContainText('Wind component -2 kt was not applied')
  await expect(landing).toContainText('No applicable wind, surface or slope correction source')
  await expect(landing).toContainText('no applicable correction applied for wind, surface, slope')
  const value = landing.locator('dd').first()
  const initial = await value.innerText()
  const inputs = page.getByRole('group', { name: 'Landing corrections' })
  await inputs.getByRole('combobox', { name: 'Safety factor', exact: true }).selectOption('custom')
  await inputs.getByLabel('Custom safety factor (1.00–3.00)').fill('2')
  await expect(value).not.toHaveText(initial)
  await closeBriefing(page)
})

Then('the landing correction shows its source and final ground roll {string}', async ({ page }, value: string) => {
  await enterDerivation(page)
  const region = correctedView(page, 'Landing')
  await expect(region).toContainText('Tecnam P2008 JC Aircraft Flight Manual')
  await expect(region.locator('dd').first()).toContainText(value)
  await expect(takeoff(page)).toContainText('Not corrected: Enter the headwind component')
  await closeBriefing(page)
})

Then('the landing correction evidence is captured as {string}', async ({ page, $testInfo }, width: string) => {
  await enterDerivation(page)
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  await correctedView(page, 'Landing').scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`landing-correction-${width}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`Landing correction ${width}`, { path, contentType: 'image/png' })
  await closeBriefing(page)
})

When('the pilot selects the imported aircraft {string} in Flight Prep', async ({ page }, registration: string) => {
  await page.locator('nav a[href="/mass-balance"]:visible').first().click()
  const select = page.getByLabel('Select aircraft')
  await select.selectOption({ label: (await select.locator('option', { hasText: registration }).textContent())!.trim() })
})

When('the pilot sets temperature {string} °C in Flight Prep', async ({ page }, temperature: string) => {
  await page.locator('#performance-temperature').fill(temperature)
})

Then('Flight Prep identifies the raw distance scope and captures evidence', async ({ page, $testInfo }) => {
  await expect.poll(async () => (await runwayPairsComputed(page)).length).toBeGreaterThan(0)
  await enterDerivation(page)
  const raw = rawView(page, 'Takeoff')
  await expect(raw.locator('td, dd').first()).toBeVisible()
  await closeBriefing(page)
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const path = $testInfo.outputPath(`raw-scope-${page.viewportSize()!.width}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach('Flight Prep raw distance scope', { path, contentType: 'image/png' })
})

Then("changing each phase's conditions updates its final distance", async ({ page }) => {
  await enterDerivation(page)
  for (const phase of ['Takeoff', 'Landing']) {
    const inputs = page.getByRole('group', { name: `${phase} corrections` })
    const result = correctedView(page, phase)
    const value = result.locator('dd').first()
    await page.locator(`#performance-${phase.toLowerCase()}-headwind`).fill('0')
    await page.locator(`#performance-${phase.toLowerCase()}-slope`).fill('0')
    const initial = await value.innerText()
    await page.locator(`#performance-${phase.toLowerCase()}-headwind`).fill('-2')
    await expect(value).not.toHaveText(initial)
    const windy = await value.innerText()
    await page.locator(`#performance-${phase.toLowerCase()}-slope`).fill(phase === 'Takeoff' ? '1' : '-1')
    await expect(value).not.toHaveText(windy)
    const sloped = await value.innerText()
    await inputs.getByRole('combobox', { name: 'Safety factor', exact: true }).selectOption('custom')
    await inputs.getByLabel('Custom safety factor (1.00–3.00)').fill('2')
    await expect(value).not.toHaveText(sloped)
    const base = rawView(page, phase)
    await expect(base.getByRole('heading')).toContainText('base distances (uncorrected)')
    expect(await result.evaluate((el, other) => !!(el.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING), await base.elementHandle())).toBe(true)
  }
  await closeBriefing(page)
})

Then('pilot-entered wind multipliers change both distances and clear with changed conditions', async ({ page }) => {
  await enterDerivation(page)
  for (const phase of ['Takeoff', 'Landing']) {
    const inputs = page.getByRole('group', { name: `${phase} corrections` })
    const result = correctedView(page, phase)
    const first = result.locator('dd').first()
    const before = await first.innerText()
    await inputs.getByLabel('Manual POH wind multiplier (optional)').fill('1.2')
    await expect(result).toContainText('Enter a positive manual wind multiplier and its source')
    await inputs.getByLabel('Wind factor source and section').fill('Synthetic manual section 1')
    await expect(first).not.toHaveText(before)
    await expect(result).toContainText('Synthetic manual section 1')
    await expect(result).toContainText('partially corrected distances')
    await expect(result).toContainText('UNVERIFIED PILOT-ENTERED')
    await page.locator(`#performance-${phase.toLowerCase()}-headwind`).fill('-3')
    await expect(inputs.getByLabel('Manual POH wind multiplier (optional)')).toHaveValue('')
    await page.locator(`#performance-${phase.toLowerCase()}-headwind`).fill('-2')
    await inputs.getByLabel('Manual POH wind multiplier (optional)').fill('1.2')
    await inputs.getByLabel('Wind factor source and section').fill('Synthetic manual section 1')
  }
  await closeBriefing(page)
})

Then('pilot-entered surface multipliers work for both operations', async ({ page }) => {
  await enterDerivation(page)
  for (const phase of ['Takeoff', 'Landing']) {
    const inputs = page.getByRole('group', { name: `${phase} corrections` })
    const result = correctedView(page, phase)
    const first = result.locator('dd').first()
    const before = await first.innerText()
    await inputs.getByLabel('Manual ground-roll surface multiplier (optional)').fill('1.2')
    await expect(result).toContainText('Enter a positive manual surface multiplier')
    await inputs.getByLabel('Surface factor source and section').fill('Synthetic manual section 2')
    await expect(first).not.toHaveText(before)
    await expect(result).toContainText('Synthetic manual section 2')
    await expect(result).toContainText('UNVERIFIED PILOT-ENTERED')
    await page.locator(`#performance-${phase.toLowerCase()}-slope`).fill('1')
    await expect(inputs.getByLabel('Manual ground-roll surface multiplier (optional)')).toHaveValue('')
    await inputs.getByLabel('Manual ground-roll surface multiplier (optional)').fill('1.2')
    await inputs.getByLabel('Surface factor source and section').fill('Synthetic manual section 2')
  }
  await closeBriefing(page)
})

When('the pilot enters surface multipliers for the briefing', async ({ page }) => {
  for (const phase of ['Takeoff', 'Landing']) {
    const inputs = page.getByRole('group', { name: `${phase} corrections` })
    await inputs.getByLabel('Manual ground-roll surface multiplier (optional)').fill('1.2')
    await inputs.getByLabel('Surface factor source and section').fill('Synthetic manual section 2')
  }
})

Then('the briefing discloses the pilot-entered surface source', async ({ page }) => {
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await expect(preview).toContainText('Synthetic manual section 2')
  await expect(preview).toContainText('Pilot-entered surface multiplier')
  await expect(preview).toContainText('Source, applicability and correction ordering are unverified')
})

Then('the printed and PDF briefing disclose the pilot-entered surface source', async ({ page, $testInfo }) => {
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('dialog', { name: 'Briefing Pack preview' })).toContainText('Synthetic manual section 2')
  await page.emulateMedia({ media: 'screen' })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF' }).click()
  const gate = page.getByRole('button', { name: 'Acknowledge unverified data and download PDF' })
  if (await gate.isVisible()) await gate.click()
  const lowFactorGate = page.getByRole('button', { name: 'Continue with low safety factor' })
  if (await lowFactorGate.isVisible()) await lowFactorGate.click()
  const path = $testInfo.outputPath('surface-briefing.pdf')
  await (await download).saveAs(path)
  const pdf = execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ')
  expect(pdf).toContain('Synthetic manual section 2')
  expect(pdf).toContain('Source, applicability and correction ordering are unverified')
})

Then('a pilot-entered landing slope multiplier changes ground roll and clears with slope', async ({ page }) => {
  await enterDerivation(page)
  const inputs = page.getByRole('group', { name: 'Landing corrections' })
  const result = correctedView(page, 'Landing')
  const before = await result.locator('dd').first().innerText()
  await inputs.getByLabel('Manual POH landing slope ground-roll multiplier (optional)').fill('1.2')
  await expect(result).toContainText('Enter a positive manual landing slope multiplier')
  await inputs.getByLabel('Slope factor source and section').fill('Synthetic manual section 2')
  await expect(result.locator('dd').first()).not.toHaveText(before)
  await expect(result).toContainText('airborne segment is unchanged')
  await expect(result).toContainText('UNVERIFIED PILOT-ENTERED')
  await page.locator(`#performance-landing-slope`).fill('-2')
  await expect(inputs.getByLabel('Manual POH landing slope ground-roll multiplier (optional)')).toHaveValue('')
  await inputs.getByLabel('Manual POH landing slope ground-roll multiplier (optional)').fill('1.2')
  await inputs.getByLabel('Slope factor source and section').fill('Synthetic manual section 2')
  await closeBriefing(page)
})

Then('pilot-entered additive wind corrections work for both operations', async ({ page }) => {
  await enterDerivation(page)
  for (const phase of ['Takeoff', 'Landing']) {
    const inputs = page.getByRole('group', { name: `${phase} corrections` })
    const result = correctedView(page, phase)
    await inputs.getByLabel('Manual POH wind multiplier (optional)').fill('')
    await inputs.getByLabel('Manual additive wind correction to both distances (m, optional)').fill('25')
    await inputs.getByLabel('Wind factor source and section').fill('Synthetic manual section 1')
    await expect(result).toContainText('UNVERIFIED PILOT-ENTERED WIND ADDEND')
    await expect(result).toContainText('Synthetic manual section 1')
    await expect(result).toContainText('UNVERIFIED PILOT-ENTERED')
    await page.locator(`#performance-${phase.toLowerCase()}-headwind`).fill('-4')
    await expect(inputs.getByLabel('Manual additive wind correction to both distances (m, optional)')).toHaveValue('')
    await inputs.getByLabel('Manual additive wind correction to both distances (m, optional)').fill('25')
    await inputs.getByLabel('Wind factor source and section').fill('Synthetic additive wind section')
  }
  await closeBriefing(page)
})

Then('the pilot-entered landing wind correction order changes the corrected distances', async ({ page }) => {
  await enterDerivation(page)
  const inputs = page.getByRole('group', { name: 'Landing corrections' })
  const result = correctedView(page, 'Landing')
  await inputs.getByLabel('Manual POH landing slope ground-roll multiplier (optional)').fill('1.2')
  await inputs.getByLabel('Slope factor source and section').fill('Synthetic manual section 2')
  const order = inputs.getByLabel('Pilot-entered wind correction order')
  await expect(order).toHaveValue('after-ground')
  const after = await result.locator('dd').first().innerText()
  await order.selectOption('before-ground')
  await expect(result).toContainText('before the pilot-entered ground corrections')
  await expect(result.locator('dd').first()).not.toHaveText(after)
  await order.scrollIntoViewIfNeeded()
  await expect(order).toBeVisible()
  await closeBriefing(page)
})

Then('an additive wind correction of {string} metres is refused with both readings for both operations', async ({ page }, value: string) => {
  await enterDerivation(page)
  for (const phase of ['Takeoff', 'Landing']) {
    const inputs = page.getByRole('group', { name: `${phase} corrections` })
    const result = correctedView(page, phase)
    await inputs.getByLabel('Manual additive wind correction to both distances (m, optional)').fill(value)
    await inputs.getByLabel('Wind factor source and section').fill('Synthetic additive wind section')
    await expect(result).toContainText('is ambiguous for the additive wind correction')
    await expect(result).toContainText('1.200 or 1200')
    await expect(result).toContainText('Nothing was applied')
  }
  await closeBriefing(page)
})

Then('invalid correction inputs block the result and show validation evidence for {int}', async ({ page }, width: number) => {
  await enterDerivation(page)
  await page.locator('#performance-landing-headwind').fill('0')
  await page.locator('#performance-landing-slope').fill('0')
  const headwind = page.locator('#performance-takeoff-headwind')
  await headwind.fill('')
  const notice = page.locator('[data-notification="ERR-SYS-001"]')
  await expect(notice).toContainText('performance.takeoff.headwind (MISSING)')
  await expect(takeoff(page)).toContainText('Not corrected')
  await notice.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `../docs/pr-artifacts/agent-8110/performance-validation-${width}.png`, animations: 'disabled' })
  await headwind.fill('0')
  const slope = page.locator('#performance-takeoff-slope')
  await slope.fill('')
  await expect(notice).toContainText('performance.takeoff.slope (MISSING)')
  await slope.fill('0')
  await headwind.fill('invalid')
  await expect(notice).toContainText('performance.takeoff.headwind (NOT_A_NUMBER)')
  await expect(notice).not.toContainText('invalid')
  await expect(takeoff(page)).toContainText('Not corrected')
  await headwind.fill('0')
  await expect(notice).toHaveCount(0)
  await expect(takeoff(page)).not.toContainText('Not corrected')
  await page.locator('#performance-takeoff-safety-factor').selectOption('custom')
  const factor = page.locator('#performance-takeoff-safety-factor-custom')
  await expect(notice).toContainText('performance.takeoff.safetyFactor (MISSING)')
  await expect(takeoff(page)).toContainText('Not corrected')
  await factor.fill('4')
  await expect(notice).toContainText('performance.takeoff.safetyFactor (OUT_OF_RANGE)')
  await expect(takeoff(page)).toContainText('Not corrected')
  await factor.fill('1.5')
  await expect(notice).toHaveCount(0)
  await expect(takeoff(page)).not.toContainText('Not corrected')
  for (const operation of ['takeoff', 'landing']) {
    const addend = page.locator(`#performance-${operation}-wind-addend`)
    // Opens the collapsed correction section before filling it.
    await addend.evaluate((input) => input.closest('details')?.setAttribute('open', ''))
    await addend.fill('-99999')
    await page.locator(`#performance-${operation}-wind-source`).fill('Synthetic section')
    await expect(notice).toContainText(`performance.${operation}.windAddend (OUT_OF_RANGE)`)
    await addend.fill('')
    await page.locator(`#performance-${operation}-wind-source`).fill('')
    await expect(notice).toHaveCount(0)
  }
  await closeBriefing(page)
})
