import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'
import { importAndVerify } from './profile-import-helpers'

const { When, Then } = createBdd()
const row = (page: Page, id: string) => page.getByTestId('decision-view').getByTestId(`decision-row-runway-${id}`)

// Synthetic corrections prove wiring only; they are not POH data.
const rule = (percent: number, perUnits: number, appliesTo: 'ground-roll' | 'total' | 'all', reference: string) => ({ percent, perUnits, appliesTo, reference })
const PRESETS: Record<string, { takeoff: object; landing: object }> = {
  'headwind on the total distance': {
    takeoff: { headwind: rule(-10, 10, 'total', 'SYNTHETIC p. 1') },
    landing: { headwind: rule(-10, 10, 'total', 'SYNTHETIC p. 2') },
  },
  'tailwind on all distances': {
    takeoff: { tailwind: rule(10, 2, 'all', 'SYNTHETIC p. 3') },
    landing: { tailwind: rule(10, 2, 'all', 'SYNTHETIC p. 4') },
  },
  'tailwind on the total distance': {
    takeoff: { tailwind: rule(10, 2, 'total', 'SYNTHETIC p. 5') },
    landing: { tailwind: rule(10, 2, 'total', 'SYNTHETIC p. 6') },
  },
  'uphill slope on the total distance': {
    takeoff: { uphill: rule(10, 1, 'total', 'SYNTHETIC p. 7') },
    landing: { uphill: rule(-5, 1, 'total', 'SYNTHETIC p. 8') },
  },
}

When('I import and verify a synthetic POH profile for registration {string} with a payload station, a fuel tank and a {string} correction',
  async ({ page }, registration: string, preset: string) => {
    const base = testPohAircraft()
    await importAndVerify(page, {
      ...base, registration, icaoTypeDesignator: 'P208', status: 'draft', schemaVersion: 4,
      weighingReports: [{ ...base.weighingReports[0]!, bem: 750 }],
      loadPoints: [
        { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
        { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
      ],
      performanceCorrections: PRESETS[preset]!,
    } as never)
  })

Then('the decision view pairs the landing roll with {string}', async ({ page }, limit: string) => {
  const lr = row(page, 'lr')
  await expect(lr).toHaveAttribute('data-state', /^(ok|failing)$/)
  await expect(lr).toContainText(limit)
})

Then('the decision view reads the takeoff roll as {string}', async ({ page }, text: string) => {
  const tor = row(page, 'tor')
  await expect(tor).toHaveAttribute('data-state', 'missing')
  await expect(tor).toContainText(text)
})

Then('the decision view reads the landing roll as missing {string}', async ({ page }, text: string) => {
  const lr = row(page, 'lr')
  await expect(lr).toHaveAttribute('data-state', 'missing')
  await expect(lr).toContainText(text)
})
