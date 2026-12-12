import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { readStoredProfile } from '../fixtures/fleet-seed'

const { Given, When, Then } = createBdd()

const unitDialog = (page: Page) => page.getByRole('dialog', { name: 'Change the POH unit?' })
const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${process.env.TMPDIR}/${name}-${page.viewportSize()?.width}.png` })

Given('the pilot uses a screen {int} pixels wide', async ({ page }, width: number) => {
  await page.setViewportSize({ width, height: 900 })
})

When('the pilot declares the POH units {string} and {string}', async ({ page }, mass: string, arm: string) => {
  await page.getByLabel('POH Mass Unit', { exact: true }).selectOption(mass)
  await page.getByLabel('POH Arm Unit', { exact: true }).selectOption(arm)
  await page.getByLabel('POH Arm Unit', { exact: true }).scrollIntoViewIfNeeded()
  await shot(page, 'wizard-units')
})

Then('the station arm is labelled in {string}', async ({ page }, arm: string) => {
  const label = page.locator('.load-point-row').last().getByText(`Arm (${arm})`)
  await expect(label).toBeVisible()
  await label.scrollIntoViewIfNeeded()
  await shot(page, 'wizard-station')
})

Then('the review states the POH units {string} and {string}', async ({ page }, mass: string, arm: string) => {
  const identity = page.locator('.review-dl').first()
  await expect(identity).toContainText(new RegExp(`POH Mass Unit\\s*${mass}\\s*POH Arm Unit\\s*${arm}`))
  await shot(page, 'wizard-review')
})

When('the pilot reopens the aircraft {string} after a reload', async ({ page }, registration: string) => {
  await page.reload()
  await page.getByRole('button', { name: `Edit ${registration}`, exact: true }).click()
})

Then('the editor shows the POH units {string} and {string}', async ({ page }, mass: string, arm: string) => {
  await expect(page.getByLabel('POH Mass Unit', { exact: true })).toHaveValue(mass)
  await expect(page.getByLabel('POH Arm Unit', { exact: true })).toHaveValue(arm)
})

When('the pilot picks the arm unit {string}', async ({ page }, arm: string) => {
  await page.getByLabel('POH Arm Unit', { exact: true }).selectOption(arm)
})

Then('the pilot is asked to confirm that entered numbers are not converted', async ({ page }) => {
  await expect(unitDialog(page)).toContainText('Entered numbers are not converted')
  await expect(unitDialog(page).getByRole('button', { name: 'Keep current unit' })).toBeFocused()
  await shot(page, 'editor-confirm')
})

When('the pilot keeps the current unit', async ({ page }) => {
  await unitDialog(page).getByRole('button', { name: 'Keep current unit' }).click()
  await expect(unitDialog(page)).toHaveCount(0)
})

Then(
  '{string} is stored with source unit {string}, empty CG {float} and station arm {float}',
  async ({ page }, registration: string, sourceUnit: string, emptyCg: number, arm: number) => {
    const stored = (await readStoredProfile(page, registration)) as {
      sourceUnit: string
      weighingReports: { emptyCg: number }[]
      loadPoints: { arm: number }[]
    }
    expect(stored.sourceUnit).toBe(sourceUnit)
    expect(stored.weighingReports[0]!.emptyCg).toBe(emptyCg)
    expect(stored.loadPoints[0]!.arm).toBe(arm)
  },
)
