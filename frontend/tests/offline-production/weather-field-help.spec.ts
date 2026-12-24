import { expect, test } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

// Layout and keyboard check of the per-field weather help; no aircraft data involved.
test('weather and forecast field help opens by keyboard, stays inside the viewport and does not overlap its inputs', async ({ page }, info) => {
  await openAdvancedSections(page)
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  await expect(page.locator('#weather-temperature')).toBeVisible()
  const width = page.viewportSize()!.width

  const fields: Array<[string, string]> = [
    ['Temperature help', '#weather-temperature'],
    ['Wind direction help', '#weather-wind-direction'],
    ['Wind speed and gust help', '#weather-wind-speed'],
    ['QNH help', '#weather-qnh'],
    ['Forecast location help', 'input[placeholder="Airport or location"]'],
    ['Forecast time help', 'section[aria-label="Time-specific forecast"] input[type="datetime-local"] >> nth=0'],
    ['Latitude help', 'xpath=//label[starts-with(normalize-space(.),"Latitude")]//input'],
    ['Longitude help', 'xpath=//label[starts-with(normalize-space(.),"Longitude")]//input'],
  ]
  for (const [name, input] of fields) {
    const summary = page.locator(`summary[aria-label="${name}"]`)
    await summary.scrollIntoViewIfNeeded()
    const box = (await summary.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
    await summary.focus()
    await page.keyboard.press('Enter')
    await expect(summary.locator('xpath=..')).toHaveAttribute('open', '')
    const body = (await summary.locator('xpath=../p').boundingBox())!
    const field = (await page.locator(input).first().boundingBox())!
    expect(body.y >= field.y + field.height || body.x >= field.x + field.width || body.x + body.width <= field.x).toBe(true)
    expect(body.x).toBeGreaterThanOrEqual(0)
    expect(body.x + body.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.locator('.weather-panel').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `../docs/pr-artifacts/agent-9141/weather-help-${scheme}-${info.project.name}.png` })
  }
})
