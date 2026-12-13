import { expect, test } from '@playwright/test'

const TERMS = [
  { name: 'Manufacturer info', text: 'manufacturer' },
  { name: 'Model info', text: 'pre-fills' },
  { name: 'ICAO Type Designator info', text: 'Doc 8643' },
] as const

for (const theme of ['light', 'dark'] as const) {
  test(`Fleet wizard model selector help works offline (${theme})`, async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: theme })
    await page.goto('/')
    await page.getByTestId('disclaimer-gate-accept').click()
    await page.goto('/fleet/new')
    await page.evaluate(async () => { await navigator.serviceWorker.ready })
    await page.reload()
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
    await context.setOffline(true)
    const width = page.viewportSize()!.width
    for (const term of TERMS) {
      const help = page.getByRole('button', { name: term.name, exact: true })
      expect((await help.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      expect((await help.boundingBox())!.width).toBeGreaterThanOrEqual(44)
      await help.focus()
      await page.keyboard.press('Enter')
      await expect(help.locator('..')).toContainText(term.text)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await page.screenshot({ path: `../docs/pr-artifacts/issue-1704/${term.name.split(' ')[0]!.toLowerCase()}-${width}-${theme}.png`, animations: 'disabled' })
      await page.keyboard.press('Escape')
      await expect(help.locator('..').getByRole('note')).toBeHidden()
    }
    // Label and help must not overlap the control below.
    const label = await page.locator('label[for="manufacturer-select"]').boundingBox()
    const select = await page.locator('#manufacturer-select').boundingBox()
    expect(label!.y + label!.height).toBeLessThanOrEqual(select!.y)
  })
}
