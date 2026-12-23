import { writeFile } from 'node:fs/promises'
import process from 'node:process'
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

// Visible means the title is fully inside the viewport and the block's first content line starts
// there too, with nothing pinned (header, section strip, bottom bars) on top of either: the element
// at the point just inside each must belong to the block.
const visibleInFirstViewport = async (page: Page, blockId: string) => {
  const result = await page.evaluate((id) => {
    const block = document.querySelector(`[data-testid="decision-view"] [data-testid="decision-block-${id}"]`)
    const title = block?.querySelector('h3')
    const first = title?.nextElementSibling
    if (!block || !title || !first) return null
    const probe = (el: Element) => {
      const box = el.getBoundingClientRect()
      const hit = document.elementFromPoint(box.left + 8, box.top + 4)
      return { top: box.top, bottom: box.bottom, covered: !hit || !block.contains(hit) }
    }
    return { height: window.innerHeight, title: probe(title), first: probe(first) }
  }, blockId)
  expect(result, `${blockId} renders a title and content`).not.toBeNull()
  if (!result) return
  expect(result.title.top, `${blockId} title starts inside the viewport`).toBeGreaterThanOrEqual(0)
  expect(result.title.bottom, `${blockId} title ends inside the viewport`).toBeLessThanOrEqual(result.height)
  expect(result.title.covered, `${blockId} title is not covered by pinned bars`).toBe(false)
  expect(result.first.top, `${blockId} content starts inside the viewport`).toBeLessThan(result.height)
  expect(result.first.covered, `${blockId} content start is not covered by pinned bars`).toBe(false)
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
  for (const id of ['load', 'fuel', 'runway']) await visibleInFirstViewport(page, id)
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
