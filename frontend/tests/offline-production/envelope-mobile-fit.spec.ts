import { expect, test, type Page, type TestInfo } from '@playwright/test'

async function assertFits(page: Page, scope: string, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), `${scope} page width`).toBeLessThanOrEqual(width)
  const section = page.locator('.envelope-section')
  const controls = section.locator('input:not([type=radio]), select, button')
  const count = await controls.count()
  expect(count).toBeGreaterThan(10)
  for (let i = 0; i < count; i++) {
    const box = await controls.nth(i).boundingBox()
    expect(box, `${scope} control ${i} visible`).not.toBeNull()
    expect(box!.height, `${scope} control ${i} height`).toBeGreaterThanOrEqual(43.5)
    expect(box!.x, `${scope} control ${i} left`).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width, `${scope} control ${i} right`).toBeLessThanOrEqual(width)
  }
}

async function shot(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(`${name}.png`)
  await page.screenshot({ path, fullPage: true })
  await info.attach(name, { path, contentType: 'image/png' })
}

for (const width of [320, 390, 1440]) {
  test(`wizard envelope step fits ${width} px with 44 px controls`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await page.getByTestId('disclaimer-gate-accept').click()
    await page.goto('/fleet/new')
    await page.getByLabel('Manufacturer', { exact: true }).selectOption('Other')
    await page.getByLabel('Model', { exact: true }).fill('Test')
    await page.getByLabel('ICAO Type Designator', { exact: true }).fill('TEST')
    await page.getByLabel('Registration', { exact: true }).fill('D-ENVL')
    await page.getByLabel('Reference Datum — Description').fill('Test datum')
    await page.getByLabel('Reference Datum — Location').fill('Test zero')
    await page.getByRole('button', { name: /Continue/ }).click()
    await page.getByRole('button', { name: 'Add Point' }).click()
    await page.getByRole('button', { name: 'Add Point' }).click()
    await page.getByRole('button', { name: 'Add Point' }).click()
    await page.getByRole('button', { name: 'Add Point' }).click()
    await expect(page.getByLabel(/^Arm for point 8/)).toBeVisible()
    await assertFits(page, 'wizard', width)
    if (width === 1440) {
      await expect(page.getByRole('columnheader', { name: /^Arm/ })).toBeVisible()
      await expect(page.getByRole('columnheader', { name: /^Mass/ })).toBeVisible()
    }
    await shot(page, info, `envelope-${width}`)
  })
}
