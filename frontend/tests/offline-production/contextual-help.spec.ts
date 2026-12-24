import { expect, test, type Page } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { helpToggle, msg } from '../fixtures/catalogue'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

test('performance help opens and closes with the keyboard online and offline', async ({ page, context }, info) => {
  await openAdvancedSections(page)
  await page.goto('/performance')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  for (const offline of [false, true]) {
    if (offline) {
      await context.setOffline(true)
      await page.reload()
    }
    await page.getByRole('radio', { name: 'Derive from QNH and field elevation' }).check()
    for (const [name, content, more] of [
      ['Pressure altitude', 'standard atmosphere', 'hPa or inHg'],
      ['Wind and slope', 'negative for tailwind', 'negative downhill'],
    ]) {
      const summary = page.getByLabel(`${name} help`, { exact: true })
      const details = summary.locator('..')
      await summary.focus()
      await page.keyboard.press('Enter')
      await expect(details).toHaveAttribute('open', '')
      await expect(details).toContainText(content!)
      await expect(details).toContainText(more!)
      await page.keyboard.press('Space')
      await expect(details).not.toHaveAttribute('open', '')
    }
    const help = page.getByLabel('Pressure altitude help', { exact: true })
    await help.click()
    await help.scrollIntoViewIfNeeded()
    const path = info.outputPath(`help-${offline ? 'offline' : 'online'}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(`help-${offline ? 'offline' : 'online'}`, { path, contentType: 'image/png' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('weather and runway help opens with the keyboard offline, keeps values and fits 390 px', async ({ page, context }, info) => {
  await openAdvancedSections(page)
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const runway = page.getByRole('form', { name: 'Manual runway', exact: true })
  await runway.getByLabel('ICAO location indicator', { exact: true }).fill('EDDF')
  await runway.locator('#manual-runway-tora').fill('1000')
  await runway.getByLabel('Surface type', { exact: true }).selectOption('paved')
  await context.setOffline(true)
  for (const [name, content] of [
    ['METAR', 'observed weather'],
    ['QNH source and validity time', 'issue time or the retrieval time'],
    ['Weather inputs', 'true north'],
    ['TORA', 'Take-off run available'],
    ['TODA', 'clearway'],
    ['LDA', 'Landing distance available'],
    ['Surface condition', 'state of the runway surface'],
  ]) {
    const summary = page.getByLabel(`${name} help`, { exact: true })
    const details = summary.locator('..')
    await summary.scrollIntoViewIfNeeded()
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await summary.focus()
    await page.keyboard.press('Enter')
    await expect(details).toHaveAttribute('open', '')
    await expect(details).toContainText(content!)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.keyboard.press('Space')
    await expect(details).not.toHaveAttribute('open', '')
  }
  await expectInfo(page, 'ASDA info', 'does not calculate or compare')
  await expectInfo(page, 'Declared: Runway slope info', 'direction of use')
  await expect(runway.locator('#manual-runway-tora')).toHaveValue('1000')
  await expect(runway.getByLabel('ICAO location indicator', { exact: true })).toHaveValue('EDDF')
  const help = page.getByRole('button', { name: 'ASDA info', exact: true })
  await help.click()
  await help.scrollIntoViewIfNeeded()
  const path = info.outputPath(`weather-runway-help-${info.project.name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach('weather-runway-help', { path, contentType: 'image/png' })
})

for (const [locale, helps] of [
  ['en-GB', [['Pressure altitude info', 'standard atmosphere'], ['Density altitude info', 'never used for table lookups'], ['Density altitude info', 'not an aircraft limit'], ['Takeoff: Base distances info', 'before any correction']]],
  ['de-DE', [['Druckhöhe info', 'Standardatmosphäre'], ['Dichtehöhe info', 'nie zum Ablesen der Tabellen'], ['Dichtehöhe info', 'keine Betriebsgrenze'], ['Start: Basisstrecken info', 'vor Korrekturen']]],
] as const) {
  test.describe(locale, () => {
    test.use({ locale })
    test('calculation basis help is operable by keyboard offline without changing the result', async ({ page, context }, info) => {
      const lang = locale.startsWith('de') ? 'de' : 'en'
      await openAdvancedSections(page)
      await page.goto('/fleet')
      await page.getByTestId('disclaimer-gate-accept').click()
      const profile = testPohAircraft()
      profile.registration = 'D-HELPD'
      await importVerified(page, profile, lang)
      await page.evaluate(async () => { await navigator.serviceWorker.ready })
      await page.reload()
      await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
      await context.setOffline(true)
      // The calculation basis and its help live on the Performance page, not in the Flight Prep step.
      expect((await page.goto('/performance'))?.fromServiceWorker()).toBe(true)
      const performance = page.locator('main.performance-view')
      const select = performance.getByLabel(msg(lang, 'perf.view.profile'), { exact: true })
      await select.selectOption((await select.locator('option').filter({ hasText: profile.registration }).first().getAttribute('value'))!)
      await performance.getByLabel(msg(lang, 'perf.view.mass'), { exact: true }).fill('600')
      await performance.getByRole('radio', { name: msg(lang, 'perf.pa.methodDirect'), exact: true }).check()
      await performance.getByLabel(msg(lang, 'perf.pa.label'), { exact: true }).fill('1000')
      await performance.getByLabel(msg(lang, 'perf.bounds.temperatureC'), { exact: true }).fill('10')
      const basis = performance.locator('p').filter({ hasText: new RegExp(`^(${msg(lang, 'perf.step.paUsed').split(':')[0]}|${msg(lang, 'perf.step.densityAltitude').split(':')[0]}):`) })
      await expect(basis).toHaveCount(2)
      const before = await basis.allInnerTexts()
      for (const [name, content] of helps) await expectInfo(page, name, content)
      expect(await basis.allInnerTexts()).toEqual(before)
      await page.getByRole('button', { name: helps[1][0], exact: true }).click()
      await basis.first().scrollIntoViewIfNeeded()
      const shot = info.outputPath(`help-basis-${locale}-${info.project.name}.png`)
      await page.screenshot({ path: shot, animations: 'disabled' })
      await info.attach(`help-basis-${locale}`, { path: shot, contentType: 'image/png' })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    })
  })
}

// Synthetic arithmetic profiles only, never POH/AFM data.
async function importVerified(page: Page, profile: ReturnType<typeof testPohAircraft>, lang: 'en' | 'de' = 'en') {
  await page.getByLabel(msg(lang, 'fleet.mgmt.importLabel'), { exact: true }).setInputFiles({ name: 'synthetic-help.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: msg(lang, 'fleet.list.verifyAria').replace('{reg}', profile.registration), exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(msg(lang, 'fleet.verify.initials')).fill('TS')
  await dialog.getByLabel(msg(lang, 'fleet.verify.revisionAria')).fill('Synthetic arithmetic only')
  await dialog.getByRole('button', { name: msg(lang, 'fleet.verify.confirm'), exact: true }).click()
  await expect(dialog).toBeHidden()
}

async function expectInfo(page: Page, name: string, content: string) {
  const button = page.getByRole('button', { name, exact: true })
  await button.scrollIntoViewIfNeeded()
  const box = await button.boundingBox()
  expect(box!.width).toBeGreaterThanOrEqual(44)
  expect(box!.height).toBeGreaterThanOrEqual(44)
  await button.focus()
  await page.keyboard.press('Enter')
  const note = page.getByRole('note').filter({ hasText: content })
  await expect(note).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(note).toBeHidden()
}

test('mass-balance, fuel and energy help is operable on touch and keyboard offline without changing values', async ({ page, context }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const fuel = testPohAircraft()
  fuel.registration = 'D-HELPF'
  fuel.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Demonstrated' }, { component: 'MaxTailwind', value: 5, classification: 'Limit' }]
  fuel.weighingReports[0]!.bem = 560
  fuel.weighingReports[0]!.emptyCg = 1080 / 560
  fuel.loadPoints = [1, 3].map((arm, i) => ({
    name: `Synthetic tank ${i + 1}`, kind: 'fuel' as const, arm, armLookup: [],
    operationalLimit: 100, defaultQuantity: 30, unit: 'kg', allowableCategories: null,
    fuelTank: { unusableFuel: 10, permissibleFuelTypes: ['AvGas 100LL' as const], burnSequences: [
      { sequenceName: 'A first', ordinalPosition: i + 1 }, { sequenceName: 'B first', ordinalPosition: 2 - i },
    ] },
  }))
  await importVerified(page, fuel)
  const electric = testPohAircraft()
  electric.id = '00000000-0000-4000-a000-000000000612'
  electric.registration = 'D-HELPE'
  electric.powertrain = 'electric'
  electric.batteryPack = { usableEnergyKwh: 30, reserveFloorKwh: 5 }
  electric.loadPoints = []
  await importVerified(page, electric)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await context.setOffline(true)
  expect((await page.goto('/mass-balance'))?.fromServiceWorker()).toBe(true)
  const picker = page.getByLabel('Select aircraft', { exact: true })
  const choose = async (registration: string) => picker.selectOption((await picker.locator('option').filter({ hasText: registration }).first().getAttribute('value'))!)

  await choose('D-HELPF')
  const card = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await card.getByLabel('Planning method').selectOption('direct')
  await card.getByLabel('Trip Fuel (kg)', { exact: true }).fill('30')
  await card.getByLabel('Arrival CG burn sequence').selectOption('A first')
  const before = await page.locator('main').innerText()
  await expectInfo(page, 'Synthetic tank 1 1: Loading station info', 'moment is mass times that arm')
  await expectInfo(page, 'Zero Fuel Mass info', 'unusable fuel remains included')
  await expectInfo(page, 'Center of gravity info', 'distance from the reference datum')
  await expectInfo(page, 'Usable and unusable fuel info', 'aircraft profile and the POH/AFM')
  await expectInfo(page, 'Burn sequence info', 'defined in the aircraft profile')
  await expectInfo(page, 'Loading envelope chart info', 'not trip arrival')
  await expectInfo(page, 'Burn-down region info', 'never decides CRIT-MB-003')
  // A tap on the second button must not get lost while the first explanation closes.
  for (const [name, content] of [['Loading envelope chart info', 'not trip arrival'], ['Burn-down region info', 'drawing aid only'], ['Loading envelope chart info', 'not trip arrival']]) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('note').filter({ hasText: content })).toBeVisible()
  }
  await page.keyboard.press('Escape')
  expect(await page.locator('main').innerText()).toBe(before)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button', { name: 'Loading envelope chart info', exact: true })).toBeHidden()
  await page.emulateMedia({ media: 'screen' })
  await card.getByLabel('Planning method').selectOption('duration')
  await expectInfo(page, 'Reserve duration info', 'no regulatory minimum')
  await expectInfo(page, 'Demonstrated and limit wind info', 'manual comparison')
  const wind = page.getByRole('region', { name: 'Aircraft wind limits', exact: true })
  const windHelp = wind.getByRole('button', { name: 'Demonstrated and limit wind info', exact: true })
  const closedBox = (await windHelp.boundingBox())!
  await windHelp.click()
  const [openBox, titleBox] = await Promise.all([windHelp, wind.getByRole('heading')].map((part) => part.boundingBox()))
  expect(openBox).toEqual(closedBox)
  expect(Math.abs(openBox!.y + openBox!.height / 2 - titleBox!.y - titleBox!.height / 2)).toBeLessThanOrEqual(2)
  expect(openBox!.x).toBeGreaterThanOrEqual(titleBox!.x + titleBox!.width)
  const [noteBox, listBox, windBox] = await Promise.all([wind.getByRole('note'), wind.getByRole('list'), wind].map((part) => part.boundingBox()))
  expect(noteBox!.y + noteBox!.height).toBeLessThanOrEqual(listBox!.y)
  expect(noteBox!.x + noteBox!.width).toBeLessThanOrEqual(windBox!.x + windBox!.width)
  const windShot = info.outputPath(`help-wind-limits-${info.project.name}.png`)
  await wind.screenshot({ path: windShot, animations: 'disabled' })
  await info.attach(`help-wind-limits-${info.project.name}`, { path: windShot, contentType: 'image/png' })
  await page.keyboard.press('Escape')
  const shot = info.outputPath(`help-mb-fuel-${info.project.name}.png`)
  await page.screenshot({ path: shot, animations: 'disabled' })
  await info.attach(`help-mb-fuel-${info.project.name}`, { path: shot, contentType: 'image/png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await choose('D-HELPE')
  const energy = page.getByRole('region', { name: 'Energy & Endurance' })
  await energy.getByLabel('Current available energy (kWh)').fill('20')
  await energy.getByLabel('Average consumption (kW)').fill('20')
  await expectInfo(page, 'Available energy info', 'kilowatt-hours')
  await expectInfo(page, 'Energy budget info', 'reserve floor defined in the aircraft profile')
  await expectInfo(page, 'Reserve duration info', 'no regulatory minimum')
})

test('fleet editor help is operable on touch and keyboard offline without changing values', async ({ page, context }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const fuel = testPohAircraft()
  fuel.registration = 'D-HELPG'
  fuel.windLimits = [{ component: 'MaxCrosswind', value: 10, classification: 'Demonstrated' }]
  fuel.loadPoints = [{
    name: 'Synthetic tank', kind: 'fuel' as const, arm: 1, armLookup: [],
    operationalLimit: 100, defaultQuantity: 30, unit: 'kg', allowableCategories: null,
    fuelTank: { unusableFuel: 10, permissibleFuelTypes: ['AvGas 100LL' as const], burnSequences: [{ sequenceName: 'A', ordinalPosition: 1 }] },
  }]
  await importVerified(page, fuel)
  const electric = testPohAircraft()
  electric.id = '00000000-0000-4000-a000-000000000613'
  electric.registration = 'D-HELPH'
  electric.powertrain = 'electric'
  electric.batteryPack = { usableEnergyKwh: 30, reserveFloorKwh: 5 }
  electric.loadPoints = []
  await importVerified(page, electric)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await context.setOffline(true)

  const open = async (title: string) => {
    const header = page.getByRole('button', { name: new RegExp(`^${title}`) }).first()
    if ((await header.getAttribute('aria-expanded')) === 'false') await header.click()
  }
  await page.getByRole('button', { name: 'Edit D-HELPG', exact: true }).click()
  for (const title of ['Certification', 'Weighing Reports', 'Load Stations', 'Wind Limits', 'Operating Cost']) await open(title)
  const before = await page.locator('main').innerText()
  await expectInfo(page, 'Category 1: Maximum take-off mass info', 'highest mass at which the aircraft may take off')
  await expectInfo(page, 'Category 1: Envelope basis info', 'moment on its horizontal axis')
  await expectInfo(page, 'Report 1: Basic empty mass info', 'weighing report')
  await expectInfo(page, 'Report 1: Empty center of gravity info', 'reference datum')
  await expectInfo(page, 'Station 1: Station arm info', 'reference datum')
  await expectInfo(page, 'Station 1: Station unit info', 'does not convert')
  await expectInfo(page, 'Station 1: Unusable fuel info', 'cannot be used reliably')
  await expectInfo(page, 'Wind limit 1: Demonstrated and limit wind info', 'certification flight testing')
  await expectInfo(page, 'Flight-hour cost info', 'own currency')
  await expectInfo(page, 'Fuel in cost info', 'already includes the cost of fuel')
  expect(await page.locator('main').innerText()).toBe(before)
  await expect(page.getByLabel(/^BEM/)).toHaveValue(/\d/)
  const shot = info.outputPath(`help-fleet-${info.project.name}.png`)
  await page.screenshot({ path: shot, animations: 'disabled' })
  await info.attach(`help-fleet-${info.project.name}`, { path: shot, contentType: 'image/png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await page.goto('/fleet')
  await page.getByRole('button', { name: 'Edit D-HELPH', exact: true }).click()
  await open('Battery Pack')
  await expectInfo(page, 'Usable energy info', 'manufacturer-defined unusable portion')
  await expectInfo(page, 'Reserve floor info', 'must be lower than the usable energy')
})

test.describe('German help', () => {
  test.use({ locale: 'de-DE' })

  test('runway, pressure-altitude and fuel help is German and fits 1440 and 390 px', async ({ page }, info) => {
    await openAdvancedSections(page)
    await page.goto('/fleet')
    await page.getByTestId('disclaimer-gate-accept').click()
    const aircraft = testPohAircraft()
    await importVerified(page, aircraft, 'de')
    await page.goto('/mass-balance')
    const picker = page.getByLabel(msg('de', 'mb.aircraft.fieldSelect'), { exact: true })
    await picker.selectOption((await picker.locator('option').filter({ hasText: aircraft.registration }).first().getAttribute('value'))!)

    async function check(shot: string, helps: [string, string][]) {
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 })
        for (const [name, content] of helps) {
          const summary = helpToggle(page, 'de', name)
          await summary.click()
          await expect(summary.locator('..')).toContainText(content)
        }
        await helpToggle(page, 'de', helps[0]![0]).scrollIntoViewIfNeeded()
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        const path = info.outputPath(`${shot}-${width}.png`)
        await page.screenshot({ path, animations: 'disabled' })
        await info.attach(`${shot}-${width}`, { path, contentType: 'image/png' })
        for (const [name] of helps) await helpToggle(page, 'de', name).click()
      }
    }

    await check('runway', [
      ['Quelle der Bahndaten', 'weder eine Flugplatzdatenbank noch eine Online-Abfrage'],
      ['ASDA', 'keine Startabbruchstrecke'],
      ['Flugplatzhöhe', 'nicht die Druckhöhe'],
    ])
    await check('fuel', [['Kraftstoffplanung', 'Die Eignung für Betrieb oder Landung wird nicht beurteilt.']])
    await page.goto('/performance')
    await check('pressure-altitude', [['Druckhöhe', 'Standardatmosphäre']])
  })
})

test('briefing pack help is operable by keyboard offline, keeps the dialog open and fits 1440 and 390 px', async ({ page, context }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = testPohAircraft()
  profile.registration = 'D-HELPB'
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
  ]
  await importVerified(page, profile)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await context.setOffline(true)
  expect((await page.goto('/mass-balance'))?.fromServiceWorker()).toBe(true)
  // Unavailable until an aircraft is selected.
  await expectInfo(page, 'Why unavailable info', 'aircraft and category are selected')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: profile.registration }).first().getAttribute('value'))!)
  const action = page.getByRole('button', { name: 'Briefing Pack', exact: true })
  await expect(action).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Why unavailable info', exact: true })).toHaveCount(0)
  await action.click()
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await expect(preview).toBeVisible()
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await expectInfo(page, 'Print and PDF info', 'same snapshot')
    await expect(preview).toBeVisible()
    await page.getByRole('button', { name: 'Prepare unapproved handover copy', exact: true }).click()
    await expectInfo(page, 'Unapproved handover copy info', 'does not store')
    await expect(preview).toBeVisible()
    const help = page.getByRole('button', { name: 'Print and PDF info', exact: true })
    await help.click()
    const [noteBox, previewBox] = await Promise.all([page.getByRole('note').filter({ hasText: 'same snapshot' }), preview].map((part) => part.boundingBox()))
    expect(noteBox!.x).toBeGreaterThanOrEqual(previewBox!.x)
    expect(noteBox!.x + noteBox!.width).toBeLessThanOrEqual(previewBox!.x + previewBox!.width)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      const shot = info.outputPath(`help-briefing-${width}-${colorScheme}.png`)
      await page.screenshot({ path: shot, animations: 'disabled' })
      await info.attach(`help-briefing-${width}-${colorScheme}`, { path: shot, contentType: 'image/png' })
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await help.click()
    await page.getByRole('button', { name: 'Remove handover label', exact: true }).click()
  }
})
