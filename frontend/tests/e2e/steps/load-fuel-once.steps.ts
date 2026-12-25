import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { answerValue } from '../../fixtures/answers'

const { When, Then } = createBdd()

/** Visible text of a step without the chart, whose labels are drawn, not stated. */
const stepText = (page: Page, id: string) => page.locator(`#${id}`).evaluate((root) => {
  const copy = root.cloneNode(true) as HTMLElement
  copy.querySelectorAll('svg, [role="note"], select').forEach((element) => element.remove())
  return (copy.textContent ?? '').replace(/\s+/g, ' ')
})

When('the pilot enters {int} minutes to the alternate', async ({ page }, minutes: number) => {
  await page.getByLabel('Time to alternate (min)', { exact: true }).fill(String(minutes))
})

Then('the Fuel step shows one surplus', async ({ page }) => {
  const margin = page.getByTestId('answer-row-fuel-fuel').locator('.decision-row__difference')
  await expect(margin).toHaveText(/to spare$/)
  const text = await stepText(page, 'prep-card-fuel')
  expect(text.match(/to spare|short by|Remaining after|Fuel shortfall/g)).toEqual(['to spare'])
  await expect(page.getByTestId('arrival-fuel')).toHaveCount(1)
})

Then('the Load step states each mass once', async ({ page }) => {
  const text = await stepText(page, 'prep-card-mb')
  for (const row of ['tom', 'landing-mass', 'cg-takeoff', 'cg-landing']) {
    const value = (await answerValue(page, 'load', row).innerText()).trim()
    expect(text.split(value).length - 1, `${row} ${value}`).toBe(1)
  }
  await expect(page.getByRole('img', { name: /^CG Envelope Chart/ })).toBeVisible()
})

const phoneHeight = async (page: Page, id: string, most: number) => {
  if (page.viewportSize()!.width !== 390) return
  const height = await page.locator(`#${id}`).evaluate((element) => element.getBoundingClientRect().height)
  expect(height).toBeLessThanOrEqual(most)
}

Then('the Fuel step is at most {int} pixels tall on a phone', async ({ page }, most: number) => {
  await phoneHeight(page, 'prep-card-fuel', most)
})

Then('the Load step is at most {int} pixels tall on a phone', async ({ page }, most: number) => {
  await phoneHeight(page, 'prep-card-mb', most)
})

Then('the step evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const viewport = page.viewportSize()!
  for (const [step, id] of [['load', 'prep-card-mb'], ['fuel', 'prep-card-fuel']] as const) {
    const height = await page.locator(`#${id}`).evaluate((element) => Math.round(element.getBoundingClientRect().height))
    // A tall viewport keeps the bars fixed to the screen edge out of the picture.
    await page.setViewportSize({ width: viewport.width, height: 2600 })
    const path = $testInfo.outputPath(`${step}-${name}.png`)
    await page.locator(`#${id}`).screenshot({ path, animations: 'disabled' })
    await $testInfo.attach(`${step}-${name}`, { path, contentType: 'image/png' })
    await page.setViewportSize(viewport)
    $testInfo.annotations.push({ type: 'height', description: `${step} ${name} ${height}` })
  }
})
