import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'

test('imported table points can all be inspected before explicit verification', async ({ page }, info) => {
  const profile = testPohAircraft()
  profile.performanceProfiles = profile.performanceProfiles!.slice(0, 2)
  for (const table of profile.performanceProfiles) {
    table.sourceUnits = { mass: 'lb', pressureAltitude: 'm', temperature: '°F', distance: 'ft' }
    table.sourceReference = 'Synthetic test data only'
    table.dataPoints = [
      { mass: 2000, pressureAltitude: 304.8, temperature: 50, distance: 1000 },
      { mass: 1, pressureAltitude: -30.48, temperature: -40, distance: 1 },
    ]
  }
  await page.goto('/')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.goto('/fleet')
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'synthetic.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })),
  })
  const item = page.getByRole('listitem').filter({ hasText: 'D-TEST' })
  await expect(item).toContainText('Draft')
  await item.getByText('Review imported performance tables').click()
  // Identical for both tables, so stated once while the folds are still closed.
  for (const line of ['Declared source units: lb / m / °F / ft', 'Extrapolation: Software estimate permitted', 'Synthetic test data only']) {
    await expect(item.getByText(line)).toHaveCount(1)
    await expect(item.getByText(line)).toBeVisible()
  }
  for (const table of profile.performanceProfiles) {
    await item.getByText(`${table.flightPhase} — 2 points`).click()
    const section = item.locator('details').filter({ has: page.getByText(`${table.flightPhase} — 2 points`, { exact: true }) }).last()
    const source = section.getByRole('table', { name: 'Original source values' })
    const normalized = section.getByRole('table', { name: 'Normalized lookup values' })
    await expect(source.locator('tbody tr')).toHaveCount(2)
    await expect(normalized.locator('tbody tr')).toHaveCount(2)
    await expect(source.locator('tbody tr').nth(0)).toHaveText(/1\s*2000\s*304\.8\s*50\s*1000/)
    await expect(source.locator('tbody tr').nth(1)).toHaveText(/2\s*1\s*-30\.48\s*-40\s*1/)
    await expect(normalized.locator('tbody tr').nth(0)).toHaveText(/1\s*907\.18474\s*1000\s*10\s*304\.8/)
    await expect(normalized.locator('tbody tr').nth(1)).toHaveText(/2\s*0\.45359237\s*-100\s*-40\s*0\.3048/)
    await expect(section.locator('input, button, select, textarea')).toHaveCount(0)
  }
  await expect(item).toContainText('Draft')
  await expect(item.getByRole('button', { name: 'Verify D-TEST' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('fleet-table-review.png'), fullPage: true })
  await page.reload()
  await expect(page.getByRole('listitem').filter({ hasText: 'D-TEST' })).toContainText('Draft')
})

test('table help is keyboard accessible and fits the review', async ({ page, context }, info) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  const profile = testPohAircraft()
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'synthetic.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })),
  })
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  const item = page.getByRole('listitem').filter({ hasText: 'D-TEST' })
  await item.getByText('Review imported performance tables').click()
  const buttons = item.locator('.review-help button')
  await expect(buttons).toHaveCount(3)
  for (const button of await buttons.all()) {
    const box = (await button.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await expect(item.getByRole('note')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(button).toHaveAttribute('aria-expanded', 'false')
  }
  const boxes = await Promise.all((await buttons.all()).map((button) => button.boundingBox()))
  for (let i = 1; i < boxes.length; i++) {
    const a = boxes[i - 1]!, b = boxes[i]!
    expect(b.y >= a.y + a.height + 8 || b.x >= a.x + a.width + 8).toBe(true)
  }
  await item.getByText('TakeoffRoll — 8 points', { exact: true }).click()
  await buttons.first().click()
  const review = item.locator('.table-review')
  const note = review.getByRole('note')
  const [noteBox, reviewBox] = await Promise.all([note.boundingBox(), review.boundingBox()])
  expect(noteBox!.x).toBeGreaterThanOrEqual(reviewBox!.x)
  expect(noteBox!.x + noteBox!.width).toBeLessThanOrEqual(reviewBox!.x + reviewBox!.width)
  const nextHelp = (await buttons.nth(1).boundingBox())!
  expect(noteBox!.y + noteBox!.height).toBeLessThanOrEqual(nextHelp.y)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await note.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath(`fleet-help-${info.project.name}.png`), animations: 'disabled' })
})
