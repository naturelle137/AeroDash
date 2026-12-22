import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

const moreTools = (page: Page) => page.getByTestId('more-tools')

// Tools that moved out of the main flow; each must be hidden while More tools is closed.
const movedTools = (page: Page) => [
  page.getByRole('button', { name: 'Export preparation as JSON', exact: true }),
  page.getByTestId('handover-export'),
  page.getByTestId('handover-import'),
  page.getByRole('region', { name: 'Time-specific forecast' }),
  page.getByLabel('QNH source (optional)'),
  page.getByText('Correction sources', { exact: true }),
  page.getByRole('button', { name: 'Assess correction sources', exact: true }),
  page.getByText('Instructor notes', { exact: true }),
  page.getByText('Instructor counter-sign', { exact: false }),
]

When('the pilot opens the Manual runway form', async ({ page }) => {
  await page.locator('details.runway-fold').evaluate((fold: HTMLDetailsElement) => {
    fold.open = true
    fold.querySelectorAll('details').forEach((inner) => { inner.open = true })
  })
})

When('the pilot opens More tools', async ({ page }) => {
  await moreTools(page).locator(':scope > summary').click()
  await expect(moreTools(page)).toHaveJSProperty('open', true)
})

Then('no moved tool is visible while More tools is closed', async ({ page }) => {
  await expect(moreTools(page)).toHaveJSProperty('open', false)
  for (const tool of movedTools(page)) await expect(tool.first()).toBeHidden()
})

Then('every moved tool is offered in More tools', async ({ page }) => {
  const area = moreTools(page)
  for (const name of ['Export preparation as JSON']) await expect(area.getByRole('button', { name, exact: true })).toBeVisible()
  await expect(area.getByTestId('handover-export')).toBeVisible()
  await expect(area.getByTestId('handover-import')).toBeVisible()
  await expect(area.getByRole('region', { name: 'Time-specific forecast' })).toBeVisible()
  await expect(area.getByText('Correction sources', { exact: true }).first()).toBeVisible()
  await expect(area.getByText('Instructor notes', { exact: true }).first()).toBeVisible()
})

Then('the visible main-flow inputs are counted for {string}', async ({ page, $testInfo }, width: string) => {
  const count = await page.evaluate(() => {
    const unitPicker = (el: Element) => el.closest('.unit-field, [aria-label*="nit" i]') !== null
      || /unit/i.test(el.id) || /unit/i.test(el.getAttribute('aria-label') ?? '')
      || /unit/i.test(el.labels?.[0]?.textContent ?? '')
    const shown = (el: Element) => (el as HTMLElement).checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0
    return [...document.querySelectorAll('main input, main select, main textarea')]
      .filter((el) => !(el instanceof HTMLInputElement && ['hidden', 'file'].includes(el.type)))
      .filter((el) => shown(el) && !unitPicker(el)).length
  })
  expect(count).toBeGreaterThan(0)
  $testInfo.annotations.push({ type: 'main-flow-inputs', description: `${width}px: ${count}` })
  await $testInfo.attach(`main-flow-inputs-${width}`, { body: JSON.stringify({ width: Number(width), visibleInputs: count }), contentType: 'application/json' })
})

Then('the More tools evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  await moreTools(page).scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`more-tools-${name}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`more-tools-${name}`, { path, contentType: 'image/png' })
})
