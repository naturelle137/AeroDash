import { expect, type Locator, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, Then } = createBdd()

async function reachable(page: Page, target: Locator, touch = false) {
  await target.scrollIntoViewIfNeeded()
  await expect(target).toBeVisible()
  const box = await target.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  if (touch) {
    expect(box!.width).toBeGreaterThanOrEqual(44)
    expect(box!.height).toBeGreaterThanOrEqual(44)
    expect(await target.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      return hit === element || element.contains(hit)
    })).toBe(true)
  }
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

Then('the narrow preparation layout is reachable', async ({ page, $testInfo }) => {
  await reachable(page, page.locator('[data-notification="WARN-PF-001"]'))
  await reachable(page, page.getByRole('button', { name: 'Briefing Pack', exact: true }), true)
  await $testInfo.attach(`preparation-${page.viewportSize()!.width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

Then('the envelope chart and results are fully visible without horizontal scrolling', async ({ page, $testInfo }) => {
  const chart = page.getByRole('img', { name: /^CG Envelope Chart — (?!No aircraft selected)/ }).first()
  const results = page.getByRole('region', { name: 'Calculation results' })
  await reachable(page, chart)
  await reachable(page, results)
  await expect(chart.boundingBox().then((box) => box?.height ?? 0)).resolves.toBeGreaterThan(100)
  const width = page.viewportSize()!.width
  const overflowing = await results.evaluate((root, viewport) => [root, ...root.querySelectorAll('*')]
    .filter((element) => element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().right > viewport + 0.5)
    .map((element) => element.tagName + '.' + element.className), width)
  expect(overflowing).toEqual([])
  await $testInfo.attach(`envelope-results-${width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

Then('the narrow briefing layout is reachable', async ({ page, $testInfo }) => {
  const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await reachable(page, preview.getByText('WARNING: Unverified obstacle data in use', { exact: false }).first())
  for (const name of ['Back to preparation', 'Print Briefing Pack']) {
    await reachable(page, preview.getByRole('button', { name }), true)
  }
  await $testInfo.attach(`briefing-${page.viewportSize()!.width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

Given('the pilot opens Airport', async ({ page }) => {
  await page.goto('/airport')
})

Then('the {string} layout is fully visible', async ({ page, $testInfo }, screen: string) => {
  const roots: Record<string, Locator> = {
    performance: page.locator('.performance-view'),
    fuel: page.getByRole('region', { name: 'Fuel & Endurance', exact: true }),
    weather: page.locator('#prep-card-weather'),
    runway: page.locator('.airport-view'),
    briefing: page.getByRole('dialog', { name: 'Briefing Pack preview' }),
  }
  const root = roots[screen]!
  await expect(root).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const overflow = await root.evaluate((element) => {
    const bounds = element.getBoundingClientRect()
    return [...element.querySelectorAll('*')].filter((child) => {
      const rect = child.getBoundingClientRect()
      const style = getComputedStyle(child)
      return rect.width > 0 && rect.height > 0 && style.visibility === 'visible' &&
        (rect.left < Math.max(0, bounds.left) - 1 || rect.right > Math.min(innerWidth, bounds.right) + 1)
    }).map((child) => `${child.tagName}.${child.className}`)
  })
  expect(overflow).toEqual([])
  await root.scrollIntoViewIfNeeded()
  await $testInfo.attach(`${screen}-${page.viewportSize()!.width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})
