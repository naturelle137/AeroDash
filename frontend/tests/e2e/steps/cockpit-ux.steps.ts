import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

import { onPerformancePage } from '../../fixtures/overrides'
const { Given, When, Then } = createBdd()

Given('the cockpit viewport width is {int}', async ({ page }, width: number) => {
  await page.setViewportSize({ width, height: 1000 })
})

When('the pilot enters a lowercase registration', async ({ page }) => {
  await page.goto('/fleet/new')
  await page.getByLabel('Registration', { exact: true }).fill('d-test')
})

Then('the registration is uppercase before saving', async ({ page, $testInfo }) => {
  await expect(page.getByLabel('Registration', { exact: true })).toHaveValue('D-TEST')
  await page.getByLabel('Registration', { exact: true }).evaluate((element) => element.scrollIntoView({ block: 'center' }))
  await page.screenshot({ path: $testInfo.outputPath('registration.png'), fullPage: false })
  await $testInfo.attach('registration', { path: $testInfo.outputPath('registration.png'), contentType: 'image/png' })
})

Then('the wizard explains which identity fields prevent progression', async ({ page }) => {
  const button = page.getByRole('button', { name: 'Continue →', exact: true })
  await expect(button).toBeDisabled()
  await expect(button).toHaveAccessibleDescription('To continue, complete: manufacturer, model, ICAO designator.')
  await page.getByLabel('Manufacturer', { exact: true }).selectOption('Other')
  await page.getByLabel('Model', { exact: true }).fill('Synthetic')
  await page.getByLabel('ICAO Type Designator', { exact: true }).fill('TEST')
  await expect(button).toBeEnabled()
  // The hint is removed when its actual validation condition clears.
  await expect(page.locator('#continue-hint')).toHaveCount(0)
  await button.click()
  await expect(page.getByRole('heading', { name: /Certification.*Envelope/ })).toBeVisible()
})

When('the pilot expands the tablet navigation', async ({ page }) => {
  await page.goto('/fleet')
  const collapse = page.getByRole('button', { name: 'Collapse navigation', exact: true })
  if (await collapse.isVisible()) await collapse.click()
  await page.getByRole('button', { name: 'Expand navigation', exact: true }).click()
})

Then('navigation destinations are readable', async ({ page, $testInfo }) => {
  const toggle = page.getByRole('button', { name: 'Collapse navigation', exact: true })
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  // The sidebar is the navigation surface controlled by the toggle.
  await expect(page.locator('#app-sidebar').getByText('Fleet', { exact: true })).toBeVisible()
  await page.screenshot({ path: $testInfo.outputPath('expanded-navigation.png'), fullPage: false })
  await $testInfo.attach('expanded-navigation', { path: $testInfo.outputPath('expanded-navigation.png'), contentType: 'image/png' })
  await toggle.click()
  await expect(page.locator('#app-sidebar').getByText('Fleet', { exact: true })).toBeHidden()
})

Then('the native aircraft picker identifies the chosen draft', async ({ page }) => {
  const picker = page.getByRole('combobox', { name: 'Select aircraft', exact: true })
  await expect(picker.locator('option:checked')).toContainText('D-EBPN')
  await expect(picker.locator('option:checked')).toContainText('Tecnam')
  await expect(picker.locator('option:checked')).toContainText('Draft')
  await picker.focus()
  await expect(picker).toBeFocused()
})

When('the pilot clears the required pilot loading', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Pilot & Passenger', exact: true }).fill('')
})

When('the pilot requests the first incomplete loading input', async ({ page }) => {
  await page.getByRole('button', { name: /^Review / }).first().click()
})

Then('the incomplete loading input receives focus', async ({ page, $testInfo }) => {
  const review = page.getByRole('button', { name: /^Review / }).first()
  const id = await review.getAttribute('aria-controls')
  if (!id) throw new Error('Missing loading input reference')
  await expect(page.locator(`[id="${id}"]`)).toBeFocused()
  await page.screenshot({ path: $testInfo.outputPath('loading-focus.png'), fullPage: false })
  await $testInfo.attach('loading-focus', { path: $testInfo.outputPath('loading-focus.png'), contentType: 'image/png' })
})

When('the pilot opens the synthetic profile in Mass and Balance', async ({ page }) => {
  await page.goto('/mass-balance')
  const picker = page.getByRole('combobox', { name: 'Select aircraft', exact: true })
  await picker.selectOption({ label: (await picker.locator('option').last().textContent())!.trim() })
})

Then('the result describes entered limits without claiming flight safety', async ({ page, $testInfo }) => {
  await expect(page.getByText('WITHIN LIMITS', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Mass & Balance within entered limits — verify against POH/AFM', { exact: true })).toBeVisible()
  await expect(page.getByText('VERIFIED SAFE', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Mass & Balance verified — safe for flight', { exact: true })).toHaveCount(0)
  await page.screenshot({ path: $testInfo.outputPath('within-limits.png'), fullPage: false })
  await $testInfo.attach('within-limits', { path: $testInfo.outputPath('within-limits.png'), contentType: 'image/png' })
})

const measureSections = (page: Page, ids: string[]) => page.evaluate((sectionIds) => Object.fromEntries(sectionIds.map((id) => {
  const section = document.getElementById(id)!
  const visible = (element: Element) => element.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })
  const fields = [...section.querySelectorAll('input:not([type=hidden]), select, textarea')].filter(visible).length
  return [id, { fields, words: section.innerText.split(/\s+/).filter(Boolean).length }]
})), ids)

// Visible fields and words per section before any entry. Lower a budget when a
// section gets leaner; raising one needs an equal cut elsewhere.
const SECTION_BUDGETS: Record<string, { fields: number; words: number }> = {
  'prep-card-mb': { fields: 6, words: 166 },
  'prep-card-fuel': { fields: 1, words: 32 },
  'prep-card-performance': { fields: 2, words: 147 },
  // The per-aerodrome wind reference adds one required choice.
  'prep-card-weather': { fields: 8, words: 66 },
}

Then('each Flight Prep section shows at most its budgeted fields and words', async ({ page, $testInfo }) => {
  await expect(page.locator('#prep-card-performance')).toBeVisible()
  const measured = await measureSections(page, Object.keys(SECTION_BUDGETS))
  for (const [id, budget] of Object.entries(SECTION_BUDGETS)) {
    expect.soft(measured[id].fields, `${id} visible fields`).toBeLessThanOrEqual(budget.fields)
    expect.soft(measured[id].words, `${id} words`).toBeLessThanOrEqual(budget.words)
  }
  const weather = page.locator('#prep-card-weather')
  await weather.locator('summary', { hasText: 'Retrieve METAR and TAF' }).click()
  const row = await Promise.all([weather.locator('#weather-icao'), weather.getByRole('button', { name: 'Check METAR', exact: true }), weather.getByRole('button', { name: 'Check TAF', exact: true })].map((control) => control.boundingBox()))
  expect(new Set(row.map((box) => Math.round(box!.y))).size, 'station field and both check buttons share one row').toBe(1)
  expect(row[2]!.x + row[2]!.width, 'station row fits the viewport').toBeLessThanOrEqual(page.viewportSize()!.width)
  await expect(weather.getByText('TAF forecast')).toHaveCount(0)
  // Tall viewport keeps sticky bars from covering the stitched card captures.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 4000 })
  for (const id of ['prep-card-mb', 'prep-card-fuel', 'prep-card-weather', 'prep-card-performance']) {
    const path = $testInfo.outputPath(`${id}.png`)
    await page.locator(`#${id}`).screenshot({ path, animations: 'disabled' })
    await $testInfo.attach(id, { path, contentType: 'image/png' })
  }
})

Then('no help toggle in Flight Prep Fuel, Performance or Weather sits on a row of its own', async ({ page }) => {
  const heads = await page.evaluate(() => [...document.querySelectorAll('#prep-card-fuel .help-head, #prep-card-performance .help-head, #prep-card-weather .help-head')]
    .filter((head) => head.checkVisibility())
    .map((head) => {
      const summary = head.querySelector(':scope > details > summary, :scope > .info-popover > button')!.getBoundingClientRect()
      return { name: head.textContent!.slice(0, 40), offset: summary.top - head.getBoundingClientRect().top, height: summary.height }
    }))
  expect(heads.length).toBeGreaterThan(0)
  // Every visible Performance toggle shares its row with text of the element that holds it.
  const toggles = await page.evaluate(() => [...document.querySelectorAll('#prep-card-performance :is(.info-popover__button, .input-help > summary)')]
    .filter((toggle) => toggle.checkVisibility())
    .map((toggle) => {
      const box = toggle.getBoundingClientRect()
      const walker = document.createTreeWalker(toggle.closest('.info-popover, .input-help')!.parentElement!, NodeFilter.SHOW_TEXT)
      let inline = false
      while (!inline && walker.nextNode()) {
        const node = walker.currentNode
        if (!node.textContent!.trim() || node.parentElement!.closest('.info-popover, .input-help') || !node.parentElement!.checkVisibility()) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        inline = [...range.getClientRects()].some((text) => text.top < box.bottom && text.bottom > box.top)
      }
      return { name: toggle.getAttribute('aria-label')!, inline, height: box.height, width: box.width }
    }))
  expect(toggles.length).toBeGreaterThan(0)
  for (const toggle of toggles) {
    expect.soft(toggle.inline, `${toggle.name} sits on a row of its own`).toBe(true)
    expect.soft(Math.min(toggle.height, toggle.width), toggle.name).toBeGreaterThanOrEqual(44)
  }
  // Fuel toggles also have to be inside such a heading row or inside running text.
  const loose = () => page.locator('#prep-card-fuel :is(.info-popover__button, .input-help > summary):visible').evaluateAll((toggles) => toggles
    .filter((toggle) => {
      const holder = toggle.closest('.info-popover, .input-help')!.parentElement!
      return !holder.matches('.help-head') && ![...holder.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim())
    })
    .map((toggle) => toggle.getAttribute('aria-label')))
  expect(await loose()).toEqual([])
  for (const head of heads) {
    expect(head.height).toBeGreaterThanOrEqual(44)
    // A toggle on its own row would start below the first 44 px row of the heading.
    expect(head.offset, head.name).toBeLessThan(44)
  }
})

Then('the Flight Prep Performance section states the Mass & Balance limit violation at most twice', async ({ page }) => {
  const section = page.locator('#prep-card-performance')
  await expect(section).toContainText('see Masses used')
  const text = await section.innerText()
  expect(text.split('Mass & Balance has an error or limit violation').length - 1).toBeLessThanOrEqual(2)
})

Then('the fuel section with duration planning chosen stays within its budget', async ({ page }) => {
  // The planning method stays disabled until the tank holds more than its unusable fuel.
  const tank = page.getByRole('textbox', { name: 'Fuel Tanks', exact: true })
  await tank.fill('100')
  await tank.blur()
  await page.locator('#prep-card-fuel').getByLabel('Planning method').selectOption('duration')
  const measured = (await measureSections(page, ['prep-card-fuel']))['prep-card-fuel']!
  expect(measured.fields).toBeLessThanOrEqual(7)
  expect(measured.words).toBeLessThanOrEqual(68)
})

Then('every load station shows its steppers beside a centred mass field', async ({ page, $testInfo }) => {
  const controls = page.locator('.mass-station-input__control')
  await expect(controls.first()).toBeVisible()
  for (const control of await controls.all()) {
    const layout = await control.evaluate((element) => {
      const box = element.getBoundingClientRect()
      const field = element.querySelector('input')!
      const lastButton = [...element.querySelectorAll('button')].at(-1)!.getBoundingClientRect()
      return {
        outsideCard: Math.max(0, box.right - element.parentElement!.getBoundingClientRect().right - 1),
        readable: field.getBoundingClientRect().width >= 56,
        smallTargets: [...element.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width < 43.5 || b.getBoundingClientRect().height < 43.5).length,
        trailingGap: Math.abs(box.right - element.clientLeft - lastButton.right) <= 2 ? 0 : box.right - lastButton.right,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        textAlign: getComputedStyle(field).textAlign,
        borderTop: getComputedStyle(field).borderTopWidth,
        clipped: [...element.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().right > box.right + 1).length,
      }
    })
    expect(layout).toEqual({ outsideCard: 0, readable: true, smallTargets: 0, trailingGap: 0, overflow: 0, textAlign: 'center', borderTop: '1px', clipped: 0 })
  }
  await controls.first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: $testInfo.outputPath('station-steppers.png') })
  await $testInfo.attach('station-steppers', { path: $testInfo.outputPath('station-steppers.png'), contentType: 'image/png' })
})

const correctionsFold = (page: Page) => page.locator('#prep-card-performance details', { has: page.locator(':scope > summary', { hasText: 'Corrections and safety factors' }) })

Then('Performance shows one collapsed corrections fold summarising takeoff and landing', async ({ page, $testInfo }) => {
  const fold = correctionsFold(page)
  await expect(fold).toHaveCount(1)
  expect(await fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
  await expect(fold.locator(':scope > summary')).toContainText('Takeoff: POH none, safety')
  await expect(fold.locator(':scope > summary')).toContainText('Landing: POH none, safety')
  await expect(page.locator('#prep-card-performance summary', { hasText: /^(Safety factor|POH correction factors)/ })).toHaveCount(0)
  const path = $testInfo.outputPath('corrections-collapsed.png')
  await page.locator('#prep-card-performance').screenshot({ path, animations: 'disabled' })
  await $testInfo.attach('corrections-collapsed', { path, contentType: 'image/png' })
})

When('the pilot sets a takeoff safety factor of 1.5 and reloads the page', async ({ page }) => {
  await correctionsFold(page).locator(':scope > summary').click()
  await page.locator('#performance-takeoff-safety-factor').selectOption('custom')
  await page.locator('#performance-takeoff-safety-factor-custom').fill('1.5')
  await page.waitForTimeout(1000)
  await page.reload()
})

Then('the corrections fold is open and its summary shows the takeoff safety factor 1.5', async ({ page, $testInfo }) => {
  await onPerformancePage(page)
  const fold = correctionsFold(page)
  await expect.poll(() => fold.evaluate((el: HTMLDetailsElement) => el.open)).toBe(true)
  await expect(fold.locator(':scope > summary')).toContainText('Takeoff: POH none, safety custom 1.5')
  const path = $testInfo.outputPath('corrections-open.png')
  await page.locator('#prep-card-performance').screenshot({ path, animations: 'disabled' })
  await $testInfo.attach('corrections-open', { path, contentType: 'image/png' })
})

const windPanel = (page: Page) => page.locator('#prep-card-performance section[aria-label="Manual wind components"]')
const windReferences = (page: Page) => windPanel(page).locator('details', { has: page.locator(':scope > summary', { hasText: 'Runway heading and references' }) })

Then('the manual wind components show no wind and keep their references closed', async ({ page, $testInfo }) => {
  await onPerformancePage(page)
  await expect(windPanel(page)).toHaveCount(1)
  await expect(page.locator('#wind-used')).toBeVisible()
  expect(await windReferences(page).evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
  const path = $testInfo.outputPath('wind-collapsed.png')
  await page.locator('#prep-card-performance').screenshot({ path, animations: 'disabled' })
  await $testInfo.attach('wind-collapsed', { path, contentType: 'image/png' })
})

Then('the manual wind components show the wind as advisory text with references still closed', async ({ page, $testInfo }) => {
  await onPerformancePage(page)
  await expect(windPanel(page)).toContainText('User-entered — advisory only.')
  await expect(page.locator('#wind-used')).toContainText('330')
  expect(await windReferences(page).evaluate((el: HTMLDetailsElement) => el.open)).toBe(false)
  const path = $testInfo.outputPath('wind-open.png')
  await page.locator('#prep-card-performance').screenshot({ path, animations: 'disabled' })
  await $testInfo.attach('wind-open', { path, contentType: 'image/png' })
})
