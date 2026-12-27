import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'
import { msg } from '../../fixtures/catalogue'
import { importAndVerify } from './profile-import-helpers'
import { saveRunwayInputs } from '../../runway-save'

const { When, Then } = createBdd()
const fuelBlock = (page: Page) => page.getByTestId('decision-view').getByTestId('decision-block-fuel')
const tank = (page: Page) => page.getByRole('textbox', { name: 'Synthetic tank', exact: true })
const estimate = (page: Page) => page.getByText(msg('en', 'mbp.station.estimated'))

When('I import and verify a synthetic POH profile for registration {string} with a payload station and a tank in litres',
  async ({ page }, registration: string) => {
    const base = testPohAircraft()
    await importAndVerify(page, {
      ...base, registration, status: 'draft', weighingReports: [{ ...base.weighingReports[0]!, bem: 750 }],
      loadPoints: [
        { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null },
        { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 150, defaultQuantity: 4, unit: 'L', allowableCategories: null, fuelTank: { unusableFuel: 4, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
      ],
    })
  })

When('the pilot completes an outbound flight from {string} {string} to {string} {string} with alternate {string} {string}',
  async ({ page }, from: string, fromRunway: string, to: string, toRunway: string, alternate: string, alternateRunway: string) => {
    const form = page.getByRole('form', { name: 'Manual runway', exact: true })
    // The runway saved last is the departure.
    for (const [aerodrome, designator] of [[alternate, alternateRunway], [to, toRunway], [from, fromRunway]]) {
      await form.evaluate((element) => {
        for (let fold = element.closest('details'); fold; fold = fold.parentElement?.closest('details') ?? null) fold.open = true
      })
      for (const [label, value] of [['ICAO location indicator', aerodrome], ['Runway designator', designator], ['TORA — takeoff run available', '2000'], ['LDA — landing distance available', '1500'], ['Field elevation', '300']]) {
        await form.getByLabel(label!, { exact: true }).fill(value!)
      }
      await form.getByLabel('Surface type', { exact: true }).selectOption('paved')
      await form.getByLabel('Surface condition', { exact: true }).selectOption('dry')
      await saveRunwayInputs(form)
      await expect(page.locator('#flight-departure option', { hasText: `${aerodrome} runway ${designator}` })).toHaveCount(1)
    }
    await page.locator('#flight-datetime').fill('2026-12-24T09:30')
    await page.locator('#flight-local').uncheck()
    await selectRunway(page, 'destination', `${to} runway ${toRunway}`)
    await selectRunway(page, 'alternate', `${alternate} runway ${alternateRunway}`)
    await page.getByRole('textbox', { name: 'Synthetic payload', exact: true }).fill('80')
    await tank(page).fill('90')
    await tank(page).blur()
    const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
    await fuel.getByLabel('Planning method').selectOption('duration')
    await fuel.getByLabel('Planned average consumption unit').selectOption('kg')
    for (const [label, value] of [['Planned average consumption (kg/h)', '20'], ['Planned flight duration (min)', '60'], ['Reserve duration (min)', '30'], ['Time to alternate (min)', '15']]) {
      await fuel.getByLabel(label!, { exact: true }).fill(value!)
    }
    await enterConditions(page, 'weather', { temperature: '10', direction: '270', speed: '5', qnh: '1013' })
    await enterConditions(page, 'weather-destination', { temperature: '14', direction: '240', speed: '8', qnh: '1009' })
    await expect(fuelBlock(page)).toContainText('61.9 kg')
  })

async function selectRunway(page: Page, leg: string, label: string): Promise<void> {
  const select = page.locator(`#flight-${leg}`)
  const value = await select.locator('option').evaluateAll(
    (options, wanted) => (options as HTMLOptionElement[]).find(o => o.textContent?.includes(wanted))?.value ?? '', label)
  expect(value).not.toBe('')
  await select.selectOption(value)
}

async function enterConditions(page: Page, prefix: string, c: { temperature: string; direction: string; speed: string; qnh: string }): Promise<void> {
  await page.locator(`#${prefix}-temperature`).fill(c.temperature)
  await page.locator(`#${prefix}-wind-direction`).fill(c.direction)
  await page.locator(`#${prefix}-wind-speed`).fill(c.speed)
  await page.locator(`#${prefix}-qnh`).fill(c.qnh)
}

When('the pilot plans the return flight', async ({ page }) => {
  await page.getByTestId('plan-return').click()
  await expect(page.getByTestId('return-status')).toHaveText(msg('en', 'mbp.return.done'))
})

Then('the flight runs from {string} to {string} with alternate {string}', async ({ page }, from: string, to: string, alternate: string) => {
  for (const [leg, aerodrome] of [['departure', from], ['destination', to], ['alternate', alternate]]) {
    await expect(page.locator(`#flight-${leg} option:checked`)).toContainText(aerodrome!)
  }
})

Then('the load is kept and the tank holds the estimated {string} litres', async ({ page }, litres: string) => {
  await expect(page.getByRole('textbox', { name: 'Synthetic payload', exact: true })).toHaveValue('80')
  await expect(tank(page)).toHaveValue(litres)
  await expect(estimate(page)).toBeVisible()
})

Then('the tank holds {string} litres without an estimate mark', async ({ page }, litres: string) => {
  await expect(tank(page)).toHaveValue(litres)
  await expect(estimate(page)).toHaveCount(0)
  await expect(page.getByTestId('estimated-fuel-note')).toHaveCount(0)
})

Then('the fuel on board equals the arrival estimate {string} marked as estimated', async ({ page }, mass: string) => {
  const onBoard = page.getByTestId('answer-row-fuel-fuel').locator('.decision-row__value')
  await expect(onBoard).toContainText(mass)
  await expect(onBoard).toContainText('ESTIMATED')
  await expect(page.getByTestId('estimated-fuel-note')).toBeVisible()
})

Then('the departure conditions are those of the outbound destination, entered for {string}', async ({ page }, when: string) => {
  await expect(page.locator('#weather-temperature')).toHaveValue('14')
  await expect(page.locator('#weather-wind-direction')).toHaveValue('240')
  await expect(page.locator('#weather-wind-speed')).toHaveValue('8')
  await expect(page.locator('#weather-qnh')).toHaveValue('1009')
  await expect(page.getByTestId('carried-departure')).toContainText(when)
  for (const field of ['temperature', 'wind-direction', 'wind-speed', 'qnh']) {
    await expect(page.locator(`#weather-destination-${field}`)).toHaveValue('')
  }
})

When('the pilot enters the return destination conditions', async ({ page }) => {
  await enterConditions(page, 'weather-destination', { temperature: '12', direction: '270', speed: '5', qnh: '1011' })
})

Then('the fuel answer reads {string} with no further typing', async ({ page }, text: string) => {
  await expect(fuelBlock(page)).toContainText(text)
  await expect(fuelBlock(page)).toContainText('spare')
})

Then('the fuel answer counts {string}', async ({ page }, parts: string) => {
  await expect(fuelBlock(page)).toContainText(parts)
})

Then('the fuel answer reads {string} with no estimate mark', async ({ page }, text: string) => {
  await expect(fuelBlock(page)).toContainText(text)
  await expect(fuelBlock(page)).not.toContainText('ESTIMATED')
})

When('the pilot confirms the estimated fuel load', async ({ page }) => {
  await page.getByRole('button', { name: msg('en', 'mbp.station.confirmEstimate'), exact: true }).click()
})

When('the pilot sets the tank to {string} litres', async ({ page }, litres: string) => {
  await tank(page).fill(litres)
  await tank(page).blur()
})

When('the pilot opens the outbound flight', async ({ page }) => {
  await page.getByRole('button', { name: msg('en', 'mbp.return.showOutbound'), exact: true }).click()
})

When('the pilot opens the return flight', async ({ page }) => {
  await page.getByRole('button', { name: msg('en', 'mbp.return.showReturn'), exact: true }).click()
})

Then('no further return flight is offered', async ({ page }) => {
  await expect(page.getByTestId('switch-direction')).toBeVisible()
  await expect(page.getByTestId('plan-return')).toHaveCount(0)
})

Then('the departure still says its conditions were entered for {string}', async ({ page }, when: string) => {
  await expect(page.locator('#weather-temperature')).toHaveValue('14')
  await expect(page.getByTestId('carried-departure')).toContainText(when)
})

Then('the return flight evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const directory = process.env.RETURN_EVIDENCE_DIR
  for (const [suffix, selector] of [['tank', '.mb-layout__inputs'], ['weather', '#prep-card-weather'], ['summary', '#prep-card-summary']] as const) {
    await page.locator(selector).screenshot({ path: directory ? `${directory}/${name}-${suffix}.png` : $testInfo.outputPath(`${name}-${suffix}.png`) })
  }
})

When('the pilot asks to plan the return flight again', async ({ page }) => {
  await page.getByTestId('plan-return').click()
})

Then('the pilot is asked before the stored preparation {string} is replaced', async ({ page }, route: string) => {
  const dialog = page.getByRole('alertdialog', { name: msg('en', 'mbp.return.replaceTitle') })
  await expect(dialog).toContainText(route)
  const directory = process.env.RETURN_EVIDENCE_DIR
  if (directory) await page.screenshot({ path: `${directory}/return-replace-${page.viewportSize()!.width}.png` })
})

When('the pilot keeps the stored preparation', async ({ page }) => {
  await page.getByRole('button', { name: msg('en', 'ui.confirm.cancel'), exact: true }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
})
