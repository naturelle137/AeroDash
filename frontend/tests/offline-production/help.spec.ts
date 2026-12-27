import { expect, test } from '@playwright/test'

const documents = ['user-guide.md', 'user-guide-DE.md', 'DISCLAIMER.md', 'ASSUMPTIONS.md']

test('both user guides open offline from Home and About with resolving links', async ({ page, context }, info) => {
  await page.goto('/')
  await page.getByTestId('disclaimer-gate-accept').click()
  const worker = await (await page.request.get('/sw.js')).text()
  for (const name of documents) expect(worker).toContain(name)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  const help = page.getByTestId('home-help')
  await help.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('home-help.png') })

  await help.getByRole('link', { name: 'User guide' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'AeroDash user guide' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('guide-en.png') })
  for (const name of ['disclaimer', 'assumptions']) {
    const href = await page.getByRole('article').getByRole('link', { name }).getAttribute('href')
    const status = await page.evaluate(async (url) => (await fetch(url)).status, href!)
    expect(status).toBe(200)
  }
  const popup = context.waitForEvent('page')
  await page.getByRole('article').getByRole('link', { name: 'disclaimer' }).click()
  await expect((await popup).locator('body')).toContainText('Disclaimer')
  await (await popup).close()

  await page.getByRole('article').getByRole('link', { name: 'Deutsch' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'AeroDash-Benutzerhandbuch' })).toBeVisible()
  await page.getByRole('article').getByRole('link', { name: 'English' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'AeroDash user guide' })).toBeVisible()

  await page.goto('/about')
  await page.screenshot({ path: info.outputPath('about-help.png') })
  await page.getByRole('button', { name: 'Deutsch', exact: true }).click()
  await page.getByRole('link', { name: 'Benachrichtigungsreferenz' }).click()
  const reference = page.getByRole('heading', { name: '11. Benachrichtigungsreferenz' })
  await expect(reference).toBeInViewport()
  await expect(page.getByRole('cell', { name: 'CRIT-MB-001' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('reference-de.png') })
  // A squeezed column breaks words letter by letter.
  if (page.viewportSize()!.width >= 768) {
    const meaning = await page.getByRole('columnheader', { name: 'Bedeutung' }).boundingBox()
    expect(meaning!.width).toBeGreaterThanOrEqual(140)
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})
