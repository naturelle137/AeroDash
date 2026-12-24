import { expect, type Locator, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then } = createBdd()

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
  await reachable(page, page.locator('[data-obstacle-row]').first())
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
  await reachable(page, preview.getByText('above aerodrome elevation', { exact: false }).first())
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
    energy: page.getByRole('region', { name: 'Energy & Endurance', exact: true }),
    assessment: page.getByRole('region', { name: 'Correction source assessment', exact: true }),
    wind: page.getByRole('region', { name: 'Manual wind components', exact: true }),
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
  if (['energy', 'assessment', 'wind'].includes(screen)) {
    const overlaps = await root.evaluate((element) => {
      const controls = [...element.querySelectorAll('input, select, button, textarea')].filter((control) => {
        const rect = control.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && getComputedStyle(control).visibility === 'visible'
      })
      return controls.flatMap((first, index) => controls.slice(index + 1).filter((second) => {
        const a = first.getBoundingClientRect()
        const b = second.getBoundingClientRect()
        return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
      }).map((second) => `${first.outerHTML.slice(0, 100)} overlaps ${second.outerHTML.slice(0, 100)}`))
    })
    expect(overlaps).toEqual([])
    if (screen === 'energy') {
      const escaped = await root.locator('fieldset input').evaluateAll((inputs) => inputs.filter((input) => {
        const box = input.getBoundingClientRect()
        const parent = input.closest('fieldset')!.getBoundingClientRect()
        return box.width > 0 && (box.left < parent.left - 1 || box.right > parent.right + 1)
      }).map((input) => input.id))
      expect(escaped).toEqual([])
    }
  }
  if (screen === 'fuel' && page.viewportSize()!.width <= 480) {
    const rows = page.getByTestId('load-station-table').locator('tbody tr')
    expect(await rows.count()).toBeGreaterThan(0)
    for (const row of await rows.all()) {
      const boxes = await row.locator('th, td').evaluateAll((cells) => cells.map((cell) => {
        const rect = cell.getBoundingClientRect()
        return { top: rect.top, bottom: rect.bottom }
      }))
      for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.top).toBeGreaterThanOrEqual(boxes[i - 1]!.bottom)
    }
  }
  await root.scrollIntoViewIfNeeded()
  await $testInfo.attach(`${screen}-${page.viewportSize()!.width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
  if (screen === 'fuel') {
    await $testInfo.attach(`station-table-${page.viewportSize()!.width}`, { body: await page.getByTestId('load-station-table').screenshot(), contentType: 'image/png' })
  }
})

Then('visible text is not clipped', async ({ page }) => {
  const roots = page.locator('main, [role="dialog"]')
  await expect(roots.first()).toBeVisible()
  const offenders = await roots.evaluateAll((roots) => roots.flatMap((root) =>
    [root, ...root.querySelectorAll('*')].filter((element) => {
      if (!(element instanceof HTMLElement) || !element.textContent?.trim()) return false
      const style = getComputedStyle(element)
      const rect = element.getBoundingClientRect()
      if (!rect.width || !rect.height || style.visibility !== 'visible' || style.clip !== 'auto' || element.closest('.sr-only, [aria-hidden="true"]')) return false
      // The phone bar's step chips are a sideways swipe list; phone-bar.feature checks that no chip is cut.
      if (element.matches('.prep-bar .prep-sticky-stack')) return false
      return (style.overflowX !== 'visible' && element.scrollWidth > element.clientWidth + 1) ||
        (['hidden', 'clip'].includes(style.overflowY) && element.scrollHeight > element.clientHeight + 1)
    }).map((element) => `${element.tagName}.${element.className}: ${element.textContent?.trim().slice(0, 120)}`)))
  expect(offenders).toEqual([])
})

When('the pilot enters a synthetic energy budget', async ({ page }) => {
  const energy = page.getByRole('region', { name: 'Energy & Endurance', exact: true })
  await energy.locator('#energy-available').fill('20')
  await energy.locator('#energy-power').fill('10')
  await energy.locator('#energy-trip').fill('30')
  await expect(energy.getByLabel('Estimated energy budget')).toBeVisible()
})
