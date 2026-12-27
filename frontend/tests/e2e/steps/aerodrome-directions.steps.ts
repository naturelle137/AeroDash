import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then } = createBdd()

Given('the pilot works on a {int} pixel wide screen in Flight Preparation', async ({ page }, width: number) => {
  await page.setViewportSize({ width, height: 1000 })
  await page.goto('/mass-balance')
})

Given('the pilot has saved runway {string} of aerodrome {string} with bearing {string}, slope {string} {string} and elevation {string}', async ({ page }, designator: string, icao: string, bearing: string, slope: string, direction: string, elevation: string) => {
  const form = page.getByRole('form', { name: 'Manual runway' })
  await form.locator('#manual-runway-icao').fill(icao)
  await form.locator('#manual-runway-designator').fill(designator)
  await form.locator('#manual-runway-bearing').fill(bearing)
  await form.locator('#manual-runway-tora').fill('900')
  await form.locator('#manual-runway-slope').fill(slope)
  await form.locator('#manual-runway-slope-direction').selectOption(direction)
  await form.locator('#manual-runway-elevation').fill(elevation)
  await form.locator('#manual-runway-surface-type').selectOption('paved')
  await form.locator('#manual-runway-surface-condition').selectOption('dry')
  // LDA last: Flight Preparation stores the runway as soon as it is complete.
  await form.locator('#manual-runway-lda').fill('800')
  await expect(form.getByLabel('Saved manual runway')).toBeVisible()
})

When('the pilot adds the opposite direction', async ({ page }) => {
  await page.getByTestId('add-opposite').click()
})

Then('the shared values are filled in for runway {string} with bearing {string}', async ({ page }, designator: string, bearing: string) => {
  const form = page.getByRole('form', { name: 'Manual runway' })
  await expect(form.locator('#manual-runway-icao')).toHaveValue('TEST')
  await expect(form.locator('#manual-runway-designator')).toHaveValue(designator)
  await expect(form.locator('#manual-runway-bearing')).toHaveValue(bearing)
  await expect(form.locator('#manual-runway-elevation')).toHaveValue('500')
  await expect(form.locator('#manual-runway-surface-type')).toHaveValue('paved')
  await expect(form.locator('#manual-runway-surface-condition')).toHaveValue('dry')
})

Then('the declared distances and the slope direction are still empty', async ({ page }) => {
  for (const id of ['tora', 'toda', 'lda', 'slope-direction']) await expect(page.locator(`#manual-runway-${id}`)).toHaveValue('')
})

When('the pilot saves the opposite direction with TORA {string}, LDA {string} and slope {string}', async ({ page }, tora: string, lda: string, direction: string) => {
  const form = page.getByRole('form', { name: 'Manual runway' })
  await form.locator('#manual-runway-tora').fill(tora)
  await form.locator('#manual-runway-lda').fill(lda)
  await form.locator('#manual-runway-slope-direction').selectOption(direction)
  await form.getByRole('button', { name: 'Save opposite direction' }).click()
  await expect(form.getByText('Opposite direction saved to the library')).toBeVisible()
})

When('the pilot tries to save it for aerodrome {string} with TORA {string}, LDA {string} and slope {string}', async ({ page }, icao: string, tora: string, lda: string, direction: string) => {
  const form = page.getByRole('form', { name: 'Manual runway' })
  await form.locator('#manual-runway-icao').fill(icao)
  await form.locator('#manual-runway-tora').fill(tora)
  await form.locator('#manual-runway-lda').fill(lda)
  await form.locator('#manual-runway-slope-direction').selectOption(direction)
  await form.getByRole('button', { name: 'Save opposite direction' }).click()
})

Then('the save is refused because the aerodrome differs', async ({ page }) => {
  await expect(page.getByText('The opposite direction belongs to the same aerodrome.')).toBeInViewport()
  await expect(page.getByTestId('opposite-entry')).toBeVisible()
  await expect(page.locator('#flight-departure optgroup option')).toHaveCount(1)
})

Then('both runway directions of {string} can be selected for the departure', async ({ page }, icao: string) => {
  const options = page.locator(`#flight-departure optgroup[label^="${icao}"] option`)
  await expect(options).toHaveCount(2)
})

Then('the departure on runway {string} shows elevation {string}, TORA {string} and LDA {string}', async ({ page }, designator: string, elevation: string, tora: string, lda: string) => {
  await page.locator('#flight-departure').selectOption({ label: `TEST runway ${designator}` })
  const departure = page.getByTestId('flight-leg-departure')
  for (const text of [`elevation ${elevation}`, `TORA ${tora}`, `LDA ${lda}`]) await expect(departure).toContainText(text)
})

Then('the aerodrome evidence is captured as {string}', async ({ page }, name: string) => {
  const directory = process.env.AERODROME_EVIDENCE_DIR
  if (!directory) return
  // Fixed and sticky chrome would be drawn over the middle of a tall picture.
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('body *').forEach((element) => {
    const { position } = getComputedStyle(element)
    if (position === 'fixed' || position === 'sticky') element.style.position = 'static'
  }))
  // The opposite entry is shown from its heading to its distances; the result shows the selectors.
  const target = name.startsWith('opposite-') ? page.getByRole('form', { name: 'Manual runway' }) : page.locator('#prep-card-flight .legs')
  await target.screenshot({ path: `${directory}/${name}.png`, animations: 'disabled' })
})
