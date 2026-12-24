import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { saveRunwayInputs } from '../runway-save'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

test.beforeEach(({ page }) => openAdvancedSections(page))

// Synthetic 750 kg BEM + 100 kg payload + 50 kg fuel. Linear table formula:
// 100 + phaseIndex*100 + mass-800 + PA/100 + temperature (metres).
test('complete current briefing pack with chart, persistent action and native stale guard online and offline', async ({ page, context, browserName }, info) => {
  const observed = new Date()
  observed.setUTCSeconds(0, 0)
  const stamp = `${String(observed.getUTCDate()).padStart(2, '0')}${String(observed.getUTCHours()).padStart(2, '0')}${String(observed.getUTCMinutes()).padStart(2, '0')}Z`
  await page.goto('/')
  await page.getByTestId('disclaimer-gate-accept').click()
  const styleOf = (element: HTMLElement) => {
    const style = getComputedStyle(element)
    return Object.fromEntries(['backgroundColor', 'color', 'borderRadius', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'padding', 'gap', 'minHeight', 'boxShadow'].map(key => [key, style[key as keyof CSSStyleDeclaration]]))
  }
  const homeCta = page.getByRole('link', { name: 'Start flight preparation', exact: true })
  const ctaStyle = await homeCta.evaluate(styleOf)
  await homeCta.hover()
  await homeCta.evaluate(async e => { await Promise.all(e.getAnimations().map(animation => animation.finished)) })
  const hoveredCtaStyle = await homeCta.evaluate(styleOf)
  await page.mouse.move(0, 0)
  const initialViewport = page.viewportSize()!
  for (const width of new Set([initialViewport.width, ...(info.project.name.endsWith('390') ? [320] : [])])) {
    await page.setViewportSize({ width, height: 1000 })
    const performance = page.getByRole('main').getByRole('link', { name: /^Performance/ })
    const icon = performance.locator('.module-card__icon svg')
    await expect(icon).toBeVisible()
    const mbIcon = page.getByRole('main').getByRole('link', { name: /^Mass & Balance/ }).locator('.module-card__icon svg')
    expect(await icon.evaluate(e => ({ width: e.getBoundingClientRect().width, height: e.getBoundingClientRect().height, color: getComputedStyle(e).color }))).toEqual(await mbIcon.evaluate(e => ({ width: e.getBoundingClientRect().width, height: e.getBoundingClientRect().height, color: getComputedStyle(e).color })))
    const aligned = await performance.evaluate(e => {
      const icon = e.querySelector('.module-card__icon')!.getBoundingClientRect()
      const card = e.getBoundingClientRect()
      return Math.abs(icon.y + icon.height / 2 - card.y - card.height / 2)
    })
    expect(aligned).toBeLessThan(1)
    await expect(page.locator('.app-sidebar, .app-bottom-nav').getByRole('link', { name: 'Performance', exact: true })).toHaveCount(0)
    await page.screenshot({ path: info.outputPath(`home-${width}.png`), fullPage: true })
    await performance.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/performance$/)
    await page.goto('/')
    await homeCta.click()
    await expect(page).toHaveURL(/\/mass-balance$/)
    const unavailable = page.getByRole('button', { name: 'Briefing Pack', exact: true })
    await expect(unavailable).toBeDisabled()
    await expect(unavailable).not.toHaveAttribute('aria-describedby')
    await expect(unavailable).not.toHaveAttribute('title')
    await expect(page.locator('.briefing-action > button')).toHaveText('Briefing Pack')
    expect(await unavailable.evaluate(e => getComputedStyle(e).backgroundColor)).not.toBe(ctaStyle.backgroundColor)
    const box = (await unavailable.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await unavailable.evaluate(e => e.focus())
    await expect(unavailable).not.toBeFocused()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await expect(page.getByRole('dialog', { name: 'Briefing Pack preview' })).toHaveCount(0)
    const screenshot = info.outputPath(`disabled-${width}.png`)
    await page.screenshot({ path: screenshot })
    if (width === 390 || width === 1440) await info.attach(`disabled-${width}px`, { path: screenshot, contentType: 'image/png' })
    await page.goto('/performance')
    await expect(page.getByRole('heading', { name: /Performance/ }).first()).toBeVisible()
    await page.goto('/')
  }
  await page.setViewportSize(initialViewport)
  await page.goto('/fleet')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.certificationCategories.push({ ...profile.certificationCategories[0]!, category: 'Utility' })
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-performance.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
  const action = page.getByRole('button', { name: 'Briefing Pack', exact: true })
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  const perf = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await expect(action).toBeEnabled()
  // The phone bar holds a compact size of the same button; its look stays the shared one.
  const phone = page.viewportSize()!.width < 768
  const look = (style: Record<string, unknown>) => phone
    ? Object.fromEntries(Object.entries(style).filter(([key]) => !['fontSize', 'lineHeight', 'padding', 'minHeight'].includes(key)))
    : style
  await expect.poll(async () => look(await action.evaluate(styleOf))).toEqual(look(ctaStyle))
  await action.hover()
  await expect.poll(async () => look(await action.evaluate(styleOf))).toEqual(look(hoveredCtaStyle))
  await page.mouse.move(0, 0)
  const enabledScreenshot = info.outputPath(`enabled-${info.project.name}.png`)
  await page.screenshot({ path: enabledScreenshot })
  await info.attach(`enabled-${info.project.name}`, { path: enabledScreenshot, contentType: 'image/png' })
  const payload = page.getByRole('textbox', { name: 'Synthetic payload', exact: true })
  await payload.fill('')
  await expect(action).toBeDisabled()
  await expect(page.locator('.briefing-action > button')).toHaveText('Briefing Pack')
  await payload.fill('100')
  await payload.blur()
  await expect(action).toBeEnabled()
  await action.click()
  await expect(preview).toBeVisible()
  await expect(preview.getByTestId('decision-block-runway')).toContainText(/missing: /)
  await expect(preview.getByRole('region', { name: 'Departure: runway unavailable' })).toContainText('Not entered')
  const initialScreenshot = info.outputPath(`unavailable-${info.project.name}.png`)
  await page.screenshot({ path: initialScreenshot, fullPage: true, scale: 'css' })
  await info.attach('unavailable-briefing', { path: initialScreenshot, contentType: 'image/png' })
  await page.keyboard.press('Escape')
  await expect(action).toBeFocused()
  await page.screenshot({ path: info.outputPath('enabled-recovered.png') })
  // Synthetic TAF issued at the start of the current hour and valid for one day.
  const issued = new Date(observed)
  issued.setUTCMinutes(0)
  const until = new Date(issued.getTime() + 24 * 3600000)
  const dayHour = (date: Date) => `${String(date.getUTCDate()).padStart(2, '0')}${String(date.getUTCHours()).padStart(2, '0')}`
  const taf = { station: 'EDDF', raw: `TAF EDDF ${dayHour(issued)}00Z ${dayHour(issued)}/${dayHour(until)} 17005KT 9999 SCT030`, issueTime: issued.toISOString(), validFrom: issued.toISOString(), validTo: until.toISOString() }
  await page.evaluate(({ stamp, time, taf }) => {
    const fetchOriginal = window.fetch
    window.fetch = (input, init) => String(input) === 'https://wxdecoder.com/api/wx/EDDF'
      ? Promise.resolve(new Response(JSON.stringify({ metar: { station: 'EDDF', raw: `EDDF ${stamp} 17004KT 12/08 Q1013`, reportTime: time, reportTimeKnown: true }, taf }), { headers: { 'content-type': 'application/json' } }))
      : fetchOriginal(input, init)
  }, { stamp, time: observed.toISOString(), taf })
  await page.locator('#weather-icao').fill('EDDF')
  await page.getByRole('button', { name: 'Check METAR' }).click()
  await page.getByRole('button', { name: 'Replace temperature: METAR' }).click()
  await page.getByRole('button', { name: 'Replace wind: METAR' }).click()
  await page.getByLabel('Verify temperature', { exact: true }).check()
  await page.getByLabel('Verify wind speed', { exact: true }).check()
  await page.locator('fieldset.inputs').evaluate(element => element.scrollIntoView({ block: 'center' }))
  if (info.project.name === 'chromium-390' || info.project.name === 'chromium-1440') {
    await page.screenshot({ path: `../docs/pr-artifacts/agent-7625/weather-${info.project.name}.png` })
  }
  await action.click()
  const reports = preview.getByRole('region', { name: 'Departure: runway unavailable' })
  await expect(reports).toContainText('12 °C')
  await expect(preview).not.toContainText(`EDDF ${stamp} 17004KT 12/08 Q1013`)
  await preview.getByRole('button', { name: 'Back to preparation', exact: true }).click()
  await page.getByRole('button', { name: 'Check TAF', exact: true }).click()
  await expect(page.getByText('Forecast retrieved; verify with an authorised source.')).toBeVisible()
  await action.click()
  await expect(reports).toContainText('12 °C')
  await expect(preview).not.toContainText(taf.raw)
  expect(await preview.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  if (info.project.name === 'chromium-390' || info.project.name === 'chromium-1440') {
    await reports.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `../docs/pr-artifacts/agent-8510/briefing-reports-${info.project.name}.png` })
  }
  await preview.getByRole('button', { name: 'Back to preparation', exact: true }).click()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('aerodash:flightprep:draft'))).toContain('windSpeed')
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('17004KT 12/08')
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByLabel('Verify temperature', { exact: true })).toBeChecked()
  await expect(page.getByLabel('Verify wind speed', { exact: true })).toBeChecked()

  await action.click()
  const weather = preview.getByRole('region', { name: 'Departure: runway unavailable' })
  await expect(weather).toContainText('12 °C')
  await expect(weather).toContainText('170°')
  await expect(weather).not.toContainText('[UNVERIFIED]')
  await expect(weather).toContainText(`METAR EDDF via wxdecoder.com, observed ${observed.toISOString().slice(0, 16).replace('T', ' ')} UTC`)
  await expect(weather).toContainText('Not entered')
  // Reports are never stored, so a reload leaves none.
  await expect(preview).not.toContainText(taf.raw)
  await weather.scrollIntoViewIfNeeded()
  const weatherScreenshot = info.outputPath(`weather-${info.project.name}.png`)
  await page.screenshot({ path: weatherScreenshot })
  await info.attach(`weather-${info.project.name}`, { path: weatherScreenshot, contentType: 'image/png' })
  const weatherDownload = page.waitForEvent('download')
  await preview.getByRole('button', { name: 'Download PDF' }).click()
  const gate = page.getByRole('alertdialog')
  await gate.getByRole('button', { name: 'Review unverified data' }).click()
  const review = gate.getByRole('region', { name: 'Unverified data review' })
  await expect(review).toContainText('Weather · Wind direction')
  await expect(review).not.toContainText('Weather · Temperature')
  await expect(review).not.toContainText('Weather · Wind speed')
  await gate.getByRole('button', { name: 'Acknowledge unverified data and download PDF' }).click()
  const weatherPdf = info.outputPath('weather.pdf')
  await (await weatherDownload).saveAs(weatherPdf)
  const weatherText = execFileSync('pdftotext', ['-layout', weatherPdf, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ')
  expect(weatherText).toContain('METAR EDDF via wxdecoder.com')
  expect(weatherText).not.toContain('[UNVERIFIED]')
  expect(weatherText).toContain('Unavailable')
  expect(weatherText).toContain('NO CERTIFIED AVIATION DEVICE')
  await page.locator('#weather-temperature').evaluate((input: HTMLInputElement) => { input.value = '13'; input.dispatchEvent(new Event('input', { bubbles: true })) })
  await expect(preview.getByRole('button', { name: 'Download PDF' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Verify temperature', { exact: true })).toHaveCount(0)
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Clear weather inputs' }).click()
  for (const offline of [false, true]) {
    if (offline) {
      await context.setOffline(true)
      expect((await page.reload())?.fromServiceWorker()).toBe(true)
    }
    await fuel.getByLabel('Planning method').selectOption('direct')
    await fuel.getByLabel('Trip Fuel (kg)', { exact: true }).fill('20')
    await perf.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
    await perf.getByLabel('Pressure altitude', { exact: true }).fill('1000')
    await perf.getByLabel('Temperature (°C)', { exact: true }).fill('10')
    await action.click()
    await expect(preview.locator('section[aria-label^="Departure:"]')).toContainText('10 °C')
    await expect(preview.locator('section[aria-label^="Departure:"]')).toContainText('Not entered')
    await page.keyboard.press('Escape')
    const runway = page.getByRole('form', { name: 'Manual runway', exact: true })
    if (offline) await runway.getByRole('button', { name: 'Clear runway inputs', exact: true }).click()
    await runway.getByLabel('ICAO location indicator', { exact: true }).fill('EDXX')
    await action.click()
    const unknownRunway = preview.getByRole('region', { name: 'Departure: runway unavailable' })
    await expect(preview.getByTestId('decision-block-runway')).toContainText(/missing: /)
    await expect(unknownRunway).toContainText('Select a saved departure runway')
    await unknownRunway.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await page.screenshot({ path: info.outputPath(`unknown-draft-${offline ? 'offline' : 'online'}.png`) })
    await page.keyboard.press('Escape')
    await runway.getByLabel('Runway designator', { exact: true }).fill('18')
    await runway.getByLabel('TORA — takeoff run available', { exact: true }).fill('1000')
    await runway.getByLabel('LDA — landing distance available', { exact: true }).fill('900')
    await runway.getByLabel('Field elevation', { exact: true }).fill('1000')
    await runway.getByLabel('Surface type', { exact: true }).selectOption('paved')
    await runway.getByLabel('Surface condition', { exact: true }).selectOption('dry')
    await runway.getByLabel('Effective date', { exact: true }).fill('2026-01-01')
    await runway.getByLabel('Expiry date', { exact: true }).fill('2026-12-31')
    await saveRunwayInputs(runway)
    // A complete edit would be stored by itself; an invalid TODA keeps it an unsaved draft.
    await runway.locator('#manual-runway-toda').fill('x')
    await runway.getByLabel('Check date', { exact: true }).fill('2027-01-01')
    await expect(runway.getByRole('region', { name: 'Recently used airports' })).toContainText('Expired according to the declared date')
    await runway.screenshot({ path: info.outputPath(`recent-date-${offline ? 'offline' : 'online'}.png`) })
    await action.click()
    const draftRunway = preview.getByRole('region', { name: 'Departure: runway unavailable' })
    await expect(preview.getByTestId('decision-block-runway')).toContainText(/missing: /)
    await draftRunway.evaluate(el => el.scrollIntoView({ block: 'center' }))
    const draftScreenshot = info.outputPath(`draft-briefing-${offline ? 'offline' : 'online'}.png`)
    await page.screenshot({ path: draftScreenshot })
    await info.attach('draft-briefing', { path: draftScreenshot, contentType: 'image/png' })
    await page.keyboard.press('Escape')
    await runway.getByLabel('Expiry date', { exact: true }).fill('2025-01-01')
    await action.click()
    await expect(preview.getByTestId('decision-block-runway')).toContainText(/missing: /)
    await draftRunway.evaluate(el => el.scrollIntoView({ block: 'center' }))
    const invalidScreenshot = info.outputPath(`invalid-draft-${offline ? 'offline' : 'online'}.png`)
    await page.screenshot({ path: invalidScreenshot })
    await info.attach('invalid-draft-briefing', { path: invalidScreenshot, contentType: 'image/png' })
    await page.keyboard.press('Escape')
    await runway.getByRole('button', { name: 'Discard changes', exact: true }).click()
    await runway.getByLabel('Check date', { exact: true }).fill('2027-01-01')
    await expect(runway).toContainText('Days to declared expiry: -1')
    for (const phase of ['takeoff', 'landing']) {
      await page.locator(`#performance-${phase}-headwind`).fill('0')
      await page.locator(`#performance-${phase}-slope`).fill('0')
    }

    for (const fraction of [0, .5, 1]) {
      await page.evaluate(f => window.scrollTo(0, document.documentElement.scrollHeight * f), fraction)
      await expect.poll(() => page.evaluate(() => window.scrollY > 0)).toBe(fraction > 0)
      await expect(action).toBeInViewport()
      const buttonBox = (await action.boundingBox())!
      const navBox = await page.locator('.app-bottom-nav').boundingBox()
      const clearance = navBox ? navBox.y : page.viewportSize()!.height
      expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(clearance)
      await page.screenshot({ path: info.outputPath(`${offline ? 'offline' : 'online'}-scroll-${fraction}.png`) })
    }
    const lastContent = (await page.getByRole('note', { name: 'Operational disclaimer' }).boundingBox())!
    const actionTop = (await page.locator('.briefing-action').boundingBox())!.y
    expect(lastContent.y + lastContent.height).toBeLessThanOrEqual(actionTop)
    await action.focus()
    await page.keyboard.press('Enter')
    await expect(preview).toContainText('900.0 kg')
    await expect(preview).toContainText('880.0 kg')
    await expect(preview.getByTestId('decision-block-runway').getByRole('row').filter({ hasText: 'Takeoff roll (TOR)' })).toContainText('275 m')
    await expect(preview.getByTestId('decision-block-runway').getByRole('row').filter({ hasText: 'Landing roll (LR)' })).toContainText('572 m')
    await expect(preview).toContainText('EDXX')
    const savedRunway = preview.getByRole('region', { name: 'Departure: EDXX runway 18' })
    await expect(savedRunway).toContainText('2027-01-01: expired')
    await expect(savedRunway).toContainText('source currency and NOTAM/SUP coverage unverified')
    await savedRunway.scrollIntoViewIfNeeded()
    const dateScreenshot = info.outputPath(`${offline ? 'offline' : 'online'}-declared-date.png`)
    await page.screenshot({ path: dateScreenshot })
    await info.attach('declared-date-check', { path: dateScreenshot, contentType: 'image/png' })
    await page.keyboard.press('Escape')
    await runway.getByRole('button', { name: 'Use today’s local date' }).click()
    await action.click()
    await expect(savedRunway).toContainText('device date')
    await savedRunway.scrollIntoViewIfNeeded()
    const automaticScreenshot = info.outputPath(`${offline ? 'offline' : 'online'}-automatic-date.png`)
    await page.screenshot({ path: automaticScreenshot })
    await info.attach('automatic-date-check', { path: automaticScreenshot, contentType: 'image/png' })
    await expect(preview).toContainText('MTOM:')
    await expect(preview.getByRole('img')).toBeVisible()
    for (const removed of ['Profile and source status', 'Applicable category limits', 'No current M&B notifications.', 'The all-usable-fuel-burned endpoint is not the trip-specific arrival.']) {
      await expect(preview).not.toContainText(removed)
    }
    await expect(preview.getByRole('heading', { name: 'Current M&B notifications' })).toHaveCount(0)
    await preview.getByRole('button', { name: 'Print Briefing Pack', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Acknowledge unverified data and print' }).click()
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('#app')).toBeHidden()
    await expect(preview.getByRole('img')).toBeVisible()
    if (browserName === 'chromium') {
      const pdfPath = info.outputPath(`${offline ? 'offline' : 'online'}-complete.pdf`)
      await page.pdf({ path: pdfPath, preferCSSPageSize: true, printBackground: true })
      await info.attach('complete-pack-pdf', { path: pdfPath, contentType: 'application/pdf' })
    }
    await page.screenshot({ path: info.outputPath(`${offline ? 'offline' : 'online'}-print.png`), fullPage: true, scale: 'css' })
    await page.emulateMedia({ media: 'screen' })
    // Native printing in the same event turn as a conditions mutation.
    const guarded = await perf.getByLabel('Temperature (°C)', { exact: true }).evaluate((input: HTMLInputElement) => {
      input.value = '11'; input.dispatchEvent(new Event('input', { bubbles: true })); window.print()
      return document.querySelector('.mb-print-root')?.getAttribute('data-print-invalid')
    })
    expect(guarded).toBe('true')
    await expect(preview).not.toContainText('275 m')
    await page.keyboard.press('Escape')
    await action.click()
    await expect(preview.getByTestId('decision-block-runway').getByRole('row').filter({ hasText: 'Takeoff roll (TOR)' })).toContainText('277 m')
    await expect(preview.getByTestId('decision-block-runway').getByRole('row').filter({ hasText: 'Takeoff roll (TOR)' })).not.toContainText('275 m')
    await page.keyboard.press('Escape')
  }
})

test('M&B warning meaning survives preview and PDF online and after offline reload', async ({ page, context, browserName }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.certificationCategories[0]!.mtom = 850
  profile.certificationCategories[0]!.envelope[2]!.armOrMoment = 1.05
  profile.certificationCategories[0]!.envelope[3]!.armOrMoment = 1.05
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 2, armLookup: [], operationalLimit: 50, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic empty seat', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-warnings.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const verify = page.getByRole('dialog')
  await verify.getByLabel('Verifier initials').fill('QA')
  await verify.getByLabel('POH revision').fill('Synthetic wiring only')
  await verify.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(verify).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
  const action = page.getByRole('button', { name: 'Briefing Pack', exact: true })
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  for (const offline of [false, true]) {
    if (offline) { await context.setOffline(true); expect((await page.reload())?.fromServiceWorker()).toBe(true) }
    await page.getByRole('textbox', { name: 'Synthetic empty seat', exact: true }).fill('0')
    await page.getByRole('textbox', { name: 'Synthetic empty seat', exact: true }).blur()
    await expect(action).toBeEnabled()
    await action.click()
    for (const message of ['MTOM Exceeded', 'CG Out of Envelope', 'Station 0 limit exceeded', 'Implausible mass on required station', '900.0 kg']) await expect(preview).toContainText(message)
    await expect(preview.locator('.briefing-critical').filter({ hasText: 'MTOM Exceeded' })).toContainText('900.0 kg')
    await expect(preview.locator('.briefing-critical').filter({ hasText: 'CG Out of Envelope' }).first()).toContainText('1.111 m')
    const results = preview.getByRole('table').filter({ hasText: 'Applicable limit' })
    await expect(results.getByRole('row').filter({ hasText: 'Takeoff' })).toContainText('CG Out of Envelope')
    // Both synthetic endpoint arms exceed the envelope's 1.05 m upper edge;
    // the core's violation identifies takeoff, not the other points.
    await expect(results.getByRole('row').filter({ hasText: 'Takeoff' })).toContainText('1.111 m')
    await expect(results.getByRole('row').filter({ hasText: 'Zero fuel' })).toContainText('1.118 m')
    for (const label of ['Zero fuel', 'All usable fuel burned']) {
      await expect(results.getByRole('row').filter({ hasText: label })).not.toContainText('CG Out of Envelope')
    }
    const ids = ['CRIT-MB-001', 'CRIT-MB-002', 'WARN-MB-005', 'WARN-UQ-001']
    const accessible = await preview.ariaSnapshot()
    for (const id of ids) { await expect(preview).not.toContainText(id); expect(accessible).not.toContain(id) }
    for (const message of ['MTOM Exceeded', 'CG Out of Envelope', 'Station 0 limit exceeded', 'Implausible mass on required station']) expect(accessible).toContain(message)
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 894 })
      expect(await preview.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true)
      const screenshot = info.outputPath(`warning-${offline}-${width}.png`)
      await page.screenshot({ path: screenshot, fullPage: true, scale: 'css' })
      if (!offline && (width === 390 || width === 1440)) await info.attach(`briefing-${width}px`, { path: screenshot, contentType: 'image/png' })
    }
    await page.setViewportSize({ width: 390, height: 844 })
    const download = page.waitForEvent('download')
    await preview.getByRole('button', { name: 'Download PDF', exact: true }).click()
    const file = await download
    const downloaded = info.outputPath(`download-${offline}.pdf`)
    await file.saveAs(downloaded)
    const downloadedText = execFileSync('pdftotext', ['-layout', downloaded, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ')
    const checkCgAssociation = (text: string) => {
      const resultsText = text.split('M&B results')[1]!.split('Loading envelope chart')[0]!
      const [takeoff, remaining] = resultsText.split('Zero fuel')
      expect(takeoff).toContain('1.111 m')
      expect(takeoff).toContain('CG Out')
      expect(takeoff).toContain('Envelope')
      expect(remaining).toContain('1.118 m')
      expect(remaining).not.toContain('CG Out')
    }
    checkCgAssociation(downloadedText)
    for (const id of ids) expect(downloadedText).not.toContain(id)
    for (const message of ['CRITICAL', 'MTOM Exceeded', 'CG Out of Envelope', 'Station 0 limit exceeded', 'Implausible mass on required station', '900.0 kg', 'NO CERTIFIED AVIATION DEVICE', 'The official handbook always takes precedence.', 'Pilot in Command Responsibility']) expect(downloadedText).toContain(message)
    expect(execFileSync('pdfimages', ['-list', downloaded], { encoding: 'utf8' })).toContain('jpeg')
    await info.attach(`download-${offline}`, { path: downloaded, contentType: 'application/pdf' })
    await page.emulateMedia({ media: 'print' })
    if (browserName === 'chromium') {
      const pdf = info.outputPath(`warning-${offline}.pdf`)
      await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true })
      const pdfText = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ')
      checkCgAssociation(pdfText)
      for (const id of ids) expect(pdfText).not.toContain(id)
      for (const message of ['CRITICAL', 'MTOM Exceeded', 'CG Out of Envelope', 'Station 0 limit exceeded', 'Implausible mass on required station', '900.0 kg']) expect(pdfText).toContain(message)
      await info.attach(`warning-${offline}`, { path: pdf, contentType: 'application/pdf' })
    }
    await page.emulateMedia({ media: 'screen' })
    await page.keyboard.press('Escape')
  }
})
