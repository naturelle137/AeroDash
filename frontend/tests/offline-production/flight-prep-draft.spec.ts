import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { saveHandover } from './print-gate'
import { openOverrides } from '../fixtures/overrides'

async function loadSyntheticAircraft(page: Page): Promise<void> {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 900
  profile.loadPoints = [{ name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } }]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.goto('/mass-balance')
  const picker = page.getByLabel('Select aircraft', { exact: true })
  await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
}

test('performance entries survive an offline reload as a restored draft and can be cleared', async ({ page, context }, info) => {
  await loadSyntheticAircraft(page)
  await page.getByLabel('Planning method', { exact: true }).selectOption('duration')
  await page.getByLabel('Planned average consumption (kg/h)', { exact: true }).fill('10')
  await page.getByLabel('Planned flight duration (min)', { exact: true }).fill('120')
  await page.getByLabel('Reserve duration (min)', { exact: true }).fill('30')
  await page.getByLabel('Planned average consumption (kg/h)', { exact: true }).fill('1,200')
  const fuelCard = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
  await expect(fuelCard).toContainText('decimal separator or a thousands separator')
  await expect(page.getByRole('region', { name: 'Fuel planning results' })).toHaveCount(0)
  const perf = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  await openOverrides(page)
  await perf.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  await perf.getByLabel('Pressure altitude', { exact: true }).fill('1000')
  await perf.getByText('Temperature override (optional)').click()
  await perf.getByLabel('Temperature (°C)', { exact: true }).fill('10')
  await expect(page.getByTestId('restored-draft-banner')).toHaveCount(0)
  // Debounced autosave of both stores.
  await page.waitForTimeout(800)

  await context.setOffline(true)
  expect((await page.reload())?.fromServiceWorker()).toBe(true)
  const banner = page.getByTestId('restored-draft-banner')
  await expect(banner).toContainText('Restored draft')
  await expect(banner).toContainText('acknowledgements were not restored')
  await expect(page.getByLabel('Planning method', { exact: true })).toHaveValue('duration')
  await expect(page.getByLabel('Planned average consumption (kg/h)', { exact: true })).toHaveValue('1,200')
  await expect(fuelCard).toContainText('decimal separator or a thousands separator')
  await page.getByText('More tools', { exact: true }).click()
  const downloadPromise = page.waitForEvent('download')
  await saveHandover(page)
  const handover = await readFile((await (await downloadPromise).path())!)
  await page.getByLabel('Planned average consumption (kg/h)', { exact: true }).fill('10')
  await page.getByTestId('handover-file').setInputFiles({ name: 'handover.json', mimeType: 'application/json', buffer: handover })
  await expect(page.getByLabel('Planned average consumption (kg/h)', { exact: true })).toHaveValue('1,200')
  await expect(fuelCard).toContainText('decimal separator or a thousands separator')
  await expect(page.getByRole('region', { name: 'Fuel planning results' })).toHaveCount(0)
  await expect(page.getByLabel('Planned flight duration (min)', { exact: true })).toHaveValue('120')
  await expect(page.getByLabel('Reserve duration (min)', { exact: true })).toHaveValue('30')
  await expect(perf.getByLabel('Pressure altitude', { exact: true })).toHaveValue('1000')
  // A value typed in Performance comes back as a visible, active override.
  await expect(perf.getByLabel('Temperature (°C)', { exact: true })).toBeVisible()
  await expect(perf.getByText('Temperature override (optional)')).toContainText('active')
  await expect(perf.getByLabel('Temperature (°C)', { exact: true })).toHaveValue('10')
  await fuelCard.scrollIntoViewIfNeeded()
  await fuelCard.screenshot({ path: info.outputPath('fuel-ambiguous.png') })
  await info.attach('fuel-ambiguous', { path: info.outputPath('fuel-ambiguous.png'), contentType: 'image/png' })
  await page.getByLabel('Planning method', { exact: true }).scrollIntoViewIfNeeded()
  const shot = info.outputPath(`restored-draft-${info.project.name}.png`)
  await page.screenshot({ path: shot, animations: 'disabled', fullPage: true })
  await info.attach('restored-draft', { path: shot, contentType: 'image/png' })

  await page.getByTestId('clear-draft').click()
  await expect(banner).toContainText('This cannot be undone')
  await page.getByTestId('confirm-clear-draft').click()
  await expect(banner).toHaveCount(0)
  await expect(perf.getByLabel('Temperature (°C)', { exact: true })).toHaveValue('')
  await page.waitForTimeout(800)
  expect((await page.reload())?.fromServiceWorker()).toBe(true)
  await expect(page.getByTestId('restored-draft-banner')).toHaveCount(0)
  await expect(perf.getByLabel('Temperature (°C)', { exact: true })).toHaveValue('')
})

test('a new preparation clears every section offline, can be undone and stays cleared after reload', async ({ page, context }, info) => {
  await loadSyntheticAircraft(page)
  const tank = page.locator('.mass-station-input').getByLabel('Synthetic tank', { exact: true })
  await tank.fill('80')
  await tank.blur()
  await page.getByLabel('Planning method', { exact: true }).selectOption('duration')
  const consumption = page.getByLabel('Planned average consumption (kg/h)', { exact: true })
  await consumption.fill('10')
  const temperature = page.locator('#weather-temperature')
  await temperature.fill('12')
  const perf = page.getByRole('region', { name: 'Takeoff & landing', exact: true })
  await openOverrides(page)
  await perf.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
  const altitude = perf.getByLabel('Pressure altitude', { exact: true })
  await altitude.fill('1000')
  await page.waitForTimeout(800)
  await context.setOffline(true)

  const start = page.getByRole('button', { name: 'New preparation', exact: true })
  const confirm = page.getByRole('button', { name: 'Clear and start new', exact: true })
  const shoot = async (name: string) => {
    const path = info.outputPath(`${name}-${info.project.name}.png`)
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(name, { path, contentType: 'image/png' })
  }
  /** Fully inside the viewport and not covered by anything else. */
  const expectReachable = async (button: typeof start) => {
    await expect(button).toBeInViewport({ ratio: 1 })
    await button.click({ trial: true })
  }
  await start.scrollIntoViewIfNeeded()
  await expectReachable(start)
  await shoot('new-preparation-action')
  const demo = (await page.getByTestId('demo-start').boundingBox())!
  const action = (await start.boundingBox())!
  expect(action.x >= demo.x + demo.width || action.y >= demo.y + demo.height || demo.y >= action.y + action.height).toBe(true)
  await start.click()
  await expectReachable(confirm)
  await shoot('new-preparation-confirm')
  await confirm.click()

  await expect(tank).toHaveValue('50')
  await expect(page.getByLabel('Planning method', { exact: true })).toHaveValue('')
  await expect(temperature).toHaveValue('')
  await expect(altitude).toHaveCount(0)
  const undo = page.getByRole('button', { name: 'Undo', exact: true })
  await expectReachable(undo)
  await shoot('new-preparation-undo')
  // The offer must not cover the Briefing Pack or the navigation while it is up.
  await expectReachable(page.getByRole('button', { name: 'Briefing Pack', exact: true }))
  const toast = (await page.locator('.undo-toast').boundingBox())!
  for (const other of [page.locator('.briefing-action'), page.locator('.app-bottom-nav')]) {
    const box = await other.isVisible() ? await other.boundingBox() : null
    if (box) expect(toast.y + toast.height <= box.y || toast.x + toast.width <= box.x || box.x + box.width <= toast.x).toBe(true)
  }
  await undo.click()
  await expect(tank).toHaveValue('80')
  await expect(consumption).toHaveValue('10')
  await expect(temperature).toHaveValue('12')
  await expect(altitude).toHaveValue('1000')

  await start.click()
  await confirm.click()
  await page.waitForTimeout(800)
  expect((await page.reload())?.fromServiceWorker()).toBe(true)
  await expect(tank).toHaveValue('50')
  await expect(page.getByLabel('Planning method', { exact: true })).toHaveValue('')
  await expect(temperature).toHaveValue('')
  await expect(altitude).toHaveCount(0)
})
