import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

const fuel = (page: Page) => page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
const plan = (page: Page) => fuel(page).getByRole('region', { name: 'Fuel planning results', exact: true })
const UNIT_VALUES: Readonly<Record<string, string>> = { L: 'L', 'US gal': 'USG' }
const rows = ['Total endurance', 'Trip fuel', 'Required reserve fuel', 'Trip + reserve fuel']

// Per scenario: the first entry's results, kept to compare against the second.
const firstResults = new WeakMap<Page, string[]>()

// The label is the dt's own first text node; popover buttons inside the dt are ignored.
const readRows = async (page: Page) =>
  plan(page).locator('dl').first().evaluate((dl, labels) => labels.map(label => {
    const dt = [...dl.querySelectorAll('dt')].find(el => el.firstChild?.textContent?.trim() === label)
    return (dt?.nextElementSibling?.firstChild?.textContent ?? '').replace(/\s*\(.*?\)\s*/, '').trim()
  }), rows)

When('the pilot plans {int} minutes with {int} minutes reserve and a consumption of {string} per hour', async ({ page }, trip: number, reserve: number, entry: string) => {
  const [value, unit] = [entry.split(' ')[0]!, entry.split(' ').slice(1).join(' ')]
  await fuel(page).getByLabel('Planning method').selectOption('duration')
  await fuel(page).getByLabel('Planned average consumption unit').selectOption(UNIT_VALUES[unit]!)
  await fuel(page).getByLabel(`Planned average consumption (${UNIT_VALUES[unit] === 'USG' ? 'US gal' : unit}/h)`, { exact: true }).fill(value)
  await fuel(page).getByLabel('Planned flight duration (min)', { exact: true }).fill(String(trip))
  await fuel(page).getByLabel('Reserve duration (min)', { exact: true }).fill(String(reserve))
})

Then('the fuel plan shows the fuel mass and endurance', async ({ page }) => {
  await expect(plan(page)).toContainText('Total endurance')
  const results = await readRows(page)
  expect(results.every(Boolean)).toBe(true)
  firstResults.set(page, results)
})

Then('the fuel plan shows the same fuel mass and endurance', async ({ page }) => {
  await expect(plan(page)).toContainText('Total endurance')
  expect(await readRows(page)).toEqual(firstResults.get(page))
})

Then('fuel unit evidence is captured at {int} pixels', async ({ page, $testInfo }, width: number) => {
  await $testInfo.attach(`fuel-units-${width}`, { body: await fuel(page).screenshot(), contentType: 'image/png' })
})
