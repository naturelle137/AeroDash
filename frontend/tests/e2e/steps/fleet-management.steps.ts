import { answerPart, answerValue } from '../../fixtures/answers'
import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'
import { chooseUnit } from '../../fixtures/unit-choice'
import { createBdd } from 'playwright-bdd'
import { AIRCRAFT_CATALOGUE } from '../../../src/modules/mass-balance/data/aircraft-catalogue'
import { testPohAircraft } from '../../fixtures/poh-aircraft'
import { readStoredProfile, stageFleetSeed } from '../fixtures/fleet-seed'
import { fillStation } from './flight-preparation.steps'

const { Given, When, Then } = createBdd()

const takeoffMassBefore = new WeakMap<Page, number>()

function resultsRegion(page: Page) {
  return page.getByRole('region', { name: 'Calculation results' })
}

async function readTakeoffMass(page: Page): Promise<number> {
  const text = await answerValue(page, 'load', 'tom').innerText()
  return Number(text.replace(/[^\d.]/g, ''))
}

const limitText = (kg: number) => `MTOM ${kg.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`

// ─── When steps — Certification category switch (UJ-A-003) ─────────────────

When('loads a pilot, a rear passenger, and training fuel', async ({ page }) => {
  await fillStation(page, 'Front Seats', '90')
  await fillStation(page, 'Rear Seats', '110')
  await fillStation(page, 'Fuel Tanks', '100')
  await expect(resultsRegion(page)).toBeVisible()
  takeoffMassBefore.set(page, await readTakeoffMass(page))
})

When('loads a heavy front-seat load and training fuel', async ({ page }) => {
  await fillStation(page, 'Front Seats', '180')
  await fillStation(page, 'Fuel Tanks', '100')
})

When(
  'the pilot switches the certification category to {string}',
  async ({ page }, category: string) => {
    await page.getByLabel('Certification category', { exact: true }).selectOption(category)
  },
)

// ─── Then steps — Certification category switch (UJ-A-003) ─────────────────

Then('the takeoff mass limit reflects the selected category', async ({ page }) => {
  const registration = (await page.locator('.aircraft-label').innerText()).trim()
  const category = await page.getByLabel('Certification category', { exact: true }).inputValue()
  const aircraft = AIRCRAFT_CATALOGUE.find((a) => registration.includes(a.registration))
  const limit = aircraft?.certificationCategories.find((c) => c.category === category)
  expect(limit, `${registration} has no "${category}" category in the catalogue`).toBeDefined()
  // Catalogue limits are kg; the answer floors to 0.1 kg.
  await expect(answerPart(page, 'load', 'tom', 'limit')).toHaveText(limitText(limit!.maxTakeoffMass))
})

Then('the rear seat station is available for loading', async ({ page }) => {
  await expect(page.locator('.mass-station-input').getByLabel('Rear Seats', { exact: true })).toBeVisible()
})

Then('the rear seat station is not available for loading', async ({ page }) => {
  await expect(page.locator('.mass-station-input').getByLabel('Rear Seats', { exact: true })).toHaveCount(0)
})

Then('the baggage areas are available but left empty', async ({ page }) => {
  for (const name of ['Baggage Area 1', 'Baggage Area 2']) {
    const input = page.locator('.mass-station-input').getByLabel(name, { exact: true })
    await expect(input).toBeVisible()
    await expect(input).toHaveValue(/^0([.,]0*)?$/)
  }
})

Then('the takeoff mass no longer includes the rear passenger', async ({ page }) => {
  const before = takeoffMassBefore.get(page)
  expect(before, 'takeoff mass before the category switch was not recorded').toBeDefined()
  await expect.poll(() => readTakeoffMass(page)).toBeCloseTo(before! - 110, 1)
  // Draft seeds cap the state at WARNING; CRITICAL here means the CG left the active envelope.
  await expect(page.getByRole('img', { name: /CG Envelope Chart — (SAFE|WARNING), TOM/ })).toBeVisible()
})

Then('the rear seat station keeps the rear passenger', async ({ page }) => {
  await expect(page.locator('.mass-station-input').getByLabel('Rear Seats', { exact: true })).toHaveValue('110')
  await expect.poll(() => readTakeoffMass(page)).toBeCloseTo(takeoffMassBefore.get(page)!, 1)
})

// ─── Draft → Verified → Draft (UJ-A-001) ───────────────────────────────────

When('the pilot enters a synthetic five-point CG envelope', async ({ page }) => {
  await page.getByRole('button', { name: '+ Add Point' }).click()
  const points = [[35, 1500], [35, 2000], [38, 2600], [47, 2600], [47, 1500]]
  for (const [i, [arm, mass]] of points.entries()) {
    await page.getByLabel(new RegExp(`^Arm for point ${i + 1}`)).fill(String(arm))
    await page.getByLabel(new RegExp(`^Mass for point ${i + 1}`)).fill(String(mass))
  }
})

Then('the envelope points are labelled in {string} and {string}', async ({ page }, mass: string, arm: string) => {
  await expect(page.getByRole('columnheader', { name: `Mass (${mass})` })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: `Arm (${arm})` })).toBeVisible()
})

Then('the preparation warns that a Draft profile is active', async ({ page }) => {
  await expect(page.getByTestId('state-banner')).toContainText('Draft Profile Active')
})

When('the pilot signs off {string} against the POH', async ({ page }, registration: string) => {
  await page.getByRole('button', { name: `Verify ${registration}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic test only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
})

Then('the editor states that saving returns the profile to Draft', async ({ page }) => {
  await expect(page.getByText(/Saving will convert it back to a\s+Draft/)).toBeVisible()
})

Then('{string} is stored as an unsigned Draft with MTOM {int}', async ({ page }, registration: string, mtom: number) => {
  const stored = await readStoredProfile(page, registration)
  expect(stored).toMatchObject({ status: 'draft', certificationCategories: [{ mtom }] })
  expect(stored).not.toHaveProperty('verification.verifiedBy')
})

// ─── Mixed-unit fleet (UJ-A-002) ───────────────────────────────────────────

/** Fictional wiring vectors on top of the shared test aircraft; never POH data. */
function syntheticAircraft(index: number, registration: string, imperial = false) {
  const massUnit = imperial ? 'lb' : 'kg'
  const arm = imperial ? 40 : 1
  const station = (name: string, kind: 'occupant' | 'baggage', unit: string) => ({
    name, kind, ...(kind === 'occupant' ? { occupancy: 'required' as const } : {}), arm, armLookup: [],
    operationalLimit: 1000, defaultQuantity: 0, unit, allowableCategories: null, fuelTank: null,
  })
  const profile = testPohAircraft()
  return {
    ...profile,
    id: `00000000-0000-4000-a000-00000000145${index}`,
    registration,
    status: 'draft' as const,
    sourceUnit: imperial ? 'lb-in' : 'kg',
    weighingReports: [{ ...profile.weighingReports[0]!, bem: imperial ? 1700 : 500, emptyCg: arm }],
    certificationCategories: imperial
      ? [{ category: 'Normal' as const, mtom: 2600, maxZeroFuelMass: null, graphType: 'arm' as const, envelope: [
          { mass: 1500, armOrMoment: 35 }, { mass: 2600, armOrMoment: 35 },
          { mass: 2600, armOrMoment: 47 }, { mass: 1500, armOrMoment: 47 },
        ] }]
      : profile.certificationCategories,
    loadPoints: [
      station('Seats', 'occupant', massUnit),
      station('Baggage', 'baggage', massUnit),
      { name: 'Fuel Tank', kind: 'fuel' as const, arm, armLookup: [], operationalLimit: 100, defaultQuantity: 0,
        unit: imperial ? 'USG' : 'L', allowableCategories: null,
        fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL' as const], burnSequences: [] } },
    ],
  }
}

Given('the fleet holds a synthetic metric and a synthetic imperial test aircraft', async ({ page }) => {
  stageFleetSeed(page, syntheticAircraft(1, 'D-TMET'), syntheticAircraft(2, 'D-TIMP', true))
})

When('the pilot loads {string} at {string}', async ({ page }, value: string, station: string) => {
  await fillStation(page, station, value)
})

Then('station {string} is entered in {string}', async ({ page }, station: string, unit: string) => {
  const field = page.locator('.mass-station-input', { has: page.getByLabel(station, { exact: true }) })
  await expect(field.locator('.mass-station-input__unit')).toHaveText(unit)
})

Then('every mass and balance result is labelled {string} or {string}', async ({ page }, mass: string, arm: string) => {
  const answer = page.getByTestId('answer-load')
  await expect(answer.locator('.decision-row__value').first()).toBeVisible()
  const texts = await answer.locator('.decision-row__value, .decision-row__limit').allInnerTexts()
  expect(texts.length).toBeGreaterThan(3)
  for (const text of texts) expect(text.trim()).toMatch(new RegExp(` (?:${mass}|${arm})$`))
})

When('the pilot chooses result units {string} and {string}', async ({ page }, mass: string, arm: string) => {
  await chooseUnit(page, 'Result mass unit', mass)
  await chooseUnit(page, 'Result arm unit', arm)
})

Then('the takeoff mass limit reads {string}', async ({ page }, limit: string) => {
  const [value, unit] = limit.split(' ')
  await expect(answerPart(page, 'load', 'tom', 'limit')).toHaveText(`MTOM ${Number(value).toLocaleString('en-US', { minimumFractionDigits: 1 })} ${unit}`)
})

Then('the CG envelope chart is labelled in {string} and {string}', async ({ page }, mass: string, arm: string) => {
  const chart = page.getByRole('img', { name: new RegExp(`^CG Envelope Chart — .*TOM [\\d.]+ ${mass}\\b`) })
  await expect(chart.locator('.axis-label')).toHaveText([`CG Arm (${arm})`, `Mass (${mass})`])
})

// ─── Battery-electric use and correction (UJ-A-004) ────────────────────────

Given('the fleet holds a synthetic electric and a synthetic combustion test aircraft', async ({ page }) => {
  const electric = syntheticAircraft(3, 'D-TELE')
  stageFleetSeed(
    page,
    { ...electric, powertrain: 'electric', batteryPack: { usableEnergyKwh: 24.8, reserveFloorKwh: 5 },
      loadPoints: electric.loadPoints.filter((lp) => lp.fuelTank === null) },
    syntheticAircraft(4, 'D-TCMB'),
  )
})

Then('the ICAO type designator is filled in as {string}', async ({ page }, icao: string) => {
  await expect(page.getByLabel('ICAO Type Designator', { exact: true })).toHaveValue(icao)
})

Then('the reserve floor is rejected and the pilot cannot continue', async ({ page }) => {
  await expect(page.getByRole('alert').filter({ hasText: /reserve/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /Continue/ })).toBeDisabled()
})

Then('energy planning is offered without fuel controls', async ({ page }) => {
  const card = page.getByRole('region', { name: 'Energy & Endurance', exact: true })
  await expect(card).toBeVisible()
  await expect(page.getByRole('region', { name: 'Fuel & Endurance', exact: true })).toHaveCount(0)
  await expect(card.getByLabel(/fuel type|burn sequence/i)).toHaveCount(0)
})

Then('fuel planning is offered', async ({ page }) => {
  await expect(page.getByRole('region', { name: 'Fuel & Endurance', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Energy & Endurance', exact: true })).toHaveCount(0)
})

Then('the powertrain is shown as {string} and cannot be changed', async ({ page }, label: string) => {
  await expect(page.locator('input[name="powertrain"]')).toHaveCount(0)
  await expect(page.getByLabel('Powertrain (read-only)')).toContainText(label)
})

When('the pilot sets the reserve floor to {string}', async ({ page }, value: string) => {
  await page.getByLabel('Reserve Floor (kWh)').fill(value)
  await page.getByLabel('Reserve Floor (kWh)').blur()
})

Then(
  '{string} is stored as electric with {float} kWh usable, {float} kWh reserve and no fuel tank',
  async ({ page }, registration: string, usableEnergyKwh: number, reserveFloorKwh: number) => {
    const stored = (await readStoredProfile(page, registration)) as { loadPoints: { fuelTank: unknown }[] }
    expect(stored).toMatchObject({ powertrain: 'electric', batteryPack: { usableEnergyKwh, reserveFloorKwh } })
    expect(stored.loadPoints.filter((lp) => lp.fuelTank !== null)).toEqual([])
  },
)
