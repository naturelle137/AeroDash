import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { saveRunwayInputs } from '../../runway-save'

const { Given, When, Then } = createBdd()

const view = (page: Page) => page.getByTestId('decision-view')
const direction = (page: Page, designator: string) => view(page).getByTestId(`decision-direction-${designator}`)
const toggle = (page: Page, designator: string) => direction(page, designator).locator('button[aria-expanded]')

/** Each saved runway becomes the departure; the earlier ones stay in the library, so the last one is planned. */
Given('the pilot saves departure {string} runway {string} with TORA {string} m, runway {string} without a slope and runway {string} with TORA {string} m', async ({ page }, icao: string, short: string, shortTora: string, level: string, planned: string, tora: string) => {
  const form = page.getByRole('form', { name: 'Manual runway' })
  for (const [designator, length, slope] of [[short, shortTora, '0'], [level, tora, ''], [planned, tora, '0']] as const) {
    await form.locator('#manual-runway-icao').fill(icao)
    await form.locator('#manual-runway-designator').fill(designator)
    await form.locator('#manual-runway-bearing').fill(String(Number(designator) * 10))
    await form.locator('#manual-runway-bearing-reference').selectOption('true')
    await form.locator('#manual-runway-tora').fill(length)
    await form.locator('#manual-runway-lda').fill(length)
    // The direction selected for the earlier runway would ask for a percentage.
    await form.locator('#manual-runway-slope').fill(slope)
    if (!slope) await form.locator('#manual-runway-slope-direction').selectOption('')
    await form.locator('#manual-runway-elevation').fill('300')
    await form.locator('#manual-runway-surface-type').selectOption('paved')
    await form.locator('#manual-runway-surface-condition').selectOption('dry')
    await saveRunwayInputs(form)
    await expect(page.locator('#flight-departure option:checked')).toHaveText(`${icao} runway ${designator}`)
  }
})

Given('the pilot enters departure wind from {string} degrees true at {string} kt', async ({ page }, from: string, speed: string) => {
  await page.locator('#weather-wind-direction').fill(from)
  await page.locator('#weather-wind-speed').fill(speed)
  await page.locator('#weather-wind-reference').selectOption('true')
})

Then('the planned takeoff runway is {string}', async ({ page }, place: string) => {
  await expect(view(page).getByTestId('decision-block-runway').locator('h3')).toHaveText(`Runway: ${place}`)
})

Then('the takeoff direction {string} is closed and reads {string}', async ({ page }, designator: string, text: string) => {
  await expect(toggle(page, designator)).toHaveAttribute('aria-expanded', 'false')
  await expect(toggle(page, designator)).toContainText(text)
})

When('the pilot opens the takeoff direction {string}', async ({ page }, designator: string) => {
  await toggle(page, designator).click()
})

Then('the takeoff direction {string} answers {string} with {string}', async ({ page }, designator: string, limit: string, wind: string) => {
  const entry = direction(page, designator)
  await expect(entry).toContainText(wind)
  await expect(entry.locator('[data-testid^="decision-row-"][data-testid$="-tor"]')).toBeVisible()
  await expect(entry.locator('[data-testid^="decision-row-"][data-testid$="-tod"]')).toContainText(limit)
  await expect(entry.locator('[data-testid^="decision-row-"][data-testid$="-tod"]')).toHaveAttribute('data-state', 'failing')
})

When('the pilot plans with takeoff direction {string}', async ({ page }, designator: string) => {
  await direction(page, designator).getByRole('button', { name: `Plan with this runway: ${designator}` }).click()
})

Then('the other takeoff directions are marked as calculated without typed entries', async ({ page }) => {
  await expect(view(page).getByTestId('decision-other-directions')).toContainText('Calculated without the entries typed for the planned runway.')
})

Then('the takeoff headwind and slope entries are empty', async ({ page }) => {
  await expect(page.locator('#performance-takeoff-headwind')).toHaveValue('')
  await expect(page.locator('#performance-takeoff-slope')).toHaveValue('')
})

Then('the departure directions are captured as {string}', async ({ page, $testInfo }, name: string) => {
  // Fixed and sticky chrome would be drawn over the middle of a tall picture.
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('body *').forEach((element) => {
    if (['fixed', 'sticky'].includes(getComputedStyle(element).position)) element.style.position = 'static'
  }))
  const directory = process.env.DEPARTURE_EVIDENCE_DIR
  const path = directory ? `${directory}/${name}.png` : $testInfo.outputPath(`${name}.png`)
  await view(page).screenshot({ path, animations: 'disabled' })
  await $testInfo.attach(name, { path, contentType: 'image/png' })
})

Then('the takeoff pairs of the planned runway read {string}', async ({ page }, text: string) => {
  for (const id of ['tor', 'tod']) await expect(view(page).getByTestId(`decision-row-runway-${id}`)).toContainText(text)
})

When('the pilot follows the missing takeoff roll', async ({ page }) => {
  await view(page).getByTestId('decision-row-runway-tor').getByRole('link').click()
})

Then('the slope of runway {string} is ready to be entered', async ({ page }, designator: string) => {
  await expect(page.locator('#manual-runway-slope')).toBeFocused()
  await expect(page.locator('#manual-runway-slope')).toHaveValue('')
  await expect(page.locator('#manual-runway-designator')).toHaveValue(designator)
})

When('the pilot types slope {string} without its direction', async ({ page }, slope: string) => {
  await page.locator('#manual-runway-slope').fill(slope)
})

Then('the runway form refuses to leave the typed runway {string}', async ({ page }, designator: string) => {
  await expect(page.locator('#manual-runway-notice')).toBeInViewport()
  await expect(page.locator('#manual-runway-notice')).toContainText('Save or discard')
  await expect(page.locator('#manual-runway-designator')).toHaveValue(designator)
})

Then('the refusal is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const path = $testInfo.outputPath(`${name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await $testInfo.attach(name, { path, contentType: 'image/png' })
})

When('the pilot enters slope {string} uphill for the runway in the form', async ({ page }, slope: string) => {
  await page.locator('#manual-runway-slope').fill(slope)
  await page.locator('#manual-runway-slope-direction').selectOption('up')
})

Then('the takeoff pairs of the planned runway are calculated', async ({ page }) => {
  for (const id of ['tor', 'tod']) await expect(view(page).getByTestId(`decision-row-runway-${id}`)).not.toHaveAttribute('data-state', 'missing')
})
