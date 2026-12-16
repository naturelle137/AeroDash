import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, Then } = createBdd()

Given('the pilot opens AeroDash for the sync-off check', async ({ page }) => {
  await page.goto('/')
})

Then('no Settings or sign-in entry exists and the settings address returns home', async ({ page }) => {
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /sign in/i })).toHaveCount(0)
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/$/)
})
