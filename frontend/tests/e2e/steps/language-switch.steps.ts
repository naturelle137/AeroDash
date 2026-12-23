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

When('the pilot opens the Briefing Pack', async ({ page }) => {
  await page.locator('.briefing-action button').click()
  await expect(page.locator('.mb-print-sheet')).toBeVisible()
})

// Words that only the other language's pack uses in headings, row labels and result lines.
const ENGLISH_PACK_WORDS = ['Flight Preparation Briefing Pack', 'Appendix', 'Applicable limit', 'Loading envelope chart', 'Generated:', 'Not entered', 'Source:']
const GERMAN_PACK_WORDS = ['Briefing-Paket zur Flugvorbereitung', 'Anhang', 'Geltende Grenze', 'Beladungs-Hüllkurvendiagramm', 'Erstellt:']

async function packText(page: import('@playwright/test').Page): Promise<string> {
  // The legal disclaimer is bilingual by design.
  return page.locator('.mb-print-sheet').evaluate((sheet) => {
    const copy = sheet.cloneNode(true) as HTMLElement
    copy.querySelectorAll('[data-pdf-small], nav').forEach((node) => node.remove())
    return copy.textContent ?? ''
  })
}

Then('the Briefing Pack is shown in {word}', async ({ page }, language: string) => {
  const text = await packText(page)
  const [present, absent] = language === 'Deutsch' ? [GERMAN_PACK_WORDS, ENGLISH_PACK_WORDS] : [ENGLISH_PACK_WORDS.slice(0, 5), GERMAN_PACK_WORDS]
  for (const word of present) expect(text).toContain(word)
  for (const word of absent) expect(text).not.toContain(word)
  // Decimal comma in German, decimal point in English, in the printed masses.
  expect(text).toMatch(language === 'Deutsch' ? /\d,\d kg/ : /\d\.\d kg/)
  expect(text).not.toMatch(language === 'Deutsch' ? /\d\.\d kg/ : /\d,\d kg/)
})

Then('the Briefing Pack chart is labelled in {word}', async ({ page }, language: string) => {
  const chart = page.locator('figure.briefing-chart')
  const axes = language === 'Deutsch' ? ['Schwerpunkt-Hebelarm (m)', 'Masse (kg)'] : ['CG Arm (m)', 'Mass (kg)']
  await expect(chart.locator('.axis-label')).toHaveText(axes)
  await expect(chart.locator('figcaption')).toContainText(language === 'Deutsch' ? 'Masse in kg; Schwerpunktarm in m' : 'Mass in kg; CG arm in m')
})

Then('the Briefing Pack evidence is captured for page one and the appendix', async ({ page }) => {
  const shotDir = process.env.LANGUAGE_SHOTS
  if (!shotDir) return
  const width = page.viewportSize()?.width
  const language = await page.locator('html').getAttribute('lang')
  const sheet = page.locator('.mb-print-sheet')
  await sheet.evaluate((el) => { el.parentElement!.scrollTop = 0 })
  await page.screenshot({ path: `${shotDir}/briefing-page-one-${language}-${width}.png` })
  await page.locator('.briefing-appendix').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: `${shotDir}/briefing-appendix-${language}-${width}.png` })
})
