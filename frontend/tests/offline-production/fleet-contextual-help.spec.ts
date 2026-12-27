import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { msg } from '../fixtures/catalogue'

for (const [locale, names] of [
  ['en-GB', ['Profile status info', 'Restore or add data info', 'Supply POH performance tables info']],
  ['de-DE', ['Profilstatus info', 'Daten wiederherstellen oder ergänzen info', 'POH-Flugleistungstabellen bereitstellen info']],
] as const) {
  test.describe(locale, () => {
    test.use({ locale })
    const lang = locale.startsWith('de') ? 'de' : 'en'
    test('Fleet help works online and offline and fits the viewport', async ({ page, context }, info) => {
      await page.goto('/fleet')
      await page.getByTestId('disclaimer-gate-accept').click()
      await page.getByLabel(msg(lang, 'fleet.mgmt.importLabel'), { exact: true }).setInputFiles({
        name: 'synthetic.json', mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile: testPohAircraft() })),
      })
      await expect(page.getByRole('status', { name: msg(lang, 'fleet.badge.aria').replace('{status}', msg(lang, 'fleet.badge.draft')), exact: true })).toBeVisible()
      await page.evaluate(async () => { await navigator.serviceWorker.ready })
      await page.reload()
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
      if (process.env.CAPTURE_FLEET_SCREENSHOTS === '1' && locale === 'en-GB' && [390, 1440].includes(info.project.use.viewport!.width)) {
        const dir = '../docs/pr-artifacts/agent-9122-1710'
        mkdirSync(dir, { recursive: true })
        await page.getByRole('button', { name: names[1], exact: true }).click()
        for (const theme of ['light', 'dark']) {
          await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme)
          await page.screenshot({ path: `${dir}/fleet-${info.project.use.viewport!.width}-${theme}.png`, fullPage: true, animations: 'disabled' })
        }
        await page.keyboard.press('Escape')
      }
      for (const offline of [false, true]) {
        if (offline) { await context.setOffline(true); await page.reload() }
        for (const [index, name] of names.entries()) {
          const button = page.getByRole('button', { name, exact: true })
          await button.scrollIntoViewIfNeeded()
          const box = (await button.boundingBox())!
          expect(box.width).toBeGreaterThanOrEqual(44)
          expect(box.height).toBeGreaterThanOrEqual(44)
          await button.focus()
          await page.keyboard.press('Enter')
          await expect(button).toHaveAttribute('aria-expanded', 'true')
          const note = page.locator(`#${await button.getAttribute('aria-controls')}`)
          await expect(note).toBeVisible()
          const bounds = (await note.boundingBox())!
          expect(bounds.x).toBeGreaterThanOrEqual(0)
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(info.project.use.viewport!.width)
          const next = page.locator(['.profiles-list', '[data-testid="export-all-btn"]', '[aria-labelledby="performance-import-help"] details'][index]!)
          expect(bounds.y + bounds.height).toBeLessThanOrEqual((await next.boundingBox())!.y)
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
          await page.keyboard.press('Escape')
          await expect(note).toBeHidden()
        }
      }
    })
  })
}
