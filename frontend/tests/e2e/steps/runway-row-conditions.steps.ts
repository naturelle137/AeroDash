import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { saveRunwayInputs } from '../../runway-save'

const { When, Then } = createBdd()
const view = (page: Page) => page.getByTestId('decision-view')
const row = (page: Page, id: string) => view(page).getByTestId(`decision-row-runway-${id}`)
const pageOne = (page: Page) => page.getByTestId('decision-view-print').getByTestId('decision-block-runway')
const openFolds = (page: Page, selector: string) => page.locator(selector).first().evaluate((element) => {
  for (let fold = element.closest('details'); fold; fold = fold.parentElement?.closest('details') ?? null) fold.open = true
})

Then('the decision view marks the runway row {string} as {string}', async ({ page }, id: string, text: string) => {
  await expect(row(page, id)).toContainText(text)
})

Then('page one of the briefing pack marks the runway row {string} as {string}', async ({ page }, id: string, text: string) => {
  const label = id === 'tod' ? 'Takeoff distance to 50 ft' : 'Takeoff roll'
  await expect(pageOne(page).locator('tr[data-state]').filter({ hasText: label })).toContainText(text)
})

Then('the decision view reads the runway row {string} as {string}', async ({ page }, id: string, text: string) => {
  await expect(row(page, id)).toHaveAttribute('data-state', 'missing')
  await expect(row(page, id)).toContainText(text)
})

Then('the runway row {string} links to the field {string}', async ({ page }, id: string, field: string) => {
  await expect(row(page, id).getByRole('link')).toHaveAttribute('href', `#${field}`)
})

Then('Flight Prep shows no raw validation code', async ({ page }) => {
  await expect(page.locator('[data-notification="ERR-SYS-001"]')).toHaveCount(0)
})

When('the pilot stores a magnetic runway bearing without variation and enters a true wind', async ({ page }) => {
  const form = page.locator('form[aria-labelledby="manual-runway-heading"]')
  await openFolds(page, 'form[aria-labelledby="manual-runway-heading"]')
  await form.locator('details').evaluateAll(all => all.forEach(element => { (element as HTMLDetailsElement).open = true }))
  await form.getByLabel('Bearing of this runway (optional, °, 1–360)', { exact: true }).fill('270')
  await form.locator('#manual-runway-bearing-reference').selectOption('magnetic')
  await saveRunwayInputs(form)
  await openFolds(page, '#weather-wind-direction')
  await page.locator('#weather-wind-direction').fill('330')
  await page.locator('#weather-wind-reference').selectOption('true')
  await page.locator('#weather-wind-speed').fill('20')
})

When('the pilot follows the link of the runway row {string}', async ({ page }, id: string) => {
  await row(page, id).getByRole('link').click()
})

Then('the aircraft editor shows its POH corrections', async ({ page }) => {
  await expect(page).toHaveURL(/\/fleet\/[^/]+\/edit\?section=poh-corrections/)
  await expect(page.getByTestId('poh-phase-takeoff')).toBeVisible()
})

When('the pilot plans a flight to the saved runway {string} {string} with destination QNH {string} hPa and temperature {string} °C',
  async ({ page }, aerodrome: string, designator: string, qnh: string, temperature: string) => {
    await page.locator('#flight-local').uncheck()
    const select = page.locator('#flight-destination')
    const value = await select.locator('option').evaluateAll(
      (options, wanted) => (options as HTMLOptionElement[]).find(o => o.textContent?.includes(wanted))?.value ?? '', `${aerodrome} runway ${designator}`)
    expect(value).not.toBe('')
    await select.selectOption(value)
    await openFolds(page, '#weather-destination-qnh')
    await page.locator('#weather-destination-qnh').fill(qnh)
    await page.locator('#weather-destination-temperature').fill(temperature)
    // Departure runway: the one saved last stays the current one; make it the departure explicitly.
    const departure = page.locator('#flight-departure')
    const first = await departure.locator('option').evaluateAll(
      (options) => (options as HTMLOptionElement[]).find(o => o.textContent?.includes('EDXA'))?.value ?? '')
    if (first) await departure.selectOption(first)
  })

Then('the runway conditions of the {string} group name {string} and {string}', async ({ page }, group: string, place: string, surface: string) => {
  const note = view(page).getByTestId(`decision-conditions-runway-${group === 'takeoff' ? 'tor' : 'ld'}`)
  await expect(note).toContainText(place)
  await expect(note).toContainText('PA')
  await expect(note).toContainText('temperature')
  await expect(note).toContainText(surface)
})

Then('the shared runway line names neither pressure altitude nor surface', async ({ page }) => {
  const captions = view(page).getByTestId('decision-block-runway').locator('.decision-block__caption')
  await expect(captions).not.toContainText(/PA |surface /)
})

Then('page one of the briefing pack names the {string} conditions {string}', async ({ page }, group: string, place: string) => {
  expect(group).toBe('landing')
  await expect(pageOne(page).locator('.decision-group-note').filter({ hasText: place })).toHaveCount(1)
})
