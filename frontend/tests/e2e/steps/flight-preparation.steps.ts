import { execFileSync } from 'node:child_process'
import { expect } from '@playwright/test'
import { chooseUnit } from '../../fixtures/unit-choice'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then } = createBdd()

// ─── Helpers ───────────────────────────────────────────────────────────────

export async function fillStation(page: import('@playwright/test').Page, label: string, value: string) {
  // Exact label match: "Baggage" must not resolve to "Baggage Area 1", and the
  // fuel slider's aria-label must not compete with the decimal field.
  const input = page.locator('.mass-station-input').getByLabel(label, { exact: true })
  await input.fill(value)
  await input.blur()
  await expect(input).toHaveValue(value)
}

// ─── When steps — Happy path (UJ-B-005) ────────────────────────────────────

When('loads two passengers and light baggage', async ({ page }) => {
  // Use fillStation to scope to .mass-station-input — page-level getByLabel('Baggage')
  // could match other labelled regions on the redesigned page.
  await fillStation(page, 'Pilot & Passenger', '140')
  await fillStation(page, 'Baggage', '10')
})

When('adds sufficient fuel for the trip', async ({ page }) => {
  // getByLabel('Fuel') is ambiguous: the redesigned page also has an
  // aria-label="Fuel and Endurance — coming soon" section that Playwright
  // matches via substring, causing a strict-mode violation.
  await fillStation(page, 'Fuel', '50')
})

// ─── When steps — CG migration / burn-out check (UJ-B-001) ────────────────

When('loads heavy rear passengers and aft baggage', async ({ page }) => {
  await fillStation(page, 'Front Seats', '80')
  await fillStation(page, 'Rear Seats', '170')
  await fillStation(page, 'Baggage', '50')
})

When('adds a full fuel load', async ({ page }) => {
  await fillStation(page, 'Fuel Tanks', '131')
})

When('the pilot redistributes baggage weight forward', async ({ page }) => {
  await fillStation(page, 'Baggage', '10')
  await fillStation(page, 'Front Seats', '120')
})

// ─── When steps — Overweight discovery (UJ-B-003) ──────────────────────────

When('loads four heavy adults and maximum baggage', async ({ page }) => {
  await fillStation(page, 'Front Seats', '180')
  await fillStation(page, 'Rear Seats', '180')
  await fillStation(page, 'Baggage Area 1', '54')
  await fillStation(page, 'Baggage Area 2', '23')
  await fillStation(page, 'Fuel Tanks', '6')
})

When('loads four heavy adults with reduced baggage', async ({ page }) => {
  await fillStation(page, 'Front Seats', '180')
  await fillStation(page, 'Rear Seats', '180')
  await fillStation(page, 'Baggage Area 1', '54')
  await fillStation(page, 'Baggage Area 2', '0')
  await fillStation(page, 'Fuel Tanks', '6')
})

// ─── When steps — Burn-sequence polygon (UJ-B-004) ─────────────────────────

When('loads a pilot with a rear passenger and aft baggage', async ({ page }) => {
  await fillStation(page, 'Front Seats', '80')
  await fillStation(page, 'Rear Seats', '80')
  await fillStation(page, 'Baggage', '20')
})

When('fills both fuel tanks to capacity', async ({ page }) => {
  await fillStation(page, 'Forward Tank', '43')
  await fillStation(page, 'Aft Tank', '43')
})

When('the pilot moves the passenger forward and reduces aft baggage', async ({ page }) => {
  await fillStation(page, 'Front Seats', '160')
  await fillStation(page, 'Rear Seats', '0')
  await fillStation(page, 'Baggage', '10')
})

// ─── Then steps ────────────────────────────────────────────────────────────

Then('the loading chart labels every burn sequence', async ({ page, $testInfo }) => {
  const chart = page.getByRole('img', { name: /CG Envelope Chart.*Burn sequences/ })
  await expect(chart).toBeVisible()
  expect(await page.locator('[data-testid="cg-sequence-label"]').count()).toBeGreaterThanOrEqual(2)
  await $testInfo.attach('burn-region', { body: await chart.screenshot(), contentType: 'image/png' })
})

Then('the loading chart shades a burn-down region that does not decide limits', async ({ page }) => {
  await expect(page.locator('[data-testid="cg-burn-region"]').first()).toBeVisible()
  await expect(page.getByRole('img', { name: /does not decide any violation/ })).toBeVisible()
})

Then('the aircraft masses are within limits', async ({ page }) => {
  await expect(page.getByRole('region', { name: 'Calculation results' })).toBeVisible()
})

Then('the center of gravity remains within the envelope during the flight', async ({ page }) => {
  // Draft seeds cap the overall state at WARNING (WARN-AC-002), so the success state is
  // unreachable by design; a CG breach would raise the chart to CRITICAL.
  await expect(page.getByRole('img', { name: /CG Envelope Chart — (inside entered envelope[^,]*|WARNING), TOM/ })).toBeVisible()
  // .notification--critical: semantic severity class; no ARIA role distinguishes critical-level alerts
  await expect(page.getByRole('region', { name: 'Mass and Balance' }).locator('.notification--critical')).toHaveCount(0)
})

Then('the only warning is the unverified draft-profile notice', async ({ page }) => {
  // .notification--warning: semantic severity class; no ARIA role distinguishes warning-level alerts
  const warnings = page.getByRole('region', { name: 'Mass and Balance' }).locator('.notification--warning')
  await expect(warnings).toHaveCount(1)
  await expect(warnings).toHaveText('Draft Profile Active')
  // .notification--critical: semantic severity class; no ARIA role distinguishes critical-level alerts
  await expect(page.getByRole('region', { name: 'Mass and Balance' }).locator('.notification--critical')).toHaveCount(0)
})

Then('a critical notification {string} is displayed', async ({ page }, message: string) => {
  // .notification--critical: semantic severity class; banner may list several critical items — scope by message
  await expect(page.getByRole('region', { name: 'Mass and Balance' }).locator('.notification--critical', { hasText: message })).toBeVisible()
})

When('the viewport for occupancy is {int} pixels wide', async ({ page }, width: number) => {
  await page.setViewportSize({ width, height: 900 })
})

When('the combined front station states that its mass is the total of all occupants', async ({ page, $testInfo }) => {
  const front = page.locator('.mass-station-input').filter({ hasText: 'Front Seats' })
  await expect(front.getByText('Total mass of all occupants at this station')).toBeVisible()
  await expect(front.getByRole('textbox')).toHaveCount(1)
  await $testInfo.attach('combined-occupant-station', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

When('occupant presets exclude baggage and update the front mass', async ({ page, $testInfo }) => {
  const front = page.getByRole('group', { name: 'Front Seats quick presets' })
  await expect(front.getByRole('button')).toHaveCount(3)
  await expect(page.getByRole('group', { name: /Baggage Area [12] quick presets/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Set Baggage Area [12] to/ })).toHaveCount(0)
  await front.getByRole('button', { name: 'Set Front Seats to 70 kg' }).click()
  await expect(page.locator('.mass-station-input').getByLabel('Front Seats', { exact: true })).toHaveValue('70')
  await $testInfo.attach('occupant-presets', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

When('the pilot loads the solo configuration', async ({ page }) => {
  await fillStation(page, 'Front Seats', '80')
  await fillStation(page, 'Baggage Area 1', '0')
  await fillStation(page, 'Baggage Area 2', '0')
  await fillStation(page, 'Fuel Tanks', '50')
  await expect(page.locator('.mass-station-input').getByLabel('Rear Seats', { exact: true })).toHaveValue('0')
})

Then('only the draft notice remains for solo loading', async ({ page, $testInfo }) => {
  await expect(page.getByRole('region', { name: 'Mass and Balance' }).locator('.notification--warning')).toHaveCount(1)
  await expect(page.getByRole('region', { name: 'Mass and Balance' }).locator('.notification--warning')).toHaveText('Draft Profile Active')
  await expect(page.getByRole('region', { name: 'Calculation results' })).toBeVisible()
  // The Load answer may still name what a later step supplies (trip fuel); the loading itself asks for nothing.
  const loading = page.getByRole('region', { name: 'Mass and Balance', exact: true }).locator('.state-banner, .status-hint, .mb-layout__inputs, .mb-layout__results')
  await expect(loading.getByText(/missing.*mass|complete.*mandatory/i)).toHaveCount(0)
  for (const id of ['tom', 'cg-takeoff']) await expect(page.getByTestId(`answer-row-load-${id}`)).toHaveAttribute('data-state', 'ok')
  await $testInfo.attach('solo-loading', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

When('the pilot empties the required front aggregate', async ({ page }) => {
  await fillStation(page, 'Front Seats', '0')
})

Then('the empty required aggregate warns without naming the optional rear seats', async ({ page, $testInfo }) => {
  const warning = page.getByRole('region', { name: 'Mass and Balance' }).locator('.notification--warning', { hasText: 'Implausible mass' })
  await expect(warning).toContainText('Front Seats')
  await expect(warning).not.toContainText('Rear Seats')
  await $testInfo.attach('required-zero', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

When('the pilot restores solo mass and clears the optional rear input', async ({ page }) => {
  await fillStation(page, 'Front Seats', '80')
  const rear = page.locator('.mass-station-input').getByLabel('Rear Seats', { exact: true })
  await rear.fill('')
  await rear.blur()
})

Then('a missing optional input blocks calculation until explicit zero', async ({ page }) => {
  await expect(page.getByRole('region', { name: 'Mass and Balance' }).locator('.notification--error')).not.toHaveCount(0)
  await expect(page.getByText('Implausible mass', { exact: false })).toHaveCount(0)
  await fillStation(page, 'Rear Seats', '0')
  await expect(page.getByRole('region', { name: 'Mass and Balance' }).locator('.notification--error')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Mass and Balance' }).locator('.notification--warning')).toHaveText('Draft Profile Active')
})

When('the pilot opens the briefing pack', async ({ page }) => {
  await page.getByRole('button', { name: 'Briefing Pack' }).click()
})

When('the pilot prepares an unapproved handover copy', async ({ page }) => {
  await page.getByRole('button', { name: 'Prepare unapproved handover copy' }).click()
  await page.getByLabel('Handover note (optional, unverified, not stored)').fill('Check fuel reserve')
})

let handoverFile = ''

When('the pilot requests to save a handover file', async ({ page }) => {
  await page.getByRole('button', { name: 'Save handover file', exact: true }).click()
})

Then('saving is blocked pending acknowledgment of unverified data', async ({ page, $testInfo }) => {
  const gate = page.getByRole('alertdialog')
  await expect(gate).toContainText('CRIT-UI-001')
  await expect(gate.getByRole('list', { name: 'Unverified fields' })).toContainText('aircraft.profile.status')
  await $testInfo.attach(`Save warning ${page.viewportSize()!.width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

When('the pilot acknowledges the unverified data before saving', async ({ page }) => {
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Acknowledge unverified data and continue' }).click()
  handoverFile = (await (await download).path()) ?? ''
})

Then('the saving warning is dismissed', async ({ page }) => {
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
})

When('the pilot saves a handover file', async ({ page }) => {
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save handover file', exact: true }).click()
  await page.getByRole('button', { name: 'Acknowledge unverified data and continue' }).click()
  handoverFile = (await (await download).path()) ?? ''
})

When('the pilot changes the baggage load to {string}', async ({ page }, value: string) => {
  await fillStation(page, 'Baggage', value)
})

When('the pilot opens the saved handover file', async ({ page }) => {
  await page.getByTestId('handover-file').setInputFiles(handoverFile)
})

Then('the handover is marked unreviewed and not approved', async ({ page }) => {
  await expect(page.getByTestId('handover-notice')).toContainText('unreviewed')
  await expect(page.getByTestId('handover-notice')).toContainText('Not approved by any instructor')
})

Then('the handover evidence is captured as {string}', async ({ page, $testInfo }, width: string) => {
  await $testInfo.attach(`Handover ${width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

Then('the baggage load is {string}', async ({ page }, value: string) => {
  await expect(page.locator('.mass-station-input').getByLabel('Baggage', { exact: true })).toHaveValue(value)
})

Then('the briefing pack states {string}', async ({ page }, text: string) => {
  await expect(page.getByRole('dialog', { name: 'Briefing Pack preview' })).toContainText(text)
})

Then('the briefing pack evidence is captured as {string}', async ({ page, $testInfo }, width: string) => {
  const path = $testInfo.outputPath(`briefing-pack-${width}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`Briefing pack ${width}`, { path, contentType: 'image/png' })
})

When('the pilot requests printing of the briefing pack', async ({ page }) => {
  await page.evaluate(() => {
    const w = window as unknown as { __printCalls: number }
    w.__printCalls = 0
    window.print = () => { w.__printCalls += 1 }
  })
  await page.getByRole('button', { name: 'Print Briefing Pack' }).click()
})

Then('printing is blocked pending acknowledgment of unverified data', async ({ page }) => {
  const gate = page.getByRole('alertdialog')
  await expect(gate).toContainText('CRIT-UI-001')
  await expect(gate.getByRole('list', { name: 'Unverified fields' })).toContainText('aircraft.profile.status')
  expect(await page.evaluate(() => (window as unknown as { __printCalls: number }).__printCalls)).toBe(0)
})

When('the pilot reviews the unverified data', async ({ page }) => {
  await page.getByRole('button', { name: 'Review unverified data' }).click()
})

Then('the review lists each unverified value with its unit and source', async ({ page }) => {
  const review = page.getByRole('region', { name: 'Unverified data review' })
  await expect(review.getByRole('columnheader')).toHaveText(['Parameter', 'Value', 'Unit', 'Source'])
  await expect(review.getByRole('cell', { name: /Aircraft profile \(draft/ }).first()).toBeVisible()
})

When('the pilot acknowledges the unverified data', async ({ page }) => {
  await page.getByRole('button', { name: 'Acknowledge unverified data and print' }).click()
})

Then('the briefing pack is sent to print with the unverified-data line on page one', async ({ page }) => {
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { __printCalls: number }).__printCalls)).toBe(1)
  await expect(page.getByRole('dialog', { name: 'Briefing Pack preview' })).toContainText('Calculation based on unverified external data. Pilot in Command assumes full responsibility.')
})

Then('the briefing pack carries no per-value unverified tags', async ({ page }) => {
  await expect(page.getByRole('dialog', { name: 'Briefing Pack preview' })).not.toContainText('[UNVERIFIED]')
})

When('the pilot requests the PDF download of the briefing pack', async ({ page }) => {
  await page.getByRole('button', { name: 'Download PDF' }).click()
})

Then('the PDF download is blocked pending acknowledgment of unverified data', async ({ page }) => {
  const gate = page.getByRole('alertdialog')
  await expect(gate).toContainText('CRIT-UI-001')
  await expect(gate).toContainText('The PDF download proceeds only after acknowledgment')
})

let downloadedPdfText = ''
let downloadedPdfPath = ''
When('the pilot acknowledges the unverified data for the PDF download', async ({ page, $testInfo }) => {
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Acknowledge unverified data and download PDF' }).click()
  const file = await download
  const path = $testInfo.outputPath(file.suggestedFilename())
  await file.saveAs(path)
  downloadedPdfPath = path
  await $testInfo.attach('Briefing pack PDF', { path, contentType: 'application/pdf' })
  downloadedPdfText = execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ')
})

When('the pilot downloads the briefing pack PDF without any warning', async ({ page, $testInfo }) => {
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF' }).click()
  const file = await download
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  const path = $testInfo.outputPath(file.suggestedFilename())
  await file.saveAs(path)
  downloadedPdfText = execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ')
})

Then('the downloaded PDF has at most {int} pages', async ({ page: _page }, limit: number) => {
  const pages = Number(/^Pages:\s+(\d+)/m.exec(execFileSync('pdfinfo', [downloadedPdfPath], { encoding: 'utf8' }))?.[1])
  expect(pages).toBeGreaterThan(1)
  expect(pages).toBeLessThanOrEqual(limit)
})

const pdfPageText = (n: number) => execFileSync('pdftotext', ['-f', String(n), '-l', String(n), '-layout', downloadedPdfPath, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ')

Then('page one of the downloaded PDF states {string}', async ({ page: _page }, text: string) => {
  expect(pdfPageText(1)).toContain(text)
})

Then('page one of the downloaded PDF does not state {string}', async ({ page: _page }, text: string) => {
  expect(pdfPageText(1)).not.toContain(text)
})

Then('the appendix of the downloaded PDF follows the decision view', async ({ page: _page }) => {
  const text = [1, 2, 3].map(pdfPageText).join(' ')
  expect(text.indexOf('Appendix')).toBeGreaterThan(text.indexOf('Runway'))
  expect(text.indexOf('Loading', text.indexOf('Appendix'))).toBeGreaterThan(text.indexOf('Appendix'))
})

Then('the downloaded PDF does not state {string}', async ({ page: _page }, text: string) => {
  expect(downloadedPdfText).not.toContain(text)
})

Then('the downloaded PDF states {string}', async ({ page: _page }, text: string) => {
  expect(downloadedPdfText).toContain(text)
})

// ─── Rejected station entry (#1213) ────────────────────────────────────────

When('the pilot enters the ambiguous value {string} for {string}', async ({ page }, value: string, label: string) => {
  const input = page.locator('.mass-station-input').getByLabel(label, { exact: true })
  await input.fill(value)
  await input.blur()
})

Then('the steppers of {string} are unavailable', async ({ page }, label: string) => {
  const station = page.locator('.mass-station-input').filter({ has: page.getByLabel(label, { exact: true }) })
  for (const name of [/^Decrease/, /^Increase/]) {
    const buttons = station.getByRole('button', { name })
    await expect(buttons).toHaveCount(2)
    for (const button of await buttons.all()) await expect(button).toBeDisabled()
  }
})

Then('{string} still shows {string} with its error', async ({ page }, label: string, value: string) => {
  const input = page.locator('.mass-station-input').getByLabel(label, { exact: true })
  await expect(input).toHaveValue(value)
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await page.waitForTimeout(3000)
  await expect(input).toHaveValue(value)
  await expect(page.locator('.mass-station-input').filter({ has: page.getByLabel(label, { exact: true }) }).getByRole('alert')).toBeVisible()
})

Then(
  'the load station table lists {string} and {string} but not {string}',
  async ({ page }, listed: string, alsoListed: string, absent: string) => {
    const table = page.getByTestId('load-station-table')
    await expect(table.getByRole('columnheader')).toHaveText([
      'Station', 'Mass (kg)', 'Arm (m)', 'Moment (kg·m)',
    ])
    await expect(table.getByRole('rowheader', { name: listed, exact: true })).toBeVisible()
    await expect(table.getByRole('rowheader', { name: alsoListed, exact: true })).toBeVisible()
    await expect(table.getByRole('rowheader', { name: absent, exact: true })).toHaveCount(0)
  },
)

When('the pilot shows the results in pounds and inches', async ({ page }) => {
  await chooseUnit(page, 'Result mass unit', 'lb')
  await chooseUnit(page, 'Result arm unit', 'in')
})

Then('the load station table is headed in pounds, inches and inch-pounds', async ({ page }) => {
  await expect(page.getByTestId('load-station-table').getByRole('columnheader')).toHaveText([
    'Station', 'Mass (lb)', 'Arm (in)', 'Moment (in-lb)',
  ])
})

Given('the pilot has saved the runway {string} {string} with source {string}', async ({ page }, aerodrome: string, designator: string, source: string) => {
  const record = { schemaVersion: 7, savedAt: '2026-11-12T10:00:00.000Z', runway: {
    aerodrome, icao: aerodrome, designator, tora: { value: 900, unit: 'm' }, lda: { value: 800, unit: 'm' }, fieldElevation: { value: 100, unit: 'm' },
    surface: { type: 'paved', condition: 'dry' }, source } }
  await page.evaluate((value) => localStorage.setItem('aerodash.performance.manual-runway.v1', value), JSON.stringify(record))
  await page.reload()
})

Then('the review lists the saved runway as unverified', async ({ page }) => {
  const review = page.getByRole('region', { name: 'Unverified data review' })
  await expect(review.getByRole('cell', { name: 'Airport runway · TORA' })).toBeVisible()
})

When('the pilot marks all as verified', async ({ page }) => {
  await page.getByRole('button', { name: 'Mark all as Verified' }).click()
})

Then('the briefing pack preview is invalidated without acknowledgment', async ({ page }) => {
  await expect(page.getByText('Preview invalidated')).toBeVisible()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
})

When('the pilot opens the briefing pack again', async ({ page }) => {
  await page.getByRole('button', { name: 'Back to preparation' }).click()
  await page.getByRole('button', { name: 'Briefing Pack' }).click()
})

Then('the saved runway is printed as verified and the aircraft profile stays unverified', async ({ page }) => {
  const sheet = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  const runway = sheet.locator('section[aria-label^="Departure:"]')
  await expect(runway).toContainText('verified')
  await expect(runway).not.toContainText(' · unverified')
  await expect(sheet).toContainText('Calculation based on unverified external data')
})

Then('the envelope chart is labelled in pounds and inches', async ({ page }) => {
  const chart = page.getByRole('img', { name: /^CG Envelope Chart.* lb/ })
  await expect(chart).toBeVisible()
  await expect(chart.getByText('CG Arm (in)', { exact: true })).toBeVisible()
  await expect(chart.getByText('Mass (lb)', { exact: true })).toBeVisible()
})
