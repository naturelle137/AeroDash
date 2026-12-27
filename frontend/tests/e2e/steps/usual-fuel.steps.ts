import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import process from 'node:process'

const { When, Then } = createBdd()

const fuel = (page: Page) => page.locator('.fuel-planner')

async function openFlightPrep(page: Page): Promise<void> {
  await page.locator('nav a[href="/mass-balance"]:visible').first().click()
  await acknowledgeDraft(page)
}

/** The aircraft is a draft after saving, so a fresh load asks the pilot to acknowledge it. */
async function acknowledgeDraft(page: Page): Promise<void> {
  const acknowledge = page.getByRole('button', { name: /^(Continue anyway|Trotzdem fortfahren)$/ })
  await expect(acknowledge.or(page.locator('#fe-consumption'))).toBeVisible()
  if (await acknowledge.isVisible()) await acknowledge.click()
  await expect(page.locator('#fe-consumption')).toBeVisible()
}

async function reopen(page: Page): Promise<void> {
  await page.reload()
  if (page.url().includes('/mass-balance')) await acknowledgeDraft(page)
}

/** Screenshots are written only when a directory is named; the normal run leaves the tree alone. */
async function capture(page: Page, name: string, target: string): Promise<void> {
  const directory = process.env.USUAL_FUEL_SHOTS
  if (!directory) return
  for (const language of ['en', 'de']) {
    await page.evaluate((value) => localStorage.setItem('aerodash.disclaimer.lang.v1', value), language)
    await reopen(page)
    const element = page.locator(target)
    if (target === '.usual-fuel' && !(await element.isVisible())) await page.getByRole('button', { name: /Usual fuel figures|Übliche Kraftstoffwerte/ }).click()
    // The sticky bars would otherwise cover parts of a tall element.
    await element.screenshot({ path: `${directory}/${name}-${language}.png`, style: 'header, nav, footer, .prep-bar, .editor-footer, .app-header { visibility: hidden !important }' })
  }
  await page.evaluate(() => localStorage.setItem('aerodash.disclaimer.lang.v1', 'en'))
  await reopen(page)
}

When('the pilot plans fuel by duration with consumption {string} kg, duration {string}, reserve {string} and taxi {string} kg',
  async ({ page }, consumption: string, minutes: string, reserve: string, taxi: string) => {
    await fuel(page).getByLabel('Planning method').selectOption('duration')
    await fuel(page).locator('#fe-consumption').fill(consumption)
    await fuel(page).locator('#fe-trip').fill(minutes)
    await fuel(page).locator('#fe-reserve').fill(reserve)
    if (!(await fuel(page).locator('#fe-taxi').isVisible())) await fuel(page).getByText('Taxi, extra, usual values (optional)').click()
    await fuel(page).locator('#fe-taxi').fill(taxi)
  })

When('the pilot saves them as the usual values of the verified aircraft', async ({ page }) => {
  const save = page.getByTestId('save-usual-fuel')
  await save.click()
  await expect(fuel(page)).toContainText('back to a draft')
  await save.click()
  await expect(fuel(page)).toContainText('Saved to the aircraft profile.')
})

async function holds(page: Page, consumption: string, reserve: string, taxi: string): Promise<void> {
  await expect(fuel(page).locator('#fe-consumption')).toHaveValue(consumption)
  await expect(fuel(page).locator('#fe-reserve')).toHaveValue(reserve)
  await expect(fuel(page).locator('#fe-taxi')).toHaveValue(taxi)
}

Then('the fuel step holds consumption {string}, reserve {string} and taxi {string}',
  async ({ page }, consumption: string, reserve: string, taxi: string) => holds(page, consumption, reserve, taxi))

Then('the fuel step holds consumption {string}, reserve {string} and taxi {string} from the aircraft',
  async ({ page }, consumption: string, reserve: string, taxi: string) => {
    await holds(page, consumption, reserve, taxi)
    await expect(fuel(page).getByTestId('from-aircraft')).toHaveCount(4)
    expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  })

When('the pilot changes the usual consumption to {string} in the aircraft profile', async ({ page }, value: string) => {
  // The preparation saves shortly after an entry.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('aerodash:flightprep:draft'))).toContain('"consumption":"30"')
  await page.locator('nav a[href="/fleet"]:visible').first().click()
  await page.getByRole('button', { name: /^Edit/ }).first().click()
  await page.getByRole('button', { name: 'Usual fuel figures' }).click()
  await page.getByLabel('Usual planned consumption', { exact: true }).fill(value)
  await page.getByLabel('Consumption source', { exact: true }).fill('Synthetic test source')
  await page.getByRole('button', { name: 'Save Draft' }).click()
  await expect(page).toHaveURL(/\/fleet$/)
  await openFlightPrep(page)
})

Then('the usual fuel figures are captured as {string}', async ({ page }, name: string) => capture(page, name, '.fuel-planner'))

Then('the usual fuel profile section is captured as {string}', async ({ page }, name: string) => {
  if (!process.env.USUAL_FUEL_SHOTS) return
  await page.locator('nav a[href="/fleet"]:visible').first().click()
  await page.getByRole('button', { name: /^Edit/ }).first().click()
  await capture(page, name, '.usual-fuel')
  await openFlightPrep(page)
})
