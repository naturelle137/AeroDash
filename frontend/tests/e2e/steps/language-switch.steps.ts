import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then } = createBdd()

Given('the Flight Prep language viewport is {int} by {int}', async ({ page }, width: number, height: number) => {
  await page.setViewportSize({ width, height })
})

When('the pilot switches the language to {string}', async ({ page }, language: string) => {
  await page.getByTestId('app-language-switch').and(page.getByRole('button', { name: language, exact: true })).click()
})

Then('the Flight Prep is shown in German', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(page.getByLabel('Flugzeug wählen', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Select aircraft', { exact: true })).toHaveCount(0)
})

Then('the Flight Prep is shown in English', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByLabel('Select aircraft', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Flugzeug wählen', { exact: true })).toHaveCount(0)
})

Then('no Flight Prep text is clipped', async ({ page }) => {
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main button, main label, main h1, main h2, main h3, main legend, main summary')]
      .filter((el) => el.offsetParent !== null && el.clientWidth > 4 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible')
      .map((el) => `${el.tagName} ${el.textContent?.trim().slice(0, 40)}`),
  )
  expect(clipped).toEqual([])
})
