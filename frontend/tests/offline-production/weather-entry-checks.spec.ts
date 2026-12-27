import { expect, test } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

test.beforeEach(({ page }) => openAdvancedSections(page))

test('Weather entries are checked at their fields offline', async ({ page, context }, info) => {
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  for (const [id, text] of [['temperature', '55'], ['wind-direction', '361'], ['wind-speed', '12'], ['wind-gust', '8'], ['qnh', '940']]) {
    await page.locator(`#weather-${id}`).fill(text!)
  }
  const message = (id: string) => page.locator(`#weather-${id}-check`)
  await expect(message('temperature')).toContainText('WARN-UI-001: Temperature 55 °C')
  await expect(message('qnh')).toContainText('WARN-UI-001: QNH 940 hPa')
  await expect(message('wind-direction')).toContainText('from 1 to 360 degrees')
  await expect(message('wind-gust')).toContainText('Gust speed is below the wind speed.')
  await expect(page.locator('#weather-wind-gust')).toHaveValue('8')

  const fieldset = page.locator('fieldset.inputs')
  const overlaps = await fieldset.evaluate((root) => {
    const boxes = [...root.querySelectorAll('input, select, .entry-check > p, .unit-note')]
      .map((element) => ({ name: element.id || element.textContent!.trim(), box: element.getBoundingClientRect() }))
    const bounds = root.getBoundingClientRect()
    return boxes.flatMap((a, index) => [
      ...(a.box.left < bounds.left || a.box.right > bounds.right ? [`${a.name} leaves the fieldset`] : []),
      ...boxes.slice(index + 1).filter((b) => a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1)
        .map((b) => `${a.name} overlaps ${b.name}`),
    ])
  })
  expect(overlaps).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  // Tall viewport so the fixed bottom bar does not cover the fieldset in the picture.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 2000 })
  const invalid = info.outputPath('weather-entry-checks.png')
  await fieldset.screenshot({ path: invalid, animations: 'disabled' })
  await info.attach('Weather entry checks', { path: invalid, contentType: 'image/png' })

  await page.locator('#weather-temperature').fill('warm')
  await expect(message('temperature')).toHaveText('Temperature must be a number.')
  await expect(page.locator('#weather-temperature')).toHaveValue('warm')
})
