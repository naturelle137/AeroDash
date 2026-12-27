import { expect, type Locator, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { fillStation } from './flight-preparation.steps'

const { When, Then } = createBdd()

const answer = (page: Page, block: string) => page.getByTestId(`answer-${block}`)
const summary = (page: Page, block: string) => page.getByTestId('decision-view').getByTestId(`decision-block-${block}`)
// Takeoff & landing leaves the caption lines that restate its inputs to the Briefing appendix, so the runway answer is compared by its rows.
const lines = (root: ReturnType<typeof answer>, rowsOnly = false) => root.locator(rowsOnly ? 'h3, li[data-state]' : 'h3, p, li').allInnerTexts()
  .then((texts) => texts.map((text) => text.replace(/\s+/g, ' ').trim()))

/** The answer as it read before the latest change, per page and block. */
const before = new WeakMap<Page, Record<string, string[]>>()
const remember = async (page: Page) => before.set(page, { load: await lines(answer(page, 'load')), fuel: await lines(answer(page, 'fuel')) })

When('the pilot notes the step answers', async ({ page }) => {
  await remember(page)
})

When('the pilot changes the trip duration to {int} minutes', async ({ page }, minutes: number) => {
  await remember(page)
  await page.getByLabel('Planned flight duration (min)', { exact: true }).fill(String(minutes))
})

Then('the {string} answer equals the Summary block', async ({ page }, block: string) => {
  const rowsOnly = block === 'runway'
  await expect.poll(async () => lines(answer(page, block), rowsOnly)).toEqual(await lines(summary(page, block), rowsOnly))
  expect((await lines(answer(page, block))).length).toBeGreaterThan(1)
})

/** Fully on screen and not hidden under the sticky header or the bottom bars. */
const uncovered = (target: Locator) => target.evaluate((el) => {
  const box = el.getBoundingClientRect()
  return [box.top + 2, box.bottom - 2].every((y) => el.contains(document.elementFromPoint(box.left + box.width / 2, y)))
})

/** The rows that must be beside the input; on a phone the fuel station sits between the baggage field and the CG rows. */
const CHANGED_ROWS: Record<string, readonly string[]> = { load: ['tom', 'landing-mass'], fuel: ['fuel'] }

Then('the {string} answer changed and shares the screen with the {string} input', async ({ page }, block: string, label: string) => {
  expect(await lines(answer(page, block))).not.toEqual(before.get(page)![block])
  const input = block === 'load'
    ? page.locator('.mass-station-input').getByLabel(label, { exact: true })
    : page.getByLabel(label, { exact: true })
  // The pilot at the input, scrolled to just below the sticky header.
  await input.evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 110, behavior: 'instant' }))
  await expect.poll(() => uncovered(input)).toBe(true)
  for (const id of CHANGED_ROWS[block]!) {
    const row = page.getByTestId(`answer-row-${block}-${id}`)
    await expect.poll(() => uncovered(row), { message: `${block} ${id} beside its input` }).toBe(true)
  }
  expect(await page.locator('body').evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})

When('the pilot loads {int} kg front, {int} kg rear, {int} kg and {int} kg baggage and {int} kg fuel',
  async ({ page }, front: number, rear: number, first: number, second: number, fuel: number) => {
    await fillStation(page, 'Front Seats', String(front))
    await fillStation(page, 'Rear Seats', String(rear))
    await fillStation(page, 'Baggage Area 1', String(first))
    await fillStation(page, 'Baggage Area 2', String(second))
    await fillStation(page, 'Fuel Tanks', String(fuel))
  })

Then('the {string} row {string} is {string} in the answer and the Summary', async ({ page }, block: string, id: string, state: string) => {
  await expect(page.getByTestId(`answer-row-${block}-${id}`)).toHaveAttribute('data-state', state)
  await expect(page.getByTestId('decision-view').getByTestId(`decision-row-${block}-${id}`)).toHaveAttribute('data-state', state)
})

Then('the step answers evidence is captured as {string} for {string}', async ({ page, $testInfo }, name: string, block: string) => {
  if (block !== 'fuel' && !name.startsWith('load-')) await answer(page, block).evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 110, behavior: 'instant' }))
  const path = $testInfo.outputPath(`step-answer-${name}.png`)
  await page.screenshot({ path })
  await $testInfo.attach(`step-answer-${name}`, { path, contentType: 'image/png' })
})
