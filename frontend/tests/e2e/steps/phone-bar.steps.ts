import process from 'node:process'
import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { msg } from '../../fixtures/catalogue'

const { Then } = createBdd()

const STEPS = ['flight', 'aircraft', 'mb', 'fuel', 'weather', 'performance', 'summary']

async function atStep(page: Page, step: string): Promise<void> {
  await page.evaluate((id) => {
    const card = document.getElementById(`prep-card-${id}`)!
    window.scrollTo(0, card.getBoundingClientRect().top + window.scrollY - 8)
  }, step)
  // The chips follow a scroll one frame later.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}

async function everyStep(page: Page, check: (step: string) => Promise<void>): Promise<void> {
  for (const step of STEPS) {
    await atStep(page, step)
    await check(step)
  }
}

/** Height of the viewport rows covered by fixed or pinned elements. */
const chromeHeight = (page: Page) => page.evaluate(() => {
  const covered = new Set<number>()
  for (const el of document.querySelectorAll<HTMLElement>('body *')) {
    const { position, visibility, top } = getComputedStyle(el)
    if (visibility === 'hidden' || (position !== 'fixed' && position !== 'sticky')) continue
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) continue
    // A sticky element counts only while it is actually pinned.
    if (position === 'sticky' && Math.abs(rect.top - (Number.parseFloat(top) || 0)) > 1) continue
    for (let y = Math.max(0, Math.floor(rect.top)); y < Math.min(innerHeight, Math.ceil(rect.bottom)); y++) covered.add(y)
  }
  return covered.size
})

Then('at every step the fixed chrome is at most {int} pixels high', async ({ page, $testInfo }, limit: number) => {
  const language = await page.locator('html').getAttribute('lang')
  // The top of the page is measured too: the header is in view there but not fixed.
  await page.evaluate(() => window.scrollTo(0, 0))
  expect(await chromeHeight(page)).toBeLessThanOrEqual(limit)
  await everyStep(page, async (step) => {
    expect(await chromeHeight(page), `fixed chrome at ${step}`).toBeLessThanOrEqual(limit)
    const clipped = await page.locator('.prep-bar').evaluate(bar => {
      const view = bar.querySelector('.prep-bar__steps')!.getBoundingClientRect()
      return [...bar.querySelectorAll<HTMLElement>('.prep-sticky-strip__short-title, .prep-bar__summary, .cta-btn')]
        .filter(el => {
          const rect = el.getBoundingClientRect()
          if (!rect.width) return false
          // A chip swiped out of view is not clipped; a partly visible one is.
          const chip = el.closest('.prep-sticky-strip')?.getBoundingClientRect()
          if (chip && (chip.right <= view.left + 1 || chip.left >= view.right - 1)) return false
          if (chip && (chip.left < view.left - 1 || chip.right > view.right + 1)) return true
          return el.scrollWidth > el.clientWidth + 1 || rect.right > innerWidth
        })
        .map(el => el.textContent?.trim())
    })
    expect(clipped, `clipped bar text at ${step}`).toEqual([])
    // CI and phones render wider fonts than this machine may: a label that only just fits is clipped there.
    const tight = await page.locator('.prep-bar .prep-sticky-strip__short-title').evaluateAll(titles => titles
      .filter(el => {
        const chip = el.closest('button')!.getBoundingClientRect().width
        return chip > 0 && chip - el.scrollWidth < 12
      })
      .map(el => el.textContent?.trim()))
    expect(tight, `step labels without spare width at ${step}`).toEqual([])
    const dir = process.env.PHONE_BAR_SHOTS
    if (dir && ['flight', 'fuel', 'summary'].includes(step)) await page.screenshot({ path: `${dir}/${language}-390-${step}.png` })
  })
  await $testInfo.attach(`phone-bar-${language}`, { body: await page.screenshot(), contentType: 'image/png' })
})

Then('at every step one tap opens the Summary', async ({ page }) => {
  await everyStep(page, async (step) => {
    await page.getByTestId('prep-bar-summary').click()
    await expect.poll(() => page.locator('#prep-card-summary').evaluate(el => {
      const rect = el.getBoundingClientRect()
      const bar = document.querySelector('.prep-bar')!.getBoundingClientRect()
      const from = window.scrollY
      // The jump is animated: a later scroll of this test must not race its remaining frames.
      return new Promise<boolean>(done => setTimeout(() => {
        done(window.scrollY === from && rect.top >= 0 && rect.top < bar.top / 2)
      }, 100))
    }), { message: `Summary from ${step}` }).toBe(true)
  })
})

Then('at every step the Briefing Pack action is one tap away', async ({ page }) => {
  const language = await page.locator('html').getAttribute('lang') === 'de' ? 'de' : 'en'
  await everyStep(page, async (step) => {
    const action = page.getByRole('button', { name: msg(language, 'bp.open'), exact: true })
    await expect(action, step).toBeInViewport({ ratio: 1 })
    expect(await action.evaluate(el => {
      const rect = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    }), `Briefing Pack uncovered at ${step}`).toBe(true)
  })
})

Then('the main navigation is still offered', async ({ page }) => {
  await expect(page.locator('.app-bottom-nav')).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(page.locator('.app-header')).toBeInViewport({ ratio: 1 })
})

Then('the Fleet page keeps its header pinned above the main navigation', async ({ page }) => {
  await page.goto('/fleet')
  await expect(page.locator('.app-header')).toHaveCSS('position', 'sticky')
  await expect(page.locator('.app-bottom-nav')).toBeInViewport({ ratio: 1 })
})

Then('the wide layout pins the section strip below the header', async ({ page, $testInfo }) => {
  await atStep(page, 'fuel')
  const header = (await page.locator('.app-header').boundingBox())!
  const strip = (await page.locator('.prep-sticky-stack').boundingBox())!
  expect(header.y).toBe(0)
  expect(Math.round(strip.y)).toBe(Math.round(header.y + header.height))
  expect(strip.width).toBe(1440)
  await expect(page.getByTestId('prep-bar-summary')).toBeHidden()
  const action = (await page.locator('.briefing-action').boundingBox())!
  expect(action.x + action.width).toBeGreaterThan(1300)
  expect(action.y + action.height).toBeGreaterThan(800)
  const dir = process.env.PHONE_BAR_SHOTS
  if (dir) await page.screenshot({ path: `${dir}/en-1440-fuel.png` })
  await $testInfo.attach('wide', { body: await page.screenshot(), contentType: 'image/png' })
})
