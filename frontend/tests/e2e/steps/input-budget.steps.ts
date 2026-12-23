import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

When('the pilot selects the saved runway {string} {string} as destination', async ({ page }, aerodrome: string, designator: string) => {
  await page.locator('#flight-local').uncheck()
  const select = page.locator('#flight-destination')
  const value = await select.locator('option').evaluateAll(
    (options, wanted) => (options as HTMLOptionElement[]).find(o => o.textContent?.includes(wanted))?.value ?? '', `${aerodrome} runway ${designator}`)
  expect(value).not.toBe('')
  await select.selectOption(value)
})

Then('Takeoff and landing flags nothing as active', async ({ page }) => {
  const flagged = await page.locator('#prep-card-performance summary', { hasText: '· active' }).evaluateAll(list => list.map(el => el.textContent?.replace(/\s+/g, ' ').trim()))
  expect(flagged).toEqual([])
})

Then('Takeoff and landing states the declared slope as text', async ({ page }) => {
  const group = page.getByRole('group', { name: 'Wind and slope', exact: true })
  await expect(page.locator('#prep-card-performance')).toContainText('assumes slope 1.5 % down')
  await expect(group.locator('input:visible')).toHaveCount(0)
})

Then('the main flow shows at most {int} inputs for {string}', async ({ page, $testInfo }, limit: number, width: string) => {
  const labels = await page.evaluate(() => {
    const visible = [...document.querySelectorAll('main input, main select, main textarea')]
      .filter(el => !(el instanceof HTMLInputElement && ['hidden', 'file'].includes(el.type)))
      .filter(el => (el as HTMLElement).checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0)
    return visible.map(el => el.getAttribute('aria-label') ?? (el as HTMLInputElement).labels?.[0]?.textContent?.trim() ?? el.id)
  })
  await $testInfo.attach(`main-flow-inputs-${width}`, { body: JSON.stringify({ width: Number(width), count: labels.length, labels }, null, 1), contentType: 'application/json' })
  expect(labels.length, labels.join(' | ')).toBeLessThanOrEqual(limit)
})

Then('the input budget evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const path = $testInfo.outputPath(`input-budget-${name}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`input-budget-${name}`, { path, contentType: 'image/png' })
})
