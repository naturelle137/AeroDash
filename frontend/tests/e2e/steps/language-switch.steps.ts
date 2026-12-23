import process from 'node:process'
import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then } = createBdd()

Given('the Flight Prep language viewport is {int} by {int}', async ({ page }, width: number, height: number) => {
  await page.setViewportSize({ width, height })
})

When('the pilot chooses the language {string}', async ({ page }, language: string) => {
  const button = page.getByTestId('app-language-switch').and(page.getByRole('button', { name: new RegExp(`: ${language}$`) }))
  if (await button.count()) await button.click()
})

When('the pilot switches the language to {string}', async ({ page }, language: string) => {
  await page.getByTestId('app-language-switch').and(page.getByRole('button', { name: new RegExp(`: ${language}$`) })).click()
})

Then('the Flight Prep is shown in Deutsch', async ({ page }) => {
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
  const shotDir = process.env.LANGUAGE_SHOTS
  if (shotDir) {
    const width = page.viewportSize()?.width
    const language = await page.locator('html').getAttribute('lang')
    await page.screenshot({ path: `${shotDir}/${(await page.evaluate(() => location.pathname)).replace(/\W+/g, '-').replace(/^-/, '')}-${language}-${width}.png`, fullPage: true })
  }
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main button, main label, main h1, main h2, main h3, main legend, main summary')]
      .filter((el) => el.offsetParent !== null && el.clientWidth > 4 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible')
      .map((el) => `${el.tagName} ${el.textContent?.trim().slice(0, 40)}`),
  )
  expect(clipped).toEqual([])
})

When('the pilot opens the screen {string}', async ({ page }, path: string) => {
  // Client-side navigation keeps the chosen language, which a reload would also do.
  await page.evaluate((target) => {
    window.history.pushState({}, '', target)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
})

Then('the screen heading is {string}', async ({ page }, heading: string) => {
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
})
