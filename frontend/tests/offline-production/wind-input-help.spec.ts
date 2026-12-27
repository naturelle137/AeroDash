import { expect, test, type Page } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'

const HELP = [
  ['Bearing reference', 'True or magnetic direction info', 'true north or from magnetic north'],
  ['Wind direction reference', 'True or magnetic direction info', 'true north or from magnetic north'],
  ['Magnetic variation of this aerodrome (optional, °)', 'Magnetic variation info', 'between true north and magnetic north'],
  ['Variation direction', 'Variation direction info', 'East or west'],
  ['Gust speed (optional, same unit)', 'Gust speed info', 'peak wind speed'],
] as const

async function expectFits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const boxes = (await Promise.all((await page.locator('section[aria-labelledby="manual-wind-heading"] :is(input, select, button, summary):visible').all()).map((el) => el.boundingBox()))).filter((box) => box !== null)
  for (const [i, a] of boxes.entries()) {
    expect(a.x).toBeGreaterThanOrEqual(0)
    expect(a.x + a.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    for (const b of boxes.slice(i + 1)) {
      expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height, JSON.stringify({ i, a, b })).toBe(false)
    }
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`Manual wind input help works offline in ${theme} mode`, async ({ page, context }, info) => {
    test.skip(!['chromium-320', 'chromium-390', 'chromium-1440'].includes(info.project.name))
    const width = page.viewportSize()!.width
    await openAdvancedSections(page)
    await page.emulateMedia({ colorScheme: theme })
    await page.goto('/performance')
    const accept = page.getByTestId('disclaimer-gate-accept')
    if (await accept.isVisible()) await accept.click()
    await page.evaluate(async () => { await navigator.serviceWorker.ready })
    await page.reload()
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
    await context.setOffline(true)
    await page.reload()
    const panel = page.locator('section[aria-labelledby="manual-wind-heading"]')
    await panel.getByLabel('Wind direction reference', { exact: true }).selectOption('true')
    // The runway form lives in Flight Prep, the wind panel in Performance: the runway items come last, after a visit there.
    const onRunwayForm = (label: string) => ['Bearing reference', 'Magnetic variation of this aerodrome (optional, °)', 'Variation direction'].includes(label)
    let atRunway = false
    for (const [label, button, text] of [...HELP.filter(([label]) => !onRunwayForm(label)), ...HELP.filter(([label]) => onRunwayForm(label))]) {
      if (onRunwayForm(label) && !atRunway) { await page.goto('/mass-balance'); atRunway = true }
      const container = onRunwayForm(label) ? page.getByRole('form', { name: 'Manual runway' }) : panel
      await expect(container.getByLabel(label, { exact: true })).toBeVisible()
      const toggle = container.locator(`.help-head:has(label:text-is("${label}"))`).getByRole('button', { name: button, exact: true })
      await toggle.scrollIntoViewIfNeeded()
      const box = (await toggle.boundingBox())!
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
      await toggle.focus()
      await page.keyboard.press('Enter')
      await expect(container.getByRole('note').filter({ hasText: text })).toBeVisible()
      await expectFits(page)
      if (label === 'Magnetic variation of this aerodrome (optional, °)') await container.screenshot({ path: info.outputPath(`wind-input-help-${theme}-${width}.png`), animations: 'disabled' })
      await page.keyboard.press('Escape')
    }
  })
}
