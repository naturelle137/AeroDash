import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { mkdirSync } from 'node:fs'

const { Given, When, Then } = createBdd()

async function shot(page: Page, name: string): Promise<void> {
  const width = page.viewportSize()?.width ?? 0
  mkdirSync('../evidence/contribute', { recursive: true })
  await page.screenshot({ path: `../evidence/contribute/${name}-${width}.png`, fullPage: true })
}

async function fillDefect(page: Page): Promise<void> {
  await page.getByTestId('category-defect').click()
  await page.getByTestId('bug-title').fill('CG marker drifts')
  await page.getByTestId('bug-description').fill('CG marker drifts.')
  await page.getByTestId('bug-reproduction').fill('1. Open M&B.')
  await page.getByTestId('bug-severity').selectOption({ index: 1 })
  await page.getByTestId('bug-environment').fill('Desktop Chrome')
}

Given('the pilot opens Contribute at {int} px', async ({ page }, width: number) => {
  await page.setViewportSize({ width, height: 900 })
  await page.goto('/contribute')
  await expect(page.getByTestId('contribute-category-grid')).toBeVisible()
})

When('the pilot opens the help for the defect channel', async ({ page }) => {
  await page.getByRole('button', { name: 'Report a defect info' }).click()
})

Then('the defect channel explanation is shown', async ({ page }) => {
  await expect(page.getByRole('note').filter({ hasText: 'wrong number' })).toBeVisible()
  await shot(page, 'help')
})

Then('the category screen is still shown', async ({ page }) => {
  await expect(page.getByTestId('contribute-category-grid')).toBeVisible()
})

When('the pilot submits a defect report and the GitHub tab opens', async ({ page, context }) => {
  await context.route('https://github.com/**', (route) => route.fulfill({ body: 'ok' }))
  await fillDefect(page)
  await page.getByTestId('bug-submit').click()
})

When('the pilot submits a defect report and the popup is blocked', async ({ page }) => {
  await page.evaluate(() => {
    window.open = () => null
  })
  await fillDefect(page)
  await page.getByTestId('bug-submit').click()
})

Then('the category screen shows that the report was handed to GitHub', async ({ page }) => {
  await expect(page.getByTestId('contribute-category-grid')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'handed to GitHub' })).toBeVisible()
  await shot(page, 'handed-off')
})

Then('the report and the fallback link are still shown', async ({ page }) => {
  await expect(page.getByTestId('bug-title')).toHaveValue('CG marker drifts')
  await expect(page.getByTestId('contribute-popup-blocked-link')).toBeVisible()
  await shot(page, 'blocked')
})

When('the pilot activates the fallback link', async ({ page, context }) => {
  await context.route('https://github.com/**', (route) => route.fulfill({ body: 'ok' }))
  await page.getByTestId('contribute-popup-blocked-link').click()
})
