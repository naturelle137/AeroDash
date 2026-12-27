import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { saveRunwayInputs } from '../../runway-save'

const { When, Then } = createBdd()
const panel = (page: Page) => page.getByRole('region', { name: 'Manual wind components', exact: true })
const result = (page: Page) => panel(page).getByRole('status', { name: 'Wind components', exact: true })

async function enterWind(page: Page, heading: string, direction: string, speed: string, unit: string) {
    await panel(page).getByLabel('Runway heading (°, 1–360)', { exact: true }).fill(heading)
    await panel(page).getByLabel('Wind from (°, 1–360)', { exact: true }).fill(direction)
    // Unit first: changing the unit converts any speed already entered.
    await panel(page).getByLabel('Wind speed unit', { exact: true }).selectOption(unit)
    await panel(page).getByLabel('Wind speed', { exact: true }).fill(speed)
}
When('the pilot enters runway heading {string}, wind from {string} and speed {string} {string}',
  async ({ page }, heading: string, direction: string, speed: string, unit: string) => {
    if (!await page.evaluate(() => localStorage.getItem('aerodash.performance.manual-runway.v1'))) await saveSyntheticRunway(page, '27', '270')
    await enterWind(page, heading, direction, speed, unit)
  })
When('the pilot enters unreferenced heading {string}, wind from {string} and speed {string} {string}',
  async ({ page }, heading: string, direction: string, speed: string, unit: string) => enterWind(page, heading, direction, speed, unit))

export async function saveSyntheticRunway(page: Page, designator: string, bearing: string) {
  const form = page.locator('form[aria-labelledby="manual-runway-heading"]')
  await form.evaluate(element => { for (let parent = element.closest('details'); parent; parent = parent.parentElement?.closest('details') ?? null) parent.open = true })
  await form.locator('details').evaluateAll(all => all.forEach(element => { (element as HTMLDetailsElement).open = true }))
  await form.getByLabel('ICAO location indicator', { exact: true }).fill('TEST')
  await form.getByLabel('Runway designator', { exact: true }).fill(designator)
  await form.getByLabel('Bearing of this runway (optional, °, 1–360)', { exact: true }).fill(bearing)
  await form.locator('#manual-runway-bearing-reference').selectOption('true')
  await form.locator('#manual-runway-variation').fill('0')
  await form.locator('#manual-runway-variation-direction').selectOption('E')
  await form.getByLabel('TORA unit', { exact: true }).selectOption('m')
  await form.getByLabel('TORA — takeoff run available', { exact: true }).fill('800')
  await form.getByLabel('LDA unit', { exact: true }).selectOption('m')
  await form.getByLabel('LDA — landing distance available', { exact: true }).fill('800')
  await form.getByLabel('Field elevation unit', { exact: true }).selectOption('m')
  await form.getByLabel('Field elevation', { exact: true }).fill('0')
  await form.getByLabel('Surface type', { exact: true }).selectOption({ label: 'Paved' })
  await form.getByLabel('Surface condition', { exact: true }).selectOption({ label: 'Dry' })
  await saveRunwayInputs(form)
  await expect(form.getByRole('status').filter({ hasText: 'saved on this device' })).toBeVisible()
}
When('the pilot saves runway {string} with bearing {string}', async ({ page }, designator: string, bearing: string) => saveSyntheticRunway(page, designator, bearing))

When('the pilot enters wind from {string} and speed {string} {string} without a runway heading',
  async ({ page }, direction: string, speed: string, unit: string) => {
    await panel(page).getByLabel('Wind from (°, 1–360)', { exact: true }).fill(direction)
    // Unit first: changing the unit converts any speed already entered.
    await panel(page).getByLabel('Wind speed unit', { exact: true }).selectOption(unit)
    await panel(page).getByLabel('Wind speed', { exact: true }).fill(speed)
  })

When('the pilot prefers wind speed unit {string}', async ({ page }, unit: string) => {
  await page.getByRole('group', { name: 'Unit preferences' }).getByLabel('Wind unit', { exact: true }).selectOption(unit)
})

Then('the empty manual wind entry uses the unit {string}', async ({ page }, unit: string) => {
  await expect(panel(page).getByLabel('Wind speed unit', { exact: true })).toHaveValue(unit)
})

Then('the wind components show {string} {string} and crosswind {string}', async ({ page }, label: string, value: string, cross: string) => {
  await expect(result(page).locator('dt').nth(0)).toHaveText(label)
  await expect(result(page).locator('dd').nth(0)).toHaveText(value)
  await expect(result(page).locator('dd').nth(1)).toHaveText(cross)
})

Then('the wind components are labelled as user-entered and advisory', async ({ page }) => {
  await expect(panel(page)).toContainText('User-entered — advisory only.')
})

Then('no wind components are shown', async ({ page }) => {
  await expect(result(page).locator('dd')).toHaveCount(0)
  await expect(result(page)).toContainText('No wind components')
})

Then('the wind component evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const path = $testInfo.outputPath(`wind-components-${name}.png`)
  await panel(page).screenshot({ path })
  await $testInfo.attach(`wind-components-${name}`, { path, contentType: 'image/png' })
})

Then('the Flight Prep wind controls are reachable by keyboard at {string}', async ({ page, $testInfo }, width: string) => {
  const controls = panel(page).locator('a, input, select, button, summary')
  if (width === '1440') await controls.first().evaluate(el => el.scrollIntoView({ block: 'center' }))
  await controls.first().focus()
  for (let i = 0; i < await controls.count(); i++) {
    const control = controls.nth(i)
    if (i > 0) await page.keyboard.press('Tab')
    await expect(control).toBeFocused()
    const box = await control.boundingBox()
    const nav = await page.locator('.app-bottom-nav').boundingBox()
    const action = await page.locator(width === '1440' ? '.briefing-action' : '.prep-bar').boundingBox()
    expect(box).not.toBeNull()
    const overlapsAction = action && box!.x < action.x + action.width && box!.x + box!.width > action.x
    const bottom = Math.min(nav?.y ?? Infinity, overlapsAction ? action.y : Infinity, page.viewportSize()!.height)
    expect(box!.y + box!.height).toBeLessThanOrEqual(bottom)
    const hit = await control.evaluate((el, { x, y }) => el.contains(document.elementFromPoint(x, y)), { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 })
    expect(hit).toBe(true)
  }
  const path = $testInfo.outputPath(`flight-prep-wind-${width}.png`)
  await page.screenshot({ path })
  await $testInfo.attach(`Flight Prep wind ${width}`, { path, contentType: 'image/png' })
})

When('the pilot returns from the briefing pack', async ({ page }) => {
  await page.getByRole('button', { name: 'Back to preparation' }).click()
})

Then('the briefing wind section evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const section = page.getByRole('dialog', { name: 'Briefing Pack preview' }).getByRole('region', { name: /^Departure: / })
  await section.evaluate(el => el.scrollIntoView({ block: 'start' }))
  const path = $testInfo.outputPath(`briefing-${name}.png`)
  await section.screenshot({ path })
  await $testInfo.attach(`briefing-${name}`, { path, contentType: 'image/png' })
})

Then('the briefing pack does not contain manual wind components', async ({ page }) => {
  const pack = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await expect(pack.getByRole('region', { name: 'Manual wind components' })).toHaveCount(0)
  await expect(pack.getByRole('region', { name: /^Departure: / })).not.toContainText('crosswind')
})

When('the pilot imports a synthetic aircraft with wind limits', async ({ page }) => {
  const { testPohAircraft } = await import('../../fixtures/poh-aircraft')
  const profile = { ...testPohAircraft(), registration: 'D-WIND', status: 'draft', windLimits: [
    { component: 'MaxCrosswind', value: 10, classification: 'Demonstrated' },
    { component: 'MaxTailwind', value: 5, classification: 'Limit' },
    { component: 'MaxGust', value: 15, classification: 'Limit' },
  ] }
  await page.goto('/fleet')
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-WIND', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic test only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
})

Then('the manual wind warnings show both exceedances', async ({ page, $testInfo }) => {
  const warning = panel(page).locator('[data-warning="WARN-WX-001"]')
  await expect(warning).toContainText('WARNING')
  await expect(warning).toContainText('WARN-WX-001: Crosswind exceeds Demonstrated 10 kt')
  await expect(panel(page)).toContainText('CRITICAL CRIT-WX-001: Tailwind exceeds Limit 5 kt')
  const critical = panel(page).getByRole('alert').filter({ hasText: 'CRIT-WX-001' })
  const help = panel(page).locator('summary[aria-label="Wind components help"]')
  await expect(critical).toBeVisible()
  // The closed help toggle sits in the heading row, not between the alerts and the result.
  expect((await help.boundingBox())!.y).toBeLessThan((await critical.boundingBox())!.y)
  // Tall viewport keeps sticky bars from covering the panel capture.
  const viewport = page.viewportSize()!
  await page.setViewportSize({ width: viewport.width, height: 4000 })
  const path = $testInfo.outputPath(`wind-limits-${viewport.width}.png`)
  await panel(page).screenshot({ path, animations: 'disabled' })
  await $testInfo.attach('Manual wind limits', { path, contentType: 'image/png' })
  await page.setViewportSize(viewport)
})

When('the pilot enters a gust of {string}', async ({ page }, value: string) => {
  await page.getByLabel('Gust speed (optional, same unit)').fill(value)
})

Then('the gust warnings appear and evidence is captured', async ({ page, $testInfo }) => {
  await expect(panel(page).getByLabel('Gust components')).toContainText('Gust tailwind10.0 kt')
  await expect(panel(page).getByLabel('Gust components')).toContainText('Gust crosswind17.4 kt from the left')
  await expect(panel(page)).toContainText('Crosswind exceeds Demonstrated 10 kt (manual gust)')
  await expect(panel(page)).toContainText('Tailwind exceeds Limit 5 kt (manual gust)')
  await expect(panel(page)).toContainText('Gust exceeds Limit 15 kt (manual gust)')
  await page.locator('#wind-gust').scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`gust-${page.viewportSize()!.width}.png`)
  await page.screenshot({ path })
  await $testInfo.attach('Gust limits', { path, contentType: 'image/png' })
})

Then('the gust is cleared', async ({ page }) => {
  await expect(page.locator('#wind-gust')).toHaveValue('')
  await expect(panel(page)).not.toContainText('(manual gust)')
})

Then('the wind components name the missing variation', async ({ page }) => {
  await expect(result(page)).toContainText('missing: magnetic variation')
})

When('the pilot declares a magnetic runway heading and a true wind with variation {string} {string}', async ({ page }, variation: string, direction: string) => {
  await saveSyntheticRunway(page, '27', '270')
  const form = page.locator('form[aria-labelledby="manual-runway-heading"]')
  await form.locator('#manual-runway-bearing-reference').selectOption('magnetic')
  await form.locator('#manual-runway-variation').fill(variation)
  await form.locator('#manual-runway-variation-direction').selectOption(direction)
  await saveRunwayInputs(form)
  await panel(page).getByLabel('Runway heading (°, 1–360)', { exact: true }).fill('')
  await panel(page).getByLabel('Wind direction reference', { exact: true }).selectOption('true')
})

When('the pilot declares the wind reference {string}', async ({ page }, label: string) => {
  await panel(page).getByLabel('Wind direction reference', { exact: true }).selectOption({ label })
})

Then('every Flight Prep input stays clear of the fixed strips when focused by keyboard', async ({ page, $testInfo }) => {
  const sections = ['#prep-card-mb', '#prep-card-fuel', '#prep-card-performance', '#prep-card-weather']
  const seen: string[] = []
  for (const section of sections) {
    const names = await page.locator(section).locator('input:not([type=hidden]):not([type=radio]), select, textarea').evaluateAll(
      (els) => els.filter((el) => {
        const rect = el.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && !(el as HTMLInputElement).disabled
      }).map((el, i) => el.id || `${el.getAttribute('name') ?? el.tagName}-${i}`))
    expect(names.length, `${section} has inputs`).toBeGreaterThan(0)
    const controls = page.locator(section).locator('input:not([type=hidden]):not([type=radio]), select, textarea').filter({ visible: true }).and(page.locator(':enabled'))
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(async () => {
      await controls.first().focus()
      return controls.first().evaluate((el) => el === document.activeElement)
    }).toBe(true)
    for (let i = 0; i < await controls.count(); i++) {
      const control = controls.nth(i)
      // Buttons and links sit between inputs, so Tab until this control takes focus.
      for (let tabs = 0; i > 0 && tabs < 20 && !await control.evaluate((el) => el === document.activeElement); tabs++) {
        await page.keyboard.press('Tab')
      }
      await expect(control).toBeFocused()
      await expect.poll(async () => control.evaluate((el) => {
        const rect = el.getBoundingClientRect()
        const stack = document.querySelector('.prep-sticky-stack')?.getBoundingClientRect()
        const header = document.querySelector('header')?.getBoundingClientRect()
        const nav = document.querySelector('.app-bottom-nav')?.getBoundingClientRect()
        const action = document.querySelector('.briefing-action')?.getBoundingClientRect()
        // On phones the strip and the action sit in one bar at the bottom.
        const bar = document.querySelector('.prep-bar')?.getBoundingClientRect()
        const top = Math.max(!bar?.height && stack?.height ? stack.bottom : 0, header?.bottom ?? 0)
        const bottom = Math.min(nav?.top ?? innerHeight, bar?.height ? bar.top : action?.top ?? innerHeight, innerHeight)
        return rect.top >= top && rect.bottom <= bottom ? 'clear' : `${el.id || el.tagName} ${rect.top}-${rect.bottom} outside ${top}-${bottom}`
      })).toBe('clear')
      seen.push(`${section} ${names[i] ?? i}`)
    }
  }
  expect(seen.length).toBeGreaterThan(0)
  await $testInfo.attach(`flight-prep-inputs-${page.viewportSize()!.width}`, { body: await page.screenshot(), contentType: 'image/png' })
})

Then('the wind limits not checked advisory names {string}', async ({ page }, text: string) => {
  const advisory = panel(page).locator('[data-advisory="wind-limits-not-checked"]')
  await expect(advisory).toContainText('Wind limits not checked')
  await expect(advisory).toContainText(text)
  await expect(advisory.getByRole('button')).toHaveCount(0)
})

Then('the wind limits advisory evidence is captured', async ({ page, $testInfo }) => {
  const advisory = panel(page).locator('[data-advisory="wind-limits-not-checked"]')
  await advisory.scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`wind-limits-not-checked-${page.viewportSize()!.width}.png`)
  await page.screenshot({ path })
  await $testInfo.attach('Wind limits not checked', { path, contentType: 'image/png' })
})

Then('the wind limits not checked advisory is gone', async ({ page }) => {
  await expect(panel(page).locator('[data-advisory="wind-limits-not-checked"]')).toHaveCount(0)
})
