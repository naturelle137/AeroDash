import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'

for (const theme of ['dark', 'light'] as const) {
  test(`${theme} survives reopening online and offline against the OS preference`, async ({ page, context }, info) => {
    await page.emulateMedia({ colorScheme: theme === 'dark' ? 'light' : 'dark' })
    await page.goto('/fleet')
    await page.getByTestId('disclaimer-gate-accept').click()
    await page.getByRole('button', { name: `Switch to ${theme} mode` }).click()
    await expect.poll(() => page.evaluate(() => localStorage.getItem('aerodash-theme'))).toBe(theme)
    await page.evaluate(async () => { await navigator.serviceWorker.ready })
    await page.reload()
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

    const profile = testPohAircraft()
    await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
      name: 'synthetic.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })),
    })
    await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
    const verify = page.getByRole('dialog')
    await verify.getByLabel('Verifier initials').fill('TS')
    await verify.getByLabel('POH revision').fill('Synthetic test data')
    await verify.getByRole('button', { name: 'Verify', exact: true }).click()
    await expect(verify).toBeHidden()
    await page.goto('/mass-balance')
    const picker = page.getByLabel('Select aircraft', { exact: true })
    await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
    await page.close()

    for (const offline of [false, true]) {
      await context.setOffline(offline)
      const reopened = await context.newPage()
      await reopened.emulateMedia({ colorScheme: theme === 'dark' ? 'light' : 'dark' })
      await reopened.addInitScript(() => {
        new PerformanceObserver(() => {
          document.documentElement.dataset.paintTheme = document.documentElement.dataset.theme
        }).observe({ type: 'paint', buffered: true })
      })
      for (const route of ['/fleet', '/mass-balance', '/performance', '/weather']) {
        const response = await reopened.goto(route)
        if (offline) expect(response?.fromServiceWorker()).toBe(true)
        await expect(reopened.locator('html')).toHaveAttribute('data-theme', theme)
        await expect.poll(() => reopened.locator('html').getAttribute('data-paint-theme')).toBe(theme)
        await expect(reopened.locator('#main-content')).toBeVisible()
        expect(await reopened.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(reopened.viewportSize()!.width)
        if (route === '/mass-balance') {
          await expect(reopened.getByRole('region', { name: 'Fuel & Endurance' })).toBeVisible()
          await expect(reopened.getByRole('region', { name: 'Takeoff & landing', exact: true })).toBeVisible()
          await expect(reopened.locator('svg[aria-label*="CG"]').first()).toBeVisible()
          await reopened.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
          const preview = reopened.getByRole('dialog', { name: 'Briefing Pack preview' })
          await expect(preview).toBeVisible()
          const colors = await preview.evaluate(element => {
            const probe = document.createElement('span')
            probe.style.backgroundColor = 'var(--color-surface)'
            element.append(probe)
            const result = [getComputedStyle(element).backgroundColor, getComputedStyle(probe).backgroundColor]
            probe.remove()
            return result
          })
          expect(colors[0]).toBe(colors[1])
          const buttons = await preview.locator('.mb-print-controls button:visible').evaluateAll(elements => elements.map(element => {
            const { x, y, width, height } = element.getBoundingClientRect()
            return { x, y, width, height }
          }))
          for (let i = 0; i < buttons.length; i++) {
            for (const other of buttons.slice(i + 1)) {
              const box = buttons[i]!
              expect(box.x + box.width <= other.x || other.x + other.width <= box.x || box.y + box.height <= other.y || other.y + other.height <= box.y).toBe(true)
            }
          }
          const chartColors = await preview.locator('.cg-chart').evaluate(element => [
            getComputedStyle(element).getPropertyValue('--chart-label').trim(),
            getComputedStyle(document.documentElement).getPropertyValue('--chart-label').trim(),
          ])
          expect(chartColors[0]).toBe(chartColors[1])
        }
        if (theme === 'dark' && !offline && (info.project.name === 'chromium-390' || info.project.name === 'chromium-1440')) {
          await reopened.screenshot({ path: `../docs/pr-artifacts/agent-8899/${info.project.name}-${route.slice(1)}.png`, fullPage: true })
        }
      }
      await reopened.close()
    }
  })
}
