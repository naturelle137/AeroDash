import { expect, test } from '@playwright/test'

test('performance help opens and closes with the keyboard online and offline', async ({ page, context }, info) => {
  await page.goto('/performance')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  for (const offline of [false, true]) {
    if (offline) {
      await context.setOffline(true)
      await page.reload()
    }
    await page.getByRole('radio', { name: 'Derive from QNH and field elevation' }).check()
    for (const [name, content] of [
      ['Pressure altitude', 'standard atmosphere'],
      ['QNH', 'hPa or inHg'],
      ['Takeoff headwind', 'negative for tailwind'],
      ['Takeoff runway slope', 'negative downhill'],
      ['Landing headwind', 'negative for tailwind'],
      ['Landing runway slope', 'negative downhill'],
    ]) {
      const summary = page.getByLabel(`${name} help`, { exact: true })
      const details = summary.locator('..')
      await summary.focus()
      await page.keyboard.press('Enter')
      await expect(details).toHaveAttribute('open', '')
      await expect(details).toContainText(content!)
      await page.keyboard.press('Space')
      await expect(details).not.toHaveAttribute('open', '')
    }
    const help = page.getByLabel('Pressure altitude help', { exact: true })
    await help.click()
    await help.scrollIntoViewIfNeeded()
    const path = info.outputPath(`help-${offline ? 'offline' : 'online'}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(`help-${offline ? 'offline' : 'online'}`, { path, contentType: 'image/png' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('weather and runway help opens with the keyboard offline, keeps values and fits 390 px', async ({ page, context }, info) => {
  await page.goto('/mass-balance')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible()) await accept.click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const runway = page.getByRole('form', { name: 'Manual runway', exact: true })
  await runway.getByLabel('Aerodrome', { exact: true }).fill('EDDF')
  await runway.locator('#manual-runway-tora').fill('1000')
  await runway.getByLabel('Surface type', { exact: true }).selectOption('paved')
  await context.setOffline(true)
  for (const [name, content] of [
    ['METAR', 'observed weather'],
    ['TAF', 'validity period'],
    ['QNH source and validity time', 'issue time or the retrieval time'],
    ['True or magnetic direction', 'true north'],
    ['TORA', 'Take-off run available'],
    ['TODA', 'clearway'],
    ['LDA', 'Landing distance available'],
    ['Surface condition', 'state of the runway surface'],
  ]) {
    const summary = page.getByLabel(`${name} help`, { exact: true })
    const details = summary.locator('..')
    await summary.scrollIntoViewIfNeeded()
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await summary.focus()
    await page.keyboard.press('Enter')
    await expect(details).toHaveAttribute('open', '')
    await expect(details).toContainText(content!)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.keyboard.press('Space')
    await expect(details).not.toHaveAttribute('open', '')
  }
  await expect(runway.locator('#manual-runway-tora')).toHaveValue('1000')
  await expect(runway.getByLabel('Aerodrome', { exact: true })).toHaveValue('EDDF')
  const help = page.getByLabel('TORA help', { exact: true })
  await help.click()
  const path = info.outputPath(`weather-runway-help-${info.project.name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach('weather-runway-help', { path, contentType: 'image/png' })
})
