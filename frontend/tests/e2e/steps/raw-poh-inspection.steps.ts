import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'

import { onPerformancePage } from '../../fixtures/overrides'
const { Given, When, Then } = createBdd()
const result = (page: Page) => page.getByRole('region', { name: 'Base performance distances', exact: true })
async function importFile(page: Page, profile: unknown) {
  await page.goto('/fleet')
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'Test-wiring-only.aerodash.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })),
  })
  await expect(page.locator('.profile-item, .field-error').first()).toBeVisible()
}
async function selectOnlyProfile(page: Page) {
  const select = page.getByLabel('Aircraft profile', { exact: true })
  await expect(select.locator('option')).toHaveCount(2)
  const id = await select.locator('option').nth(1).getAttribute('value')
  await select.selectOption(id!)
}
/** No pressure-altitude method is preselected; direct entry is a deliberate choice. */
async function directPa(page: Page, value: string) {
  await page.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await page.getByLabel('Pressure altitude', { exact: true }).fill(value)
}
async function validInputs(page: Page) {
  await page.getByLabel('Mass (kg)', { exact: true }).fill('900')
  await directPa(page, '1000')
  await page.locator('#performance-temperature').fill('10')
}
async function verify(page: Page) {
  await page.goto('/fleet')
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Test wiring only - no real POH')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('status', { name: 'Profile status: Verified', exact: true })).toBeVisible()
}
async function assertDistances(page: Page) {
  await expect(result(page)).toBeVisible()
  const values = result(page).locator('dd')
  await expect(values).toHaveText(['220.0 m', '320.0 m', '420.0 m', '520.0 m'])
}

// The link sits in the Fleet help fold, which stays closed for aircraft with tables.
async function openPerformanceFromFleetHelp(page: Page) {
  await page.getByRole('heading', { name: 'Supply POH performance tables', exact: true }).click()
  await page.getByRole('link', { name: 'Open Performance', exact: true }).click()
}

Given('the raw POH workflow viewport is {int} by {int}', async ({ page }, width: number, height: number) => {
  await page.setViewportSize({ width, height })
})
When('I import the synthetic Test POH exchange file', async ({ page }) => {
  await importFile(page, testPohAircraft())
})
Then('I can inspect every imported table while the profile remains Draft', async ({ page, $testInfo }) => {
  const row = page.locator('.profile-item').filter({ hasText: 'D-TEST' })
  await expect(row).toContainText('Draft')
  await row.getByText('Review imported performance tables', { exact: true }).click()
  for (const phase of ['TakeoffRoll', 'TakeoffDistance50ft', 'LandingRoll', 'LandingDistance50ft']) {
    await row.getByText(`${phase} — 8 points`, { exact: true }).click()
  }
  await expect(row.locator('tbody tr')).toHaveCount(64)
  await expect(row.locator('tbody tr').first()).toContainText('800')
  await expect(row.getByText(/^Extrapolation:/)).toHaveCount(1)
  await expect(row.getByText(/^Source reference:/)).toHaveCount(1)
  const path = $testInfo.outputPath(`fleet-review-${page.viewportSize()!.width}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach('Fleet table review', { path, contentType: 'image/png' })
})
Then('raw POH computation is blocked for the Draft', async ({ page }) => {
  await openPerformanceFromFleetHelp(page)
  await selectOnlyProfile(page)
  await validInputs(page)

  await expect(page.getByRole('alert')).toContainText('Draft profile')
  await expect(result(page)).toHaveCount(0)
})
When('I explicitly verify the Test POH profile in Fleet', async ({ page }) => { await verify(page) })
Then('the Performance navigation opens a usable table lookup', async ({ page }) => {
  await page.locator('nav a[href="/"]:visible').first().click()
  await page.getByRole('main').getByRole('link', { name: /^Performance/ }).click()
  await expect(page.getByRole('heading', { name: 'Performance', exact: true })).toBeVisible()
  await selectOnlyProfile(page)
  await expect(page.locator('.source-info')).toContainText('Test wiring only - no real POH')
  await expect(page.locator('.source-info')).toContainText('Snapshot ID:')
  await expect(page.locator('.bounds')).toContainText('800.0 to 1000.0 kg')
})
Then('four raw Test distances are computed inside the envelope', async ({ page }) => {
  await validInputs(page)

  await assertDistances(page)
})
Then('editing inputs immediately updates or withholds raw distances', async ({ page }) => {
  await onPerformancePage(page)
  for (const label of ['Mass (kg)', 'Pressure altitude', 'Temperature (°C)']) {
    await page.getByLabel(label, { exact: true }).fill('901')
    if (label === 'Temperature (°C)') await expect(result(page)).toHaveCount(0)
    else await expect(result(page).locator('dd').first()).not.toHaveText('220.0 m')
    await validInputs(page)

    await assertDistances(page)
  }
  await page.getByLabel('Aircraft profile', { exact: true }).selectOption('')
  await expect(result(page)).toHaveCount(0)
  await selectOnlyProfile(page)
})
Then('blank, nonfinite, nonpositive and out-of-envelope lookup inputs stay blocked', async ({ page }) => {
  for (const [label, value] of [
    ['Mass (kg)', ''], ['Pressure altitude', ''], ['Temperature (°C)', ''],
    ['Mass (kg)', 'NaN'], ['Pressure altitude', 'Infinity'], ['Temperature (°C)', 'abc'],
    ['Mass (kg)', '0'], ['Mass (kg)', '-1'],
    ['Mass (kg)', '1001'],
    ['Pressure altitude', '2001'], ['Temperature (°C)', '21'],
  ]) {
    await validInputs(page)
    await page.getByLabel(label!, { exact: true }).fill(value!)

    await expect(page.getByRole('alert').first()).toBeVisible()
    await expect(result(page)).toHaveCount(0)
  }
  for (const label of ['Pressure altitude', 'Temperature (°C)']) {
    await validInputs(page)
    await page.getByLabel(label, { exact: true }).fill('0')
    const boundary = ['210.0 m', '310.0 m', '410.0 m', '510.0 m']
    await expect(result(page).locator('dd')).toHaveText(boundary)
    await page.getByLabel(label, { exact: true }).fill('-1')
    await expect(result(page).locator('dd')).toHaveText(boundary.map(value => `${value}ESTIMATED (lower-axis table boundary)`))
    await expect(page.getByRole('alert')).toHaveCount(0)
  }
})
Then('the reviewed tables survive a browser reload and exchange download', async ({ page }) => {
  await page.reload()
  await expect(result(page)).toHaveCount(0)
  await selectOnlyProfile(page)
  await validInputs(page)

  await assertDistances(page)
  await page.getByRole('link', { name: 'Import, review or verify profiles in Fleet.' }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download D-TEST exchange file', exact: true }).click()
  const download = await downloadPromise
  const stream = await download.createReadStream()
  const chunks = []
  for await (const chunk of stream!) chunks.push(chunk)
  const exported = JSON.parse(Buffer.concat(chunks).toString())
  expect(exported.profile.performanceProfiles).toEqual(testPohAircraft().performanceProfiles)
  expect(exported.profile.status).toBe('verified')
  await openPerformanceFromFleetHelp(page)
  await selectOnlyProfile(page)
  await validInputs(page)

  await assertDistances(page)
})
Then('the raw POH browser evidence is captured', async ({ page, $testInfo }) => {
  const width = page.viewportSize()!.width
  await page.getByRole('heading', { name: 'Performance', exact: true }).scrollIntoViewIfNeeded()
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(width)
  const path = $testInfo.outputPath(`raw-poh-${width}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`Raw POH ${width}`, { path, contentType: 'image/png' })
})
When('I import a Test POH profile with {string}', async ({ page }, problem: string) => {
  const p = testPohAircraft()
  if (problem === 'missing phase') p.performanceProfiles!.splice(2, 2)
  if (problem === 'duplicate phase') p.performanceProfiles!.push(p.performanceProfiles![0]!)
  if (problem === 'zero distance') p.performanceProfiles![0]!.dataPoints[0]!.distance = 0
  if (problem === 'incomplete grid') p.performanceProfiles![0]!.dataPoints.pop()
  if (problem === 'duplicate point') p.performanceProfiles![0]!.dataPoints[0] = p.performanceProfiles![0]!.dataPoints[1]!
  await importFile(page, p)
})
Then('the table problem {string} blocks raw distances after explicit verification', async ({ page }, message: string) => {
  await onPerformancePage(page)
  await verify(page)
  await openPerformanceFromFleetHelp(page)
  await selectOnlyProfile(page)
  await validInputs(page)

  await expect(page.getByRole('alert').first()).toContainText(message)
  await expect(result(page)).toHaveCount(0)
})
When('I import invalid Test POH JSON with {string}', async ({ page }, problem: string) => {
  const p = testPohAircraft()
  let raw: unknown = p
  if (problem === 'invalid schema') raw = { registration: 'D-TEST' }
  if (problem === 'negative distance') p.performanceProfiles![0]!.dataPoints[0]!.distance = -1
  if (problem === 'nonfinite point') p.performanceProfiles![0]!.dataPoints[0]!.mass = Infinity
  if (problem === 'unsupported phase') raw = { ...p, performanceProfiles: [{ flightPhase: 'Cruise', dataPoints: [] }] }
  if (problem === 'unsupported units') raw = { ...p, performanceProfiles: [{ ...p.performanceProfiles![0], sourceUnits: { mass: 'kg', pressureAltitude: 'ft', temperature: 'K', distance: 'm' } }] }
  if (problem === 'incomplete units') raw = { ...p, performanceProfiles: [{ ...p.performanceProfiles![0], sourceUnits: { mass: 'kg' } }] }
  if (problem === 'conflicting units') raw = { ...p, performanceProfiles: [{ ...p.performanceProfiles![0], sourceUnits: { mass: 'kg', pressureAltitude: 'ft', temperature: '°C', distance: 'm' }, units: { distance: 'ft' } }] }
  if (problem === 'unknown unit axis') raw = { ...p, performanceProfiles: [{ ...p.performanceProfiles![0], sourceUnits: { mass: 'kg', pressureAltitude: 'ft', temperature: '°C', distance: 'm', altitude: 'ft' } }] }
  await importFile(page, raw)
})
Then('Fleet rejects the exchange and has no Test profile', async ({ page, $testInfo }) => {
  await expect(page.locator('.field-error')).toContainText('Profile validation failed')
  await expect(page.locator('.profile-item')).toHaveCount(0)
  const path = $testInfo.outputPath('rejected-exchange.png')
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach('Visible import rejection', { path, contentType: 'image/png' })
})

function sourceAircraft(mode: string) {
  const profile = testPohAircraft()
  // The M&B label deliberately disagrees with kg performance tables.
  profile.sourceUnit = 'lb'
  profile.performanceProfiles!.forEach((table) => {
    table.sourceUnits = mode === 'imperial'
      ? { mass: 'lb', pressureAltitude: 'm', temperature: '°F', distance: 'ft' }
      : mode === 'mixed'
        ? { mass: 'kg', pressureAltitude: 'm', temperature: '°F', distance: 'm' }
        : { mass: 'kg', pressureAltitude: 'ft', temperature: '°C', distance: 'm' }
    table.sourceReference = 'Synthetic unit reference only; no real POH'
    table.dataPoints = [{ mass: mode === 'imperial' ? 2000 : 907.18474,
      pressureAltitude: mode === 'normalized' ? 1000 : 304.8,
      temperature: mode === 'normalized' ? 10 : 50,
      distance: mode === 'imperial' ? 1000 : 304.8 }]
  })
  return profile
}

When('I import a synthetic table declared in {string} source units', async ({ page }, mode: string) => {
  await importFile(page, sourceAircraft(mode))
})
When('I import synthetic imperial tables with two distinct points', async ({ page }) => {
  const profile = sourceAircraft('imperial')
  profile.performanceProfiles!.forEach((table) => table.dataPoints.push({ mass: 1, pressureAltitude: -30.48, temperature: -40, distance: 1 }))
  await importFile(page, profile)
})
Then('Fleet associates each source point with its normalized lookup point', async ({ page, $testInfo }) => {
  const row = page.locator('.profile-item')
  await expect(row).toContainText('Draft')
  await row.getByText('Review imported performance tables', { exact: true }).click()
  await row.getByText('TakeoffRoll — 2 points', { exact: true }).click()
  const original = row.getByRole('table', { name: 'Original source values', exact: true }).first()
  const normalized = row.getByRole('table', { name: 'Normalized lookup values', exact: true }).first()
  await expect(original.locator('thead')).toContainText('Mass (lb)')
  await expect(original.locator('thead')).toContainText('Pressure altitude (m)')
  await expect(original.locator('thead')).toContainText('Temperature (°F)')
  await expect(original.locator('thead')).toContainText('Distance (ft)')
  await expect(normalized.locator('thead')).toContainText('Mass (kg)')
  await expect(normalized.locator('thead')).toContainText('Pressure altitude (ft)')
  await expect(normalized.locator('thead')).toContainText('Temperature (°C)')
  await expect(normalized.locator('thead')).toContainText('Distance (m)')
  await expect(original.locator('tbody tr').nth(0)).toHaveText(/1\s*2000\s*304.8\s*50\s*1000/)
  await expect(original.locator('tbody tr').nth(1)).toHaveText(/2\s*1\s*-30.48\s*-40\s*1/)
  await expect(normalized.locator('tbody tr').nth(0)).toHaveText(/1\s*907.18474\s*1000\s*10\s*304.8/)
  await expect(normalized.locator('tbody tr').nth(1)).toHaveText(/2\s*0.45359237\s*-100\s*-40\s*0.3048/)
  const path = $testInfo.outputPath(`point-association-${page.viewportSize()!.width}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach('Point association', { path, contentType: 'image/png' })
})
Then('Fleet shows the original and normalized reference vector for {string}', async ({ page, $testInfo }, mode: string) => {
  const row = page.locator('.profile-item')
  await expect(row).toContainText('Draft')
  await row.getByText('Review imported performance tables', { exact: true }).click()
  await row.getByText('TakeoffRoll — 1 points', { exact: true }).click()
  await expect(row).toContainText('Synthetic unit reference only; no real POH')
  const original = row.getByRole('table', { name: 'Original source values', exact: true }).first()
  await expect(original).toBeVisible()
  const point = sourceAircraft(mode).performanceProfiles![0]!.dataPoints[0]!
  await expect(original.locator('tbody td')).toHaveText([point.mass, point.pressureAltitude, point.temperature, point.distance].map(String))
  const normalized = row.getByRole('table', { name: 'Normalized lookup values', exact: true }).first()
  await expect(normalized.locator('tbody td')).toHaveText(['907.18474', '1000', '10', '304.8'])
  await expect(original.locator('tbody th')).toHaveText(['1'])
  await expect(normalized.locator('tbody th')).toHaveText(['1'])
  await expect(original.locator('thead')).toContainText(mode === 'imperial' ? 'Mass (lb)' : 'Mass (kg)')
  await expect(original.locator('thead')).toContainText(mode === 'normalized' ? 'Temperature (°C)' : 'Temperature (°F)')
  await expect(normalized.locator('thead')).toContainText('Mass (kg)')
  await expect(normalized.locator('thead')).toContainText('Pressure altitude (ft)')
  await expect(normalized.locator('thead')).toContainText('Temperature (°C)')
  await expect(normalized.locator('thead')).toContainText('Distance (m)')
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const path = $testInfo.outputPath(`source-review-${mode}-${page.viewportSize()!.width}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach('Original and normalized review', { path, contentType: 'image/png' })
})
Then('the declared source reference vector computes after reload and export for {string}', async ({ page }, mode: string) => {
  await page.goto('/performance')
  for (let i = 0; i < 2; i++) {
    await selectOnlyProfile(page)
    await page.getByLabel('Mass (kg)', { exact: true }).fill('907.18474')
    await directPa(page, '1000')
    await page.locator('#performance-temperature').fill('10')

    await expect(result(page).locator('dd')).toHaveText(['304.8 m', '304.8 m', '304.8 m', '304.8 m'])
    // A new input must immediately clear a previously converted result.
    await page.locator('#performance-temperature').fill('12')
    await expect(result(page)).toHaveCount(0)

    await expect(page.getByRole('group', { name: 'Takeoff raw distances', exact: true })).toContainText('10 % extrapolation limit')
    await page.reload()
    await expect(result(page)).toHaveCount(0)
  }
  await page.goto('/fleet')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download D-TEST exchange file', exact: true }).click()
  const stream = await (await downloadPromise).createReadStream()
  const chunks = []
  for await (const chunk of stream!) chunks.push(chunk)
  const exported = JSON.parse(Buffer.concat(chunks).toString())
  expect(exported.version).toBe(2)
  expect(exported.profile.schemaVersion).toBe(5)
  expect(exported.profile.performanceProfiles).toEqual(sourceAircraft(mode).performanceProfiles)
  await page.goto('/performance')
  await selectOnlyProfile(page)
  await page.getByLabel('Mass (kg)', { exact: true }).fill('907.18474')
  await directPa(page, '1000')
  await page.locator('#performance-temperature').fill('10')

  await expect(result(page).locator('dd')).toHaveText(['304.8 m', '304.8 m', '304.8 m', '304.8 m'])
})

Then('changing the imported source units requires explicit review again for {string}', async ({ page }, mode: string) => {
  const changed = sourceAircraft(mode)
  changed.performanceProfiles![0]!.sourceUnits!.distance = mode === 'imperial' ? 'm' : 'ft'
  changed.performanceProfiles![0]!.sourceReference = 'Changed source reference; requires review'
  await importFile(page, changed)
  await expect(page.locator('.profile-item')).toHaveCount(2)
  const draft = page.locator('.profile-item').filter({ hasText: 'Draft' })
  await expect(draft).toHaveCount(1)
  await draft.getByText('Review imported performance tables', { exact: true }).click()
  await draft.getByText('TakeoffRoll — 1 points', { exact: true }).click()
  await expect(draft).toContainText('Changed source reference; requires review')
  await page.goto('/performance')
  const select = page.getByLabel('Aircraft profile', { exact: true })
  await expect(select.locator('option')).toHaveCount(3)
  const id = await select.locator('option').filter({ hasText: '(draft)' }).getAttribute('value')
  await select.selectOption(id!)
  await page.getByLabel('Mass (kg)', { exact: true }).fill('907.18474')
  await directPa(page, '1000')
  await page.locator('#performance-temperature').fill('10')

  await expect(page.getByRole('alert').first()).toContainText('Draft profile')
  await expect(result(page)).toHaveCount(0)
})
