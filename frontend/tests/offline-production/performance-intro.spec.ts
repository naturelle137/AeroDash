import { expect, test, type Page } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'

const shots = '../docs/pr-artifacts/agent-8448'

/** A short phone screen, so intro text that grows again pushes the select out of view. */
async function openPerformance(page: Page, width: number) {
  await page.setViewportSize({ width, height: 667 })
  await page.goto('/performance')
}

test('the profile select is visible on first load without scrolling', async ({ page }, info) => {
  const width = page.viewportSize()!.width
  await openPerformance(page, width)
  await page.getByTestId('disclaimer-gate-accept').click()
  const select = page.getByLabel('Aircraft profile', { exact: true })
  await expect(select).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('link', { name: 'Import, review or verify profiles in Fleet.' })).toBeVisible()
  await page.screenshot({ path: `${shots}/empty-${info.project.name}.png`, animations: 'disabled' })

  await page.goto('/fleet')
  await page.locator('#import-file-input').setInputFiles({
    name: 'Test-wiring-only.aerodash.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile: testPohAircraft() })),
  })
  await expect(page.locator('.profile-item')).toHaveCount(1)
  await openPerformance(page, width)
  await expect(select.locator('option')).toHaveCount(2)
  await expect(select).toBeInViewport({ ratio: 1 })
  await select.selectOption({ index: 1 })
  await expect(page.getByText('not aviation certification')).toBeVisible()
  // A tall viewport keeps the fixed navigation out of the section capture.
  await page.setViewportSize({ width, height: 1600 })
  await page.locator('[aria-labelledby="aircraft-heading"]').screenshot({ path: `${shots}/selected-${info.project.name}.png`, animations: 'disabled' })
})
