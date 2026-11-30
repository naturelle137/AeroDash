import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { readStoredProfile } from '../fixtures/fleet-seed'

const { When, Then } = createBdd()
const id = '00000000-0000-4000-a000-000000000232'

When('the pilot creates a checklist with two items and moves the second item up at width {int}', async ({ page }, width: number) => {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`/fleet/${id}/edit`)
  await page.getByRole('button', { name: 'Checklists' }).click()
  await page.getByRole('button', { name: 'Add checklist' }).click()
  await expect(page.getByRole('button', { name: 'Save Draft' })).toBeDisabled()
  await page.getByLabel('Checklist title', { exact: true }).fill('Synthetic pre-flight')
  await page.getByRole('button', { name: 'Add item to checklist 1' }).click()
  await page.getByLabel('Checklist 1 item 1', { exact: true }).fill('First check')
  await page.getByRole('button', { name: 'Add item to checklist 1' }).click()
  await page.getByLabel('Checklist 1 item 2', { exact: true }).fill('Second check')
  await page.getByRole('button', { name: 'Move checklist 1 item 2 up' }).click()
  await page.screenshot({ path: `${process.env.TMPDIR}/checklists-${width}.png`, fullPage: true })
  await page.getByRole('button', { name: 'Save Draft' }).click()
  await expect(page).toHaveURL(/\/fleet$/)
})

Then('the saved checklist keeps its title and item order after reload at width {int}', async ({ page }, _width: number) => {
  await page.reload()
  const profile = await readStoredProfile(page, 'D-EBPN') as { checklistScaffold: unknown[] }
  expect(profile.checklistScaffold).toEqual([{ title: 'Synthetic pre-flight', items: ['Second check', 'First check'] }])
  await page.goto(`/fleet/${id}/edit`)
  await page.getByRole('button', { name: 'Checklists' }).click()
  await expect(page.getByLabel('Checklist 1 item 1', { exact: true })).toHaveValue('Second check')
})
