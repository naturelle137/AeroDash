import { mkdirSync } from 'node:fs'
import { expect } from '@playwright/test'
import { saveRunwayInputs } from '../../runway-save'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

Then('Takeoff and landing fits {string} px and at most {int} words', async ({ page, $testInfo }, maxHeight: string, maxWords: number) => {
  const measured = await page.locator('#prep-card-performance').evaluate((card) => {
    const text = (card as HTMLElement).innerText
    return { height: Math.round(card.getBoundingClientRect().height), words: text.split(/\s+/).filter(Boolean).length, text }
  })
  await $testInfo.attach('takeoff-landing-measure', { body: JSON.stringify(measured, null, 1), contentType: 'application/json' })
  expect(measured.height, measured.text).toBeLessThanOrEqual(Number(maxHeight))
  expect(measured.words, measured.text).toBeLessThanOrEqual(maxWords)
})

// Height only: each obstacle adds its own answer rows, worded as in the Summary.
Then('Takeoff and landing is at most {string} px tall', async ({ page }, maxHeight: string) => {
  const box = await page.locator('#prep-card-performance').boundingBox()
  expect(box!.height).toBeLessThanOrEqual(Number(maxHeight))
})

Then('Takeoff and landing shows the same runway pairs as the Summary', async ({ page }) => {
  const summary = page.locator('#prep-card-summary [data-testid^="decision-block-"]:not([data-testid="decision-block-load"]):not([data-testid="decision-block-fuel"])')
  const count = await summary.count()
  expect(count).toBeGreaterThan(0)
  const step = page.locator('#prep-card-performance [data-testid^="answer-"]:not([data-testid^="answer-row-"]):not([data-testid^="answer-conditions-"]):not([data-testid="answer-load"]):not([data-testid="answer-fuel"])')
  await expect(step).toHaveCount(count)
  const rows = (blocks: ReturnType<typeof page.locator>) => blocks.locator('[data-testid*="-row-"]').evaluateAll(list => list.map(el => el.textContent?.replace(/\s+/g, ' ').trim()))
  expect(await rows(step)).toEqual(await rows(summary))
})

Then('each further landing direction in Takeoff and landing names its own safety factor', async ({ page }) => {
  const blocks = page.locator('#prep-card-performance').locator('section[data-testid^="answer-destination-landing"], section[data-testid^="answer-alternate-landing"]')
  expect(await blocks.count()).toBeGreaterThan(0)
  for (const block of await blocks.all()) await expect(block.locator('.answer-line__caption')).toHaveText(/^Safety factor \d[\d.]*( · .+ not credited.*)?$/)
})

Then('the wind override stays closed in Takeoff and landing', async ({ page }) => {
  const card = page.locator('#prep-card-performance')
  await expect(card.locator('#wind-direction')).toBeHidden()
  await expect(card).not.toContainText('· active')
})

Then('the overrides stay closed in Takeoff and landing', async ({ page }) => {
  const overrides = page.getByTestId('performance-overrides')
  await expect(overrides).toBeAttached()
  await expect(overrides).not.toHaveAttribute('open')
})

Then('Takeoff and landing shows no derivation', async ({ page }) => {
  const text = await page.locator('#prep-card-performance').innerText()
  for (const forbidden of [/\[POH/, /Raw .* corrected/, /density altitude/i, /Distance basis/i, /Uncorrected/i]) expect(text).not.toMatch(forbidden)
})

Then('Takeoff and landing evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const card = page.locator('#prep-card-performance')
  await card.scrollIntoViewIfNeeded()
  mkdirSync('../docs/pr-artifacts/agent-10377-1865-takeoff-landing', { recursive: true })
  const path = `../docs/pr-artifacts/agent-10377-1865-takeoff-landing/${name}.png`
  await card.screenshot({ path, animations: 'disabled' })
  await $testInfo.attach(name, { path, contentType: 'image/png' })
})

When('the pilot saves runway {string} {string} with true bearing {string}, TORA {string} m, LDA {string} m and elevation {string} ft', async ({ page }, aerodrome: string, designator: string, bearing: string, tora: string, lda: string, elevation: string) => {
  const form = page.locator('form[aria-labelledby="manual-runway-heading"]')
  await form.evaluate(element => { for (let parent = element.closest('details'); parent; parent = parent.parentElement?.closest('details') ?? null) parent.open = true })
  await form.locator('details').evaluateAll(all => all.forEach(element => { (element as HTMLDetailsElement).open = true }))
  await form.getByLabel('ICAO location indicator', { exact: true }).fill(aerodrome)
  await form.getByLabel('Runway designator', { exact: true }).fill(designator)
  await form.getByLabel('Bearing of this runway (optional, °, 1–360)', { exact: true }).fill(bearing)
  await form.locator('#manual-runway-bearing-reference').selectOption('true')
  await form.locator('#manual-runway-variation').fill('0')
  await form.locator('#manual-runway-variation-direction').selectOption('E')
  await form.getByLabel('TORA unit', { exact: true }).selectOption('m')
  await form.getByLabel('TORA — takeoff run available', { exact: true }).fill(tora)
  await form.getByLabel('LDA unit', { exact: true }).selectOption('m')
  await form.getByLabel('LDA — landing distance available', { exact: true }).fill(lda)
  await form.getByLabel('Field elevation unit', { exact: true }).selectOption('ft')
  await form.getByLabel('Field elevation', { exact: true }).fill(elevation)
  await form.getByLabel('Declared runway slope (optional, %; 0 = level)', { exact: true }).fill('0')
  await form.getByLabel('Surface type', { exact: true }).selectOption({ label: 'Paved' })
  await form.getByLabel('Surface condition', { exact: true }).selectOption({ label: 'Dry' })
  await saveRunwayInputs(form)
  await expect(form.getByRole('status').filter({ hasText: 'saved on this device' })).toBeVisible()
})

When('the pilot enters {word} weather: temperature {string}, wind from {string} at {string} kt and QNH {string}', async ({ page }, leg: string, temperature: string, direction: string, speed: string, qnh: string) => {
  const prefix = `#weather-${leg}`
  await page.locator(`${prefix}-qnh`).first().evaluate((element) => { for (let parent = element.closest('details'); parent; parent = parent.parentElement?.closest('details') ?? null) parent.open = true })
  await page.locator(`${prefix}-temperature`).fill(temperature)
  await page.locator(`${prefix}-wind-direction`).fill(direction)
  await page.locator(`${prefix}-wind-speed`).fill(speed)
  await page.locator(`${prefix}-qnh`).fill(qnh)
  await page.locator(`${prefix}-wind-reference`).selectOption('true')
})

When('the pilot states the departure wind as true', async ({ page }) => {
  await page.locator('#weather-wind-reference').selectOption('true')
})
