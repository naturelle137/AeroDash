import { expect, test, type Page } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { startAsLocalFlight } from '../fixtures/local-flight'

test.beforeEach(({ page }) => startAsLocalFlight(page))

const shot = (name: string, width: number) => `../docs/pr-artifacts/issue-1647/${name}-${width}.png`

async function expectNoOverflow(page: Page, selector: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const boxes = (await Promise.all((await page.locator(`${selector} :is(input, select, button, summary):visible`).all()).map((el) => el.boundingBox()))).filter((box) => box !== null)
  for (const [i, a] of boxes.entries()) {
    expect(a.x).toBeGreaterThanOrEqual(0)
    expect(a.x + a.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    for (const b of boxes.slice(i + 1)) {
      if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) {
        throw new Error(`Controls overlap: ${JSON.stringify({ i, a, b })}`)
      }
    }
  }
}

async function openHelp(page: Page, name: string, content: string) {
  const button = page.getByRole('button', { name, exact: true })
  await button.scrollIntoViewIfNeeded()
  const box = (await button.boundingBox())!
  expect(box.width).toBeGreaterThanOrEqual(44)
  expect(box.height).toBeGreaterThanOrEqual(44)
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('note').filter({ hasText: content })).toBeVisible()
}

test('Performance and weather verification help works offline at 320, 390 and 1440 px', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'chromium-1440')
  test.setTimeout(180000)
  await openAdvancedSections(page)
  const profile = testPohAircraft()
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: `Verify ${profile.registration}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic arithmetic only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/performance')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await page.getByLabel('Aircraft profile', { exact: true }).selectOption({ index: 1 }).catch(async () => {
    const value = await page.locator('#performance-aircraft option').filter({ hasText: profile.registration }).first().getAttribute('value')
    await page.getByLabel('Aircraft profile', { exact: true }).selectOption(value!)
  })
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await openHelp(page, 'Aircraft profile info', 'snapshot')
    await expectNoOverflow(page, 'main')
    await page.screenshot({ path: shot('performance-profile', width), fullPage: true, animations: 'disabled' })
    await page.keyboard.press('Escape')
    await openHelp(page, 'Supported table ranges info', 'table minimum')
    await page.keyboard.press('Escape')
    await openHelp(page, 'Lookup mass info', 'takeoff and the landing')
    await expectNoOverflow(page, 'main')
    await page.screenshot({ path: shot('performance-mass', width), fullPage: true, animations: 'disabled' })
    await page.keyboard.press('Escape')
  }
  await page.getByLabel('Mass (kg)', { exact: true }).fill('900')
  await expect(page.getByLabel('Mass (kg)', { exact: true })).toHaveValue('900')

  await context.setOffline(false)
  await page.goto('/mass-balance')
  const observed = new Date()
  const stamp = `${String(observed.getUTCDate()).padStart(2, '0')}${String(observed.getUTCHours()).padStart(2, '0')}${String(observed.getUTCMinutes()).padStart(2, '0')}Z`
  await page.evaluate(({ stamp, time }) => {
    const original = window.fetch
    window.fetch = (input, init) => String(input) === 'https://wxdecoder.com/api/wx/EDDF'
      ? Promise.resolve(new Response(JSON.stringify({ metar: { station: 'EDDF', raw: `EDDF ${stamp} 17004KT 12/08 Q1013`, reportTime: time, reportTimeKnown: true } }), { headers: { 'content-type': 'application/json' } }))
      : original(input, init)
  }, { stamp, time: observed.toISOString() })
  await page.locator('#weather-icao').fill('EDDF')
  await page.getByRole('button', { name: 'Check METAR' }).click()
  await page.getByRole('button', { name: 'Replace temperature: METAR' }).click()
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await openHelp(page, 'Verify temperature: Weather verification info', 'your own check')
    await expectNoOverflow(page, '.verify')
    await page.screenshot({ path: shot('weather-verify', width), fullPage: true, animations: 'disabled' })
    await page.keyboard.press('Escape')
  }
  await page.getByLabel('Verify temperature', { exact: true }).check()
  await expect(page.getByLabel('Verify temperature', { exact: true })).toBeChecked()
})
