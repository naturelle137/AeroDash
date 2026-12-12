import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { readStoredProfile } from '../fixtures/fleet-seed'

const { When, Then } = createBdd()

const exitDialog = (page: import('@playwright/test').Page) =>
  page.getByRole('dialog', { name: 'Leave the aircraft editor?' })

When(
  'the pilot edits the aircraft {string} and changes its source unit at width {int}',
  async ({ page }, registration: string, width: number) => {
    await page.setViewportSize({ width, height: 900 })
    await page.getByRole('button', { name: `Edit ${registration}`, exact: true }).click()
    await page.getByLabel('POH Mass Unit', { exact: true }).selectOption('lb')
    await page.getByRole('button', { name: 'Change unit, keep numbers', exact: true }).click()
    await expect(page.getByText('Unsaved changes')).toBeVisible()
  },
)

When('the pilot cancels the edit', async ({ page }) => {
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
})

When('the pilot goes back in the browser', async ({ page }) => {
  await page.goBack()
})

Then('the editor asks whether to discard the changes', async ({ page }) => {
  await expect(exitDialog(page)).toBeVisible()
  await expect(exitDialog(page).getByRole('button', { name: 'Keep editing' })).toBeFocused()
  await page.screenshot({ path: `${process.env.TMPDIR}/editor-unsaved-${page.viewportSize()?.width}.png`, fullPage: true })
})

When('the pilot chooses to keep editing', async ({ page }) => {
  await exitDialog(page).getByRole('button', { name: 'Keep editing' }).click()
})

When('the pilot chooses to discard the changes', async ({ page }) => {
  await exitDialog(page).getByRole('button', { name: 'Discard changes' }).click()
})

Then('the pilot is still editing the aircraft', async ({ page }) => {
  await expect(exitDialog(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/edit$/)
  await expect(page.getByLabel('POH Mass Unit', { exact: true })).toHaveValue('lb')
})

Then('the pilot has left the aircraft editor', async ({ page }) => {
  await expect(page).toHaveURL(/\/fleet$/)
})

Then('the stored profile {string} keeps its source unit', async ({ page }, registration: string) => {
  const stored = (await readStoredProfile(page, registration)) as { sourceUnit: string }
  expect(stored.sourceUnit).toBe('kg')
})
