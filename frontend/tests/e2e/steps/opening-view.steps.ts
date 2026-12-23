import { writeFile } from 'node:fs/promises'
import process from 'node:process'
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

// Visible means fully inside the viewport with nothing pinned (header, section strip, bottom bars) on
// top: the element just inside the top and the bottom edge must belong to the block. Checked for the
// title and the deciding rows: every load and fuel row, and the runway pair with the least to spare.
const answersInFirstViewport = async (page: Page, blockId: string) => {
  const probes = await page.evaluate((id) => {
    const block = document.querySelector(`[data-testid="decision-view"] [data-testid="decision-block-${id}"]`)
    if (!block) return []
    let rows = [...block.querySelectorAll<HTMLElement>('.decision-row')]
    if (id === 'runway') {
      const spare = (row: HTMLElement) => row.dataset.state === 'failing' ? -1
        : Number.parseFloat((row.querySelector('.decision-row__difference')?.textContent ?? '').replace(/[^\d.]/g, ''))
      rows = rows.filter(row => Number.isFinite(spare(row))).sort((a, b) => spare(a) - spare(b)).slice(0, 1)
    }
    return [block.querySelector('h3')!, ...rows].map((el) => {
      const box = el.getBoundingClientRect()
      const uncovered = (y: number) => block.contains(document.elementFromPoint(box.left + 8, y))
      return { name: el.textContent!.trim().replace(/\s+/g, ' '), top: box.top, bottom: box.bottom, height: window.innerHeight,
        uncovered: uncovered(box.top + 4) && uncovered(box.bottom - 4) }
    })
  }, blockId)
  expect(probes.length, `${blockId} renders a title and a deciding row`).toBeGreaterThan(1)
  for (const probe of probes) {
    expect(probe.top, `${probe.name} starts inside the viewport`).toBeGreaterThanOrEqual(0)
    expect(probe.bottom, `${probe.name} ends inside the viewport`).toBeLessThanOrEqual(probe.height)
    expect(probe.uncovered, `${probe.name} is not covered by pinned bars`).toBe(true)
  }
}

When('the pilot reloads Flight Prep', async ({ page }) => {
  await page.reload()
  await expect(page.getByLabel('Select aircraft')).toBeVisible()
})

When('the pilot chooses to edit the flight', async ({ page }) => {
  await page.getByTestId('edit-flight').click()
})

Then('the load, fuel and runway answers are in the first viewport', async ({ page }) => {
  // The scroll happens once the restored flight has computed.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  for (const id of ['load', 'fuel', 'runway']) await answersInFirstViewport(page, id)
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
