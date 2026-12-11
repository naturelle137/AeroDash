import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'

// The fault is injected from the test side, so the production build carries no failure hook.
// Synthetic aircraft only; no operational performance validation.
test('a rendering error offline hides results, keeps saved data and restarts', async ({ page, context }, info) => {
  await openAdvancedSections(page)
  const logged: string[] = []
  page.on('console', (message) => logged.push(message.text()))
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'synthetic-render-error.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile: testPohAircraft() })),
  })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('QA')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only - no real POH')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)

  await context.setOffline(true)
  await page.goto('/performance')
  const profile = page.getByLabel('Aircraft profile', { exact: true })
  const selectProfile = async () => {
    await expect(profile.locator('option')).toHaveCount(2)
    await profile.selectOption((await profile.locator('option').nth(1).getAttribute('value'))!)
  }
  await selectProfile()
  await page.getByLabel('Mass (kg)', { exact: true }).fill('900')
  await page.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await page.getByLabel('Pressure altitude', { exact: true }).fill('1000')
  await page.getByLabel('Temperature (°C)', { exact: true }).fill('10')
  const distances = page.getByRole('region', { name: 'Base performance distances', exact: true })
  await expect(distances.locator('dd')).toHaveText(['220.0 m', '320.0 m', '420.0 m', '520.0 m'])

  await page.evaluate(() => {
    Number.prototype.toFixed = () => { throw new TypeError('synthetic render fault') }
  })
  await page.getByLabel('Mass (kg)', { exact: true }).fill('950')

  const failure = page.getByTestId('app-error')
  await expect(failure.getByRole('heading', { name: 'Application Error' })).toBeVisible()
  await expect(failure).toContainText('No results are shown')
  await expect(distances).toHaveCount(0)
  await expect(page.getByText('220.0 m')).toHaveCount(0)
  await expect(page.getByRole('banner')).toBeVisible()
  expect(logged.join('\n')).not.toContain('synthetic render fault')

  const restart = failure.getByRole('button', { name: 'Restart Application', exact: true })
  await expect(restart).toBeInViewport({ ratio: 1 })
  // The screen and its button must not be covered by shell chrome.
  await restart.click({ trial: true })
  const box = (await failure.boundingBox())!
  const header = (await page.getByRole('banner').boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(header.y + header.height)
  expect(box.x).toBeGreaterThanOrEqual(8)
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width - 8)
  const path = info.outputPath(`render-error-${page.viewportSize()!.width}.png`)
  await page.screenshot({ path })
  await info.attach('render-error', { path, contentType: 'image/png' })

  const reloaded = page.waitForEvent('load')
  await restart.click()
  await reloaded
  await expect(failure).toHaveCount(0)
  await selectProfile()
  await expect(profile).toContainText('D-TEST')
})
