import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { testPohAircraft } from '../../fixtures/poh-aircraft'

import { onPerformancePage } from '../../fixtures/overrides'
const { When, Then } = createBdd()
const takeoff = (page: Page) => page.getByRole('region', { name: 'Takeoff corrected distances', exact: true })

When('I import a synthetic POH profile for registration {string} without corrections', async ({ page }, registration: string) => {
  await page.goto('/fleet')
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'Test-wiring-only.aerodash.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile: { ...testPohAircraft(), registration, status: 'draft' } })),
  })
  await expect(page.getByRole('button', { name: `Edit ${registration}`, exact: true })).toBeVisible()
})

When('the pilot opens the POH corrections of {string}', async ({ page }, registration: string) => {
  await page.getByRole('button', { name: `Edit ${registration}`, exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Edit Aircraft' })).toBeVisible()
  await page.getByRole('button', { name: /^POH corrections/ }).click()
})

When('the pilot enters the synthetic {string} correction {string} of {string} % per {string} citing {string}',
  async ({ page }, phase: string, condition: string, percent: string, per: string, reference: string) => {
    const fieldset = page.getByRole('group', { name: phase, exact: true })
    await fieldset.getByLabel('Add a correction').selectOption({ label: condition })
    await fieldset.getByRole('button', { name: '+ Add correction' }).click()
    const row = fieldset.locator('.rule-row').filter({ hasText: condition }).first()
    await row.getByLabel(/^Change/).fill(percent)
    if (per) await row.getByLabel(/^per /).fill(per)
    await row.getByLabel('POH page / section').fill(reference)
  })

Then('the POH corrections step is complete and flagged synthetic', async ({ page }) => {
  await expect(page.getByRole('alert').filter({ hasText: 'Complete every correction' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Save/ })).toBeEnabled()
})

When('the pilot saves the aircraft', async ({ page }) => {
  await page.getByRole('button', { name: /^Save/ }).click()
  await expect(page).toHaveURL(/\/fleet/)
})

When('the pilot verifies {string} with initials {string} and revision {string}', async ({ page }, registration: string, initials: string, revision: string) => {
  await page.getByRole('button', { name: `Verify ${registration}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill(initials)
  await dialog.getByLabel('POH revision').fill(revision)
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
})

Then('the profile {string} is shown as Draft', async ({ page }, registration: string) => {
  await expect(page.locator('.profile-item').filter({ hasText: registration })).toContainText('Draft')
})

Then('the corrected takeoff distances cite {string} from the verified profile', async ({ page, $testInfo }, reference: string) => {
  await onPerformancePage(page)
  const region = takeoff(page)
  await expect(region).toContainText('Aircraft profile POH corrections')
  await expect(region).toContainText(reference)
  await expect(region.locator('dd').first()).toContainText(reference)
  expect(await page.locator('body').evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  await region.scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`poh-corrections-flight-prep-${page.viewportSize()!.width}.png`)
  await region.screenshot({ path })
  await $testInfo.attach('POH corrections in Flight Prep', { path, contentType: 'image/png' })
})

Then('the corrected takeoff distances do not use the profile corrections', async ({ page }) => {
  await onPerformancePage(page)
  await expect(takeoff(page)).not.toContainText('Aircraft profile POH corrections')
})

Then('the POH corrections editor is captured', async ({ page, $testInfo }) => {
  expect(await page.locator('body').evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const path = $testInfo.outputPath(`poh-corrections-editor-${page.viewportSize()!.width}.png`)
  await page.getByRole('button', { name: /^POH corrections/ }).locator('xpath=..').screenshot({ path })
  await $testInfo.attach('POH corrections editor', { path, contentType: 'image/png' })
})
