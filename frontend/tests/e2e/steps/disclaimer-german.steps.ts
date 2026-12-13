import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then, After } = createBdd()

let gate: { page: Page; close: () => Promise<void> } | null = null

// A fresh context without the global acknowledgement seed, so the real gate shows.
Given(
  'a pilot whose browser language is German opens AeroDash for the first time',
  async ({ browser }) => {
    const context = await browser.newContext({ locale: 'de-DE' })
    const page = await context.newPage()
    gate = { page, close: () => context.close() }
    await page.goto('/')
  },
)

After(async () => {
  await gate?.close()
  gate = null
})

function gatePage(): Page {
  if (!gate) throw new Error('gate page not opened')
  return gate.page
}

Then('the disclaimer is shown in German', async () => {
  const gate = gatePage().getByTestId('disclaimer-gate')
  await expect(gate.getByRole('heading', { name: 'AeroDash dient nur der Unterstützung' })).toBeVisible()
  await expect(gate.getByText('KEIN ZERTIFIZIERTES LUFTFAHRTGERÄT')).toBeVisible()
})

Then('the disclaimer is shown in English', async () => {
  const gate = gatePage().getByTestId('disclaimer-gate')
  await expect(gate.getByRole('heading', { name: 'AeroDash is Advisory Only' })).toBeVisible()
})

Then(
  'the disclaimer fits narrow and wide screens without horizontal scrolling',
  async () => {
    const page = gatePage()
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      const gate = page.locator('.disclaimer-gate')
      const overflow = await gate.evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(overflow, `gate overflow at ${width}px`).toBeLessThanOrEqual(0)
      for (const btn of await page.locator('.disclaimer-gate button').all()) {
        const box = await btn.boundingBox()
        expect(box!.height).toBeGreaterThanOrEqual(44)
        expect(box!.width).toBeGreaterThanOrEqual(44)
        expect(box!.x + box!.width).toBeLessThanOrEqual(width)
      }
    }
  },
)

When('the pilot accepts the German disclaimer', async () => {
  await gatePage().getByRole('button', { name: /Ich bin der verantwortliche Luftfahrzeugführer/ }).click()
})

Then('AeroDash is usable', async () => {
  await expect(gatePage().getByTestId('disclaimer-gate')).toHaveCount(0)
})

Then('the About page shows the disclaimer in German', async () => {
  const page = gatePage()
  await page.getByRole('link', { name: 'About', exact: true }).click()
  await expect(page.getByTestId('about-disclaimer').getByText('KEIN ZERTIFIZIERTES LUFTFAHRTGERÄT')).toBeVisible()
})

When('the pilot switches the disclaimer to English', async () => {
  await gatePage().getByTestId('disclaimer-language-en').click()
})

When('reloads AeroDash', async () => {
  await gatePage().reload()
})
