import { expect, test, type Page } from '@playwright/test'

const sizes = [[320, 640], [375, 812], [768, 1024], [1024, 768]] as const
const routes = [
  ['help-en', '/help'],
  ['help-de', '/help?lang=de'],
  ['help-notifications-en', '/help#notification-reference'],
  ['help-notifications-de', '/help?lang=de#7-benachrichtigungsreferenz'],
  ['home', '/'],
  ['about', '/about'],
  ['privacy', '/privacy'],
  ['contribute', '/contribute'],
] as const

// Controls and text that stick out of the visible viewport on the x axis.
async function clipped(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('body *')].filter((el) => {
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0 || getComputedStyle(el).visibility === 'hidden') return false
    // Collapsed <details> content is not rendered.
    if (el.closest('details:not([open]) > :not(summary)')) return false
    // Content inside a scroll container may extend; the container itself must fit.
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return false
    }
    return rect.left < -0.5 || rect.right > innerWidth + 0.5
  }).map((el) => `${el.tagName}.${String(el.className)}`).slice(0, 10))
}

for (const mode of ['online', 'offline'] as const) for (const [width, height] of sizes) {
  for (const [name, url] of routes) {
    test(`${name} fits ${width}px without horizontal scrolling ${mode}`, async ({ page, context }, info) => {
      // Viewports are set explicitly; one project covers them all.
      test.skip(info.project.name !== 'chromium-1440')
      await page.setViewportSize({ width, height })
      if (mode === 'offline') {
        await page.goto('/')
        await page.evaluate(async () => { await navigator.serviceWorker.ready })
        await page.reload()
        await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
        await context.setOffline(true)
      }
      await page.goto(url)
      await page.getByTestId('disclaimer-gate-accept').click({ timeout: 3000 }).catch(() => {})
      await expect(page.locator('main, #main-content, article').first()).toBeVisible()
      if (name.startsWith('help')) await expect(page.locator('article.help h1')).toBeVisible()
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      expect(await clipped(page)).toEqual([])
      // The connectivity popover is the widest floating element in the header.
      await page.locator('.connectivity summary').click()
      await expect(page.locator('.connectivity__help')).toBeVisible()
      expect(await clipped(page)).toEqual([])
      await page.locator('.connectivity summary').click()
      await expect(page.getByRole('button', { name: /Switch to (light|dark) mode/ })).toBeInViewport()
      if (width < 768) await expect(page.getByRole('navigation', { name: 'Main navigation (mobile)' })).toBeVisible()
      else await expect(page.getByRole('link', { name: 'About', exact: true }).first()).toBeVisible()
      if (name === 'privacy' || name === 'help-en') await page.screenshot({ path: info.outputPath(`${name}-${width}-${mode}.png`), fullPage: true })
    })
  }
}
