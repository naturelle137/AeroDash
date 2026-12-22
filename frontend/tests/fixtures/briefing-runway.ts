import { expect, type Page } from '@playwright/test'

/** Synthetic declaration used to exercise the decision view, not real aviation data. */
export async function saveBriefingRunway(page: Page) {
  const runway = page.getByRole('form', { name: 'Manual runway', exact: true })
  for (const [label, value] of [['ICAO location indicator', 'TEST'], ['Runway designator', '18'], ['TORA — takeoff run available', '2000'], ['LDA — landing distance available', '2000'], ['Field elevation', '100']]) {
    await runway.getByLabel(label!, { exact: true }).fill(value!)
  }
  await runway.getByLabel('Surface type', { exact: true }).selectOption('paved')
  await runway.getByLabel('Surface condition', { exact: true }).selectOption('dry')
  await runway.getByRole('button', { name: 'Save runway inputs', exact: true }).click()
  await expect(runway.getByText('Manual runway inputs saved on this device.')).toBeVisible()
  for (const phase of ['takeoff', 'landing']) {
    await page.locator(`#performance-${phase}-headwind`).fill('0')
    await page.locator(`#performance-${phase}-slope`).fill('0')
  }
}
