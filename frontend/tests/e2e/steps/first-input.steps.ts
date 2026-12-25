import process from 'node:process'
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { msg } from '../../fixtures/catalogue'

const { When, Then } = createBdd()

const language = async (page: Page) => (await page.locator('html').getAttribute('lang')) === 'de' ? 'de' as const : 'en' as const

async function capture(page: Page, name: string): Promise<void> {
  const dir = process.env.FIRST_INPUT_SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${await language(page)}-${page.viewportSize()!.width}-${name}.png` })
}

When('the pilot enters a payload', async ({ page }) => {
  await page.locator('.mass-station-input input').first().fill('80')
  // A flight-prep entry, so the notice can name the time it was saved.
  await page.locator('#weather-temperature').fill('12')
})

When('the pilot returns to Flight Prep after a reload', async ({ page }) => {
  // The draft is written after a pause; leaving from the top also opens the next visit there.
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(1000)
  await page.reload()
  // The seeded profile is unverified, so its entries return only after the acknowledgement.
  await page.locator('.draft-ack__btn--continue').click()
  await expect(page.getByTestId('restored-draft-banner')).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0))
})

Then('the date and time and the departure are on the first screen', async ({ page, $testInfo }) => {
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await capture(page, await page.getByTestId('restored-draft-banner').count() ? 'restored' : 'new')
  await $testInfo.attach('first screen', { body: await page.screenshot(), contentType: 'image/png' })
  for (const id of ['flight-datetime', 'flight-departure']) {
    const field = await page.locator(`#${id}`).evaluate(el => {
      const rect = el.getBoundingClientRect()
      const uncovered = [rect.top + 2, rect.bottom - 2].every(y => el.contains(document.elementFromPoint(rect.x + rect.width / 2, y)))
      // On phones the bar sits above the bottom navigation; on wide screens nothing covers the bottom.
      const bar = document.querySelector('.prep-bar__summary, .prep-bar .briefing-action')?.closest('.prep-bar')!.getBoundingClientRect()
      return { top: rect.top, bottom: rect.bottom, limit: innerWidth < 768 && bar ? bar.top : innerHeight, uncovered }
    })
    expect(field.top, `${id} starts on the screen`).toBeGreaterThanOrEqual(0)
    expect(field.bottom, `${id} ends above the bar`).toBeLessThanOrEqual(field.limit)
    expect(field.uncovered, `${id} is not covered`).toBe(true)
  }
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})

const sectionLinks = (page: Page) => page.locator('nav.prep-nav')

Then('the section links are left to the bar but reachable by keyboard', async ({ page }) => {
  const nav = sectionLinks(page)
  expect((await nav.boundingBox())!.height).toBeLessThanOrEqual(1)
  // Screen readers keep the landmark and its links.
  await expect(page.getByRole('navigation', { name: msg(await language(page), 'mb.nav.label') })).toHaveCount(1)
  await page.locator('#flight-datetime').focus()
  const first = nav.getByRole('link').first()
  for (let i = 0; i < 8 && !await first.evaluate(el => el === document.activeElement); i++) await page.keyboard.press('Shift+Tab')
  await expect(first).toBeFocused()
  await expect(first).toBeInViewport({ ratio: 1 })
  for (const link of await nav.getByRole('link').all()) {
    const box = (await link.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  }
  const last = nav.getByRole('link').last()
  await last.focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
})

Then('the section links are shown', async ({ page }) => {
  await expect(sectionLinks(page).getByRole('link').first()).toBeInViewport({ ratio: 1 })
  expect((await sectionLinks(page).boundingBox())!.height).toBeGreaterThanOrEqual(44)
})

Then('the restored draft notice says when it was saved and to check the values', async ({ page }) => {
  const notice = page.getByTestId('restored-draft-banner')
  await expect(notice).toBeInViewport({ ratio: 1 })
  const lang = await language(page)
  const [before, after] = msg(lang, 'mb.draft.message').split('{saved}')
  await expect(notice).toContainText(before!)
  await expect(notice).toContainText(after!)
  await expect(notice).toContainText(/\d{2}:\d{2}/)
})

Then('the demo and a new preparation are one tap away', async ({ page }) => {
  await expect(page.getByTestId('demo-start')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('new-preparation')).toBeInViewport({ ratio: 1 })
})

Then('clearing the restored draft still asks for confirmation', async ({ page }) => {
  await page.getByTestId('clear-draft').click()
  await expect(page.getByTestId('confirm-clear-draft')).toBeVisible()
  await page.getByRole('button', { name: msg(await language(page), 'mb.action.keep'), exact: true }).click()
  await expect(page.getByTestId('confirm-clear-draft')).toHaveCount(0)
  await expect(page.getByTestId('restored-draft-banner')).toBeVisible()
})

Then('the restored draft notice can be dismissed', async ({ page }) => {
  await page.getByRole('button', { name: msg(await language(page), 'mb.action.dismiss'), exact: true }).click()
  await expect(page.getByTestId('restored-draft-banner')).toHaveCount(0)
})
