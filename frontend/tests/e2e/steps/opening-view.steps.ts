import { writeFile } from 'node:fs/promises'
import process from 'node:process'
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { saveRunwayInputs } from '../../runway-save'

const { When, Then } = createBdd()

// A clearway makes TORA and TODA differ, which is when the ground roll has its own comparison.
When('the pilot states a TODA of {string} m for that runway', async ({ page }, toda: string) => {
  const form = page.getByRole('form', { name: 'Manual runway' })
  await form.locator('#manual-runway-toda').fill(toda)
  await saveRunwayInputs(form)
})

// Visible means fully inside the viewport with nothing pinned (header, section strip, bottom bars) on
// top: the element just inside the top and the bottom edge must belong to the block. Checked for the
// title and the deciding rows: every load and fuel row, and the runway pair with the least to spare.
// The pairs of one leg (takeoff or landing) a block has to show: the one with the least to spare.
type Pick = 'all' | 'runway' | 'failing'
const answersInFirstViewport = async (page: Page, blockSelector: string, pick: Pick) => {
  const probes = await page.evaluate(([selector, pick]) => {
    const block = document.querySelector(`[data-testid="decision-view"] ${selector}`)
    if (!block) return []
    let rows = [...block.querySelectorAll<HTMLElement>('.decision-row')]
    // The difference reads "240 m to spare" in every language; its first number is the margin.
    const spare = (row: HTMLElement) => row.dataset.state === 'failing' ? -1
      : Number.parseFloat((row.querySelector('.decision-row__difference')?.textContent ?? '').replace(/[^\d]/g, ''))
    if (pick === 'runway') {
      rows = [['-tor', '-tod'], ['-ld', '-lr']].flatMap(leg => rows
        .filter(row => leg.some(id => row.dataset.testid!.endsWith(id)) && Number.isFinite(spare(row)))
        .sort((a, b) => spare(a) - spare(b)).slice(0, 1))
    }
    if (pick === 'failing') rows = rows.filter(row => row.dataset.state === 'failing').slice(0, 1)
    return [block.querySelector('h3')!, ...rows].map((el) => {
      const box = el.getBoundingClientRect()
      const uncovered = (y: number) => block.contains(document.elementFromPoint(box.left + 8, y))
      return { name: el.textContent!.trim().replace(/\s+/g, ' '), top: box.top, bottom: box.bottom, height: window.innerHeight,
        uncovered: uncovered(box.top + 4) && uncovered(box.bottom - 4) }
    })
  }, [blockSelector, pick] as const)
  expect(probes.length, `${blockSelector} renders a title and a deciding row`).toBeGreaterThan(pick === 'runway' ? 2 : 1)
  for (const probe of probes) {
    expect(probe.top, `${probe.name} starts inside the viewport`).toBeGreaterThanOrEqual(0)
    expect(probe.bottom, `${probe.name} ends inside the viewport`).toBeLessThanOrEqual(probe.height)
    expect(probe.uncovered, `${probe.name} is not covered by pinned bars`).toBe(true)
  }
}

const block = (id: string) => `[data-testid="decision-block-${id}"]`
// The scroll happens once the restored flight has computed.
const openedOnAnswers = (page: Page) => expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)

Then('the load and fuel answers and the tightest pair of each leg are in the first viewport', async ({ page }) => {
  await openedOnAnswers(page)
  await expect(page.getByTestId('decision-view').locator('[data-state="missing"]').first()).toBeAttached()
  await answersInFirstViewport(page, block('load'), 'all')
  await answersInFirstViewport(page, block('fuel'), 'all')
  await answersInFirstViewport(page, block('runway'), 'runway')
})

Then('a failing pair is in the first viewport', async ({ page }) => {
  await openedOnAnswers(page)
  await answersInFirstViewport(page, '[data-testid^="decision-block-"]:has(.decision-row--failing)', 'failing')
})

const WITHHELD = { en: 'missing: loading within limits', de: 'fehlt: Beladung innerhalb der Grenzen' }

Then('the runway answers in {string} wait for a loading within limits', async ({ page }, language: string) => {
  const view = page.getByTestId('decision-view')
  const text = WITHHELD[language === 'English' ? 'en' : 'de']
  const rows = view.getByTestId(/^decision-row-.*-(tor|tod|ld|lr)$/)
  expect(await rows.count()).toBeGreaterThan(3)
  for (const row of await rows.all()) await expect(row).toContainText(text)
  await expect(view).not.toContainText(/missing: (loading(?! within)|trip fuel)|fehlt: (Beladung(?! innerhalb)|Streckenkraftstoff)/)
  await rows.first().getByRole('link').click()
  await expect(page.locator('#prep-card-mb, [id^="station-"]').first()).toBeInViewport()
})

Then('the load answer names {string} against {string}', async ({ page }, name: string, limit: string) => {
  const row = page.getByTestId('decision-view').getByTestId(/^decision-row-load-(mzfm|station-limit-\d+)$/)
  await expect(row).toHaveAttribute('data-state', 'failing')
  await expect(row).toContainText(name)
  await expect(row).toContainText(limit)
})

Then('briefing pack page one in {string} repeats that wording', async ({ page }, language: string) => {
  await page.getByRole('button', { name: language === 'English' ? 'Briefing Pack' : 'Briefing-Paket' }).first().click()
  await expect(page.getByTestId('decision-view-print')).toContainText(WITHHELD[language === 'English' ? 'en' : 'de'])
})

Then('the centre of gravity answers are withheld for the mass', async ({ page }) => {
  const rows = page.getByTestId('decision-view').getByTestId(/^decision-row-.*-cg-(takeoff|landing)$/)
  await expect(rows).toHaveCount(2)
  for (const row of await rows.all()) await expect(row).toHaveAttribute('data-state', 'missing')
})

Then('every condition note is one line without the pressure altitude derivation', async ({ page }) => {
  const view = page.getByTestId('decision-view')
  await expect(view).not.toContainText(/derived|unrounded|abgeleitet|ungerundet/)
  const notes = await view.locator('.decision-group-note').evaluateAll(all => all.map((note) => {
    const range = document.createRange()
    range.selectNodeContents(note)
    // Spare width covers the wider fonts of other systems.
    return { text: note.textContent!, lines: range.getClientRects().length, spare: note.clientWidth - range.getBoundingClientRect().width }
  }))
  expect(notes.length).toBeGreaterThan(1)
  for (const note of notes) {
    expect(note.text).toMatch(/°C · .+, .+/)
    expect(note.lines, `${note.text} is one line`).toBe(1)
    expect(note.spare, `${note.text} has spare width`).toBeGreaterThanOrEqual(12)
  }
})

When('the pilot opens the briefing pack in {string}', async ({ page }, language: string) => {
  await page.getByRole('button', { name: language === 'English' ? 'Briefing Pack' : 'Briefing-Paket' }).first().click()
})

Then('the briefing appendix states how each pressure altitude was derived in {string}', async ({ page }, language: string) => {
  const derived = language === 'English' ? 'derived from' : 'abgeleitet aus'
  const pack = page.getByRole('dialog')
  for (const place of ['EDXB runway 05', 'LOWI runway 08']) {
    await expect(pack.getByRole('region', { name: new RegExp(place.replace(' runway', ',? (runway|Piste)')) })).toContainText(derived)
  }
})

When('the pilot reloads Flight Prep', async ({ page }) => {
  // A restored scroll position would read as the app scrolling to the answers.
  await page.evaluate(() => {
    history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
  })
  await page.reload()
  await expect(page.locator('#aircraft-select')).toBeVisible()
})

// The switch offers only the other language.
When('the pilot uses Flight Prep in {string}', async ({ page }, language: string) => {
  if (language === 'English') return
  await page.getByTestId('app-language-switch').and(page.getByRole('button', { name: new RegExp(`: ${language}$`) })).click()
})

When('the pilot chooses to edit the flight', async ({ page }) => {
  await page.getByTestId('edit-flight').click()
})

Then('the load, fuel and runway answers are in the first viewport', async ({ page }) => {
  await openedOnAnswers(page)
  await answersInFirstViewport(page, block('load'), 'all')
  await answersInFirstViewport(page, block('fuel'), 'all')
  await answersInFirstViewport(page, block('runway'), 'runway')
})

Then('the Flight step is in the first viewport', async ({ page }) => {
  const box = await page.locator('#prep-card-flight').boundingBox()
  expect(box!.y).toBeLessThan(page.viewportSize()!.height)
})

Then('the opening view evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const body = await page.screenshot()
  await $testInfo.attach(`Opening view ${name}`, { body, contentType: 'image/png' })
  if (process.env.PR_ARTIFACTS) await writeFile(`${process.env.PR_ARTIFACTS}/opening-${name}.png`, body)
})
