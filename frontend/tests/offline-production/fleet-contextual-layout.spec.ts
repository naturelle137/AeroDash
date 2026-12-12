import { expect, test, type Page } from '@playwright/test'

async function checkLayout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const controls = page.locator(':is(.identity-section, .load-points-section) :is(input, select, button):visible')
  const boxes = (await Promise.all((await controls.all()).map((el) => el.boundingBox()))).filter((box) => box !== null)
  for (const [i, a] of boxes.entries()) {
    expect(a.x).toBeGreaterThanOrEqual(0)
    expect(a.x + a.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    for (const b of boxes.slice(i + 1)) {
      expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height, JSON.stringify({ i, a, b })).toBe(false)
    }
  }
}

test('Fleet wizard help fits real fields and remains available offline', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'chromium-1440')
  await page.goto('/')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.goto('/fleet/new')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.getByLabel('Manufacturer', { exact: true }).selectOption('Other')
  await page.getByLabel('Model', { exact: true }).fill('Synthetic')
  await page.getByLabel('ICAO Type Designator', { exact: true }).fill('TEST')
  await page.getByLabel('Registration', { exact: true }).fill('D-TEST')
  await page.getByLabel('Reference Datum — Description', { exact: true }).fill('Synthetic datum')
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const help = page.getByRole('button', { name: 'POH mass unit info', exact: true })
    await help.focus()
    await page.keyboard.press('Enter')
    await expect(help.locator('..')).toContainText('does not convert')
    expect((await help.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await checkLayout(page)
    await page.screenshot({ path: `../docs/pr-artifacts/issue-1639/identity-${width}.png`, fullPage: true, animations: 'disabled' })
    await page.keyboard.press('Escape')
  }
  await page.getByRole('button', { name: /Continue/ }).click()
  await page.getByLabel(/MTOM.*Maximum Take-Off Mass/i).fill('1')
  for (const [i, point] of [[0, 0], [0, 1], [1, 1], [1, 0]].entries()) {
    await page.getByLabel(new RegExp(`^Arm for point ${i + 1}`)).fill(String(point[0]))
    await page.getByLabel(new RegExp(`^Mass for point ${i + 1}`)).fill(String(point[1]))
  }
  await page.getByRole('button', { name: /Continue/ }).click()
  await page.getByLabel('BEM').fill('1')
  await page.getByLabel('Empty CG').fill('0.5')
  await page.getByRole('button', { name: /Continue/ }).click()
  await page.getByRole('button', { name: '+ Add Load Station' }).click()
  await page.getByLabel('Station Name').fill('Synthetic station')
  await page.getByLabel(/^Arm(?: \([^)]+\))?$/).fill('0.5')
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const help = page.getByRole('button', { name: 'Station 1: Station arm info', exact: true })
    await help.click()
    await expect(help.locator('..')).toContainText('reference datum')
    await checkLayout(page)
    await page.screenshot({ path: `../docs/pr-artifacts/issue-1639/stations-${width}.png`, fullPage: true, animations: 'disabled' })
    await help.click()
  }
})
