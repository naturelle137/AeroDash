import { expect, test } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { saveRunwayInputs } from '../runway-save'

// Synthetic values test interface wiring only.
test('verify one field, reload and mark all in the saved runway', async ({ page, context }, info) => {
  await openAdvancedSections(page)
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const form = page.getByRole('form', { name: 'Manual runway', exact: true })
  await form.getByLabel('ICAO location indicator', { exact: true }).fill('TEST')
  await form.getByLabel('Runway designator', { exact: true }).fill('09')
  await form.getByLabel('TORA — takeoff run available', { exact: true }).fill('1000')
  await form.getByLabel('LDA — landing distance available', { exact: true }).fill('900')
  await form.getByLabel('Field elevation', { exact: true }).fill('100')
  await form.getByLabel('Surface type', { exact: true }).selectOption('paved')
  await form.getByLabel('Surface condition', { exact: true }).selectOption('dry')
  await form.getByLabel('Source reference', { exact: true }).fill('Synthetic source')
  await saveRunwayInputs(form)
  const saved = page.getByRole('region', { name: 'Saved manual runway' })
  await saved.getByRole('button', { name: 'Unverified TORA' }).click()
  await expect(saved.getByRole('button', { name: 'Verified TORA' })).toHaveAttribute('aria-pressed', 'true')
  await expect(saved.getByRole('button', { name: 'Unverified LDA' })).toBeVisible()
  await saved.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `../docs/pr-artifacts/7828/runway-${info.project.name}.png`, animations: 'disabled' })
  await context.setOffline(true)
  await page.reload()
  await expect(saved.getByRole('button', { name: 'Verified TORA' })).toBeVisible()
  await saved.getByRole('button', { name: 'Mark declaration as verified against its source' }).click()
  await expect(saved.getByRole('button', { name: 'Verified LDA' })).toHaveAttribute('aria-pressed', 'true')
})
