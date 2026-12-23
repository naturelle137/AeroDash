import { expect, type Page } from '@playwright/test'
import { saveRunwayInputs, submitRunwayInputs } from '../../runway-save'

const runwayForm = (page: Page) => page.locator('form[aria-labelledby="manual-runway-heading"]')

/** Synthetic strip, only used when the scenario has not saved a runway yet. */
async function saveSyntheticRunway(page: Page) {
  const form = runwayForm(page)
  await form.evaluate((el) => el.querySelectorAll('details').forEach((details) => { details.open = true }))
  await form.getByLabel('ICAO location indicator', { exact: true }).fill('TEST')
  await form.getByLabel('Runway designator', { exact: true }).fill('09')
  await form.getByLabel('TORA unit', { exact: true }).selectOption('m')
  await form.getByLabel('TORA — takeoff run available', { exact: true }).fill('800')
  await form.getByLabel('LDA unit', { exact: true }).selectOption('m')
  await form.getByLabel('LDA — landing distance available', { exact: true }).fill('800')
  await form.getByLabel('Field elevation unit', { exact: true }).selectOption('ft')
  await form.getByLabel('Field elevation', { exact: true }).fill('100')
  await form.getByLabel('Surface type', { exact: true }).selectOption({ label: 'Paved' })
  await form.getByLabel('Surface condition', { exact: true }).selectOption({ label: 'Dry' })
  await saveRunwayInputs(form)
  await expect(form.getByRole('status').filter({ hasText: 'saved on this device' })).toBeVisible()
}

export type ObstacleEntry = { description: string; height: string; heightUnit: string; reference?: string; distance: string; distanceUnit: string }

/** Opens the obstacle editor of the manual runway panel and adds one filled row (not yet saved). */
export async function enterRunwayObstacle(page: Page, entry: ObstacleEntry) {
  const form = runwayForm(page)
  const editor = form.locator('details', { has: page.locator('fieldset.obstacles') })
  if (!(await editor.evaluate((el) => (el as HTMLDetailsElement).open))) await editor.locator('summary').first().click()
  await form.getByRole('button', { name: 'Add obstacle', exact: true }).click()
  const row = form.locator('[data-obstacle-editor]').last()
  await row.locator('input[id$="-description"]').fill(entry.description)
  await row.locator('input[id$="-height"]').fill(entry.height)
  await row.locator('select[id$="-height-unit"]').selectOption(entry.heightUnit)
  await row.locator('select[id$="-reference"]').selectOption(entry.reference ?? 'aerodrome')
  await row.locator('input[id$="-distance"]').fill(entry.distance)
  await row.locator('select[id$="-distance-unit"]').selectOption(entry.distanceUnit)
}

/** For entries that must not be stored: submits where a button exists, otherwise just lets the entry settle. */
export async function trySaveRunway(page: Page) {
  await submitRunwayInputs(runwayForm(page))
}

export async function saveRunway(page: Page) {
  await saveRunwayInputs(runwayForm(page))
}

/** Saves the obstacle with the runway, creating a synthetic runway first when none is saved. */
export async function declareObstacle(page: Page, entry: ObstacleEntry) {
  const form = runwayForm(page)
  if (!(await form.getByRole('region', { name: 'Saved manual runway', exact: true }).isVisible())) await saveSyntheticRunway(page)
  await enterRunwayObstacle(page, entry)
  await saveRunway(page)
  await expect(form.getByRole('status').filter({ hasText: 'saved on this device' })).toBeVisible()
}

export async function deleteAllObstacles(page: Page) {
  const form = runwayForm(page)
  while (await form.locator('[data-obstacle-editor]').count()) await form.getByRole('button', { name: /^Delete obstacle 1$/ }).click()
  await saveRunway(page)
  await expect(form.getByRole('status').filter({ hasText: 'saved on this device' })).toBeVisible()
}
