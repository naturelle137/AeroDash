import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'

// Synthetic arithmetic profile only, never POH/AFM data.
async function importVerified(page: Page, profile: ReturnType<typeof testPohAircraft>) {
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic-help.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: `Verify ${profile.registration}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic arithmetic only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
}

async function expectInfo(page: Page, name: string, content: string) {
  const button = page.getByRole('button', { name, exact: true })
  await button.scrollIntoViewIfNeeded()
  const box = await button.boundingBox()
  expect(box!.width).toBeGreaterThanOrEqual(44)
  expect(box!.height).toBeGreaterThanOrEqual(44)
  await button.focus()
  await page.keyboard.press('Enter')
  const note = page.getByRole('note').filter({ hasText: content })
  await expect(note).toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(note).toBeHidden()
}

async function noOverlap(page: Page, scope: string) {
  const controls = page.locator(`${scope} :is(input, select, textarea, button, label):visible`)
  const boxes = (await Promise.all((await controls.all()).map((el) => el.boundingBox()))).filter((box) => box !== null)
  for (const [i, a] of boxes.entries()) {
    expect(a.x).toBeGreaterThanOrEqual(0)
    expect(a.x + a.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    for (const b of boxes.slice(i + 1)) {
      // A label wrapping its control is the one allowed containment.
      const contained = (p: typeof a, q: typeof a) => p.x >= q.x && p.y >= q.y && p.x + p.width <= q.x + q.width && p.y + p.height <= q.y + q.height
      if (contained(a, b) || contained(b, a)) continue
      expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height, JSON.stringify({ i, a, b })).toBe(false)
    }
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`handover file help works offline and fits (${theme})`, async ({ page, context }, info) => {
    await openAdvancedSections(page)
    await page.addInitScript((value) => localStorage.setItem('aerodash-theme', value), theme)
    await page.goto('/fleet')
    await page.getByTestId('disclaimer-gate-accept').click()
    const profile = testPohAircraft()
    profile.registration = 'D-HELPH'
    await importVerified(page, profile)
    await page.evaluate(async () => { await navigator.serviceWorker.ready })
    await page.reload()
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
    await context.setOffline(true)
    expect((await page.goto('/mass-balance'))?.fromServiceWorker()).toBe(true)
    const picker = page.getByLabel('Select aircraft', { exact: true })
    await picker.selectOption((await picker.locator('option').filter({ hasText: profile.registration }).first().getAttribute('value'))!)

    const section = page.getByTestId('handover-exchange')
    await section.scrollIntoViewIfNeeded()
    await expect(section).toContainText('unreviewed and unsigned')
    await expectInfo(page, 'Handover file contents info', 'unreviewed and unsigned')
    await expectInfo(page, 'Handover file import info', '256 KB')
    await expect(section.getByRole('button', { name: 'Save handover file', exact: true })).toBeVisible()
    await expect(section.getByRole('button', { name: 'Open handover file', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Handover file import info', exact: true }).click()
    await noOverlap(page, '[data-testid="handover-exchange"]')
    const dir = process.env.HELP_SHOTS
    if (dir) {
      mkdirSync(dir, { recursive: true })
      await section.scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${dir}/handover-help-${theme}-${info.project.name.replace('chromium-', '')}.png`, animations: 'disabled' })
    }
  })
}
