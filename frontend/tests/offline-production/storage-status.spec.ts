import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { msg } from '../fixtures/catalogue'

/** Synthetic values only: long names, a long POH revision and imported tables. */
const aircraft = () => ({ ...testPohAircraft(), manufacturer: 'Synthetic Flugzeugwerke Musterstadt', model: 'Model 1234-SP Super Longrange Trainer Amphibian',
  verification: { verifiedOn: '2026-02-01', verifiedBy: 'AB', pohRevision: 'SYNTHETIC-POH-REV-2026-04-0123456789ABCD', sourceWeighingDate: '2026-01-01' } })

async function capture(page: Page, info: TestInfo, name: string) {
  const width = info.project.use.viewport!.width
  const dir = process.env.CAPTURE_STORAGE_SCREENSHOTS
  const path = dir ? `${dir}/${name}-${width}.png` : info.outputPath(`${name}-${width}.png`)
  if (dir) mkdirSync(dir, { recursive: true })
  await page.screenshot({ path, animations: 'disabled', fullPage: true })
}

async function open(page: Page, path: string) {
  await page.goto(path)
  const gate = page.getByTestId('disclaimer-gate-accept')
  await gate.or(page.getByRole('heading', { level: 1 })).first().waitFor()
  if (await gate.isVisible()) await gate.click()
}

const overflow = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.profile-item, .fleet-section, [data-testid="storage-status"]')]
  .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1).map((el) => el.className))

for (const locale of ['en-GB', 'de-DE'] as const) {
  test.describe(locale, () => {
    test.use({ locale })
    const lang = locale.startsWith('de') ? 'de' : 'en'

    test('the browser is asked once and both pages show the storage and the last copy, offline', async ({ page, context }, info) => {
      // A browser that refuses, counting the requests across reloads.
      await context.addInitScript(() => {
        Object.defineProperty(navigator, 'storage', { configurable: true, value: {
          persisted: async () => false,
          persist: async () => { localStorage.setItem('test.asked', String(Number(localStorage.getItem('test.asked') ?? 0) + 1)); return false },
        } })
      })
      const asked = () => page.evaluate(() => Number(localStorage.getItem('test.asked') ?? 0))
      const status = page.getByTestId('storage-status')
      const never = `${msg(lang, 'data.storage.notKept')} · ${msg(lang, 'data.copy.never')}`

      await open(page, '/fleet')
      await expect(status).toHaveText(never)
      expect(await asked()).toBe(0)
      await page.evaluate(async () => { await navigator.serviceWorker.ready })
      await page.reload()
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
      await context.setOffline(true)
      await page.locator('#import-file-input').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(aircraft())) })
      await expect(page.locator('.profile-item')).toBeVisible()
      await expect.poll(asked).toBe(1)
      await capture(page, info, `${lang}-fleet-never`)

      const download = page.waitForEvent('download')
      await page.getByTestId('export-all-btn').click()
      expect((await readFile((await (await download).path())!, 'utf8'))).toContain('D-TEST')
      const at = new RegExp(msg(lang, 'data.copy.at').replace('{at}', lang === 'de' ? '\\d\\d\\.\\d\\d\\.\\d{4}, \\d\\d:\\d\\d UTC' : '\\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d UTC'))
      const changed = msg(lang, 'data.copy.changed')
      await expect(status).toHaveText(at)
      await expect(status).not.toContainText(changed)

      // Walking the app writes nothing the pilot did not enter.
      for (const path of ['/mass-balance', '/performance', '/privacy', '/fleet']) await open(page, path)
      await expect(status).toHaveText(at)
      await expect(status).not.toContainText(changed)
      expect(await asked()).toBe(1)

      await page.getByRole('button', { name: msg(lang, 'fleet.list.selectAria').replace('{reg}', 'D-TEST') }).click()
      await open(page, '/mass-balance')
      await open(page, '/fleet')
      await expect(status).toHaveText(at)
      await expect(status).not.toContainText(changed)
      expect(await overflow(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

      // A second aircraft is a change; no dialog appears.
      await page.locator('#import-file-input').setInputFiles({ name: 'second.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...aircraft(), registration: 'D-NEXT' })) })
      await expect(status).toContainText(changed)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await capture(page, info, `${lang}-fleet-changed`)
      await open(page, '/privacy')
      await expect(status).toContainText(changed)
      await expect(status).toHaveText(at)
      await status.scrollIntoViewIfNeeded()
      await capture(page, info, `${lang}-privacy-changed`)
    })

    test('selecting an aircraft in Flight Prep is no change, a typed load is', async ({ page }, info) => {
      const seat = { name: 'Synthetic seat', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 150, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null }
      const loadPoints = [seat, { ...seat, name: 'Synthetic bag', kind: 'baggage', occupancy: undefined, defaultQuantity: 5 },
        { ...seat, name: 'Synthetic tank', kind: 'fuel', occupancy: undefined, unit: 'L', fuelTank: { fuelType: 'AvGas 100LL', usableCapacity: 100, unusableFuel: 3, density: 0.72, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } }]
      await open(page, '/fleet')
      await page.locator('#import-file-input').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...aircraft(), loadPoints })) })
      await page.getByRole('button', { name: msg(lang, 'fleet.list.verifyAria').replace('{reg}', 'D-TEST'), exact: true }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('textbox').first().fill('AB')
      await dialog.getByRole('textbox').nth(1).fill('SYNTHETIC-REV-1')
      await dialog.locator('input[type="date"]').fill(new Date().toISOString().slice(0, 10))
      await dialog.getByRole('button').last().click()
      await expect(dialog).toHaveCount(0)
      const download = page.waitForEvent('download')
      await page.getByTestId('export-all-btn').click()
      await download
      const status = page.getByTestId('storage-status')
      const changed = msg(lang, 'data.copy.changed')
      await expect(status).not.toContainText(msg(lang, 'data.copy.never'))

      // The app stores a preparation with touched stations although nothing was typed.
      const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('aerodash:session:payload') ?? 'null')?.stations as { touched: boolean }[] | undefined)
      await open(page, '/mass-balance')
      const picker = page.locator('#aircraft-select')
      await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).first().getAttribute('value'))!)
      await expect.poll(async () => (await stored())?.some((station) => station.touched)).toBe(true)
      await open(page, '/fleet')
      await expect(status).toContainText('UTC')
      await expect(page.getByTestId('export-all-btn')).toBeEnabled()
      await expect(status).not.toContainText(changed)
      await capture(page, info, `${lang}-fleet-selected-only`)

      await open(page, '/mass-balance')
      const input = page.getByRole('textbox', { name: 'Synthetic seat', exact: true })
      await input.fill('80')
      await input.blur()
      await expect.poll(async () => (await stored())?.[0]).toMatchObject({ weight: 80 })
      await open(page, '/fleet')
      await expect(status).toContainText(changed)
    })

    test('a phone shares the file, and a closed share sheet saves nothing', async ({ browser }, info) => {
      const context = await browser.newContext({ viewport: info.project.use.viewport!, locale, baseURL: info.project.use.baseURL!, hasTouch: true, isMobile: true })
      await context.addInitScript(() => {
        Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
        Object.defineProperty(navigator, 'share', { configurable: true, value: async (data: ShareData) => {
          if (!sessionStorage.getItem('test.cancelled')) { sessionStorage.setItem('test.cancelled', '1'); throw new DOMException('closed', 'AbortError') }
          sessionStorage.setItem('test.shared', data.files![0]!.name)
        } })
      })
      const page = await context.newPage()
      await open(page, '/fleet')
      const status = page.getByTestId('storage-status')
      await page.getByTestId('export-all-btn').click()
      await expect.poll(() => page.evaluate(() => sessionStorage.getItem('test.cancelled'))).toBe('1')
      await expect(page.getByTestId('export-all-btn')).toBeEnabled()
      await expect(status).toContainText(msg(lang, 'data.copy.never'))
      await expect(page.getByTestId('data-saved')).toHaveCount(0)
      await page.getByTestId('export-all-btn').click()
      await expect(page.getByTestId('data-saved')).toBeVisible()
      await expect(status).not.toContainText(msg(lang, 'data.copy.never'))
      expect(await page.evaluate(() => sessionStorage.getItem('test.shared'))).toMatch(/^aerodash-data-.*\.txt$/)
      await context.close()
    })

    test('a verified card with long names fits and dates it in the language', async ({ page }, info) => {
      await open(page, '/fleet')
      await page.locator('#import-file-input').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(aircraft())) })
      await page.getByRole('button', { name: msg(lang, 'fleet.list.verifyAria').replace('{reg}', 'D-TEST'), exact: true }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('textbox').first().fill('AB')
      await dialog.getByRole('textbox').nth(1).fill(aircraft().verification.pohRevision)
      await dialog.locator('input[type="date"]').fill('2026-02-01')
      await dialog.getByRole('button').last().click()
      await expect(dialog).toHaveCount(0)
      await expect(page.locator('.profile-item__provenance')).toContainText(lang === 'de' ? '01.02.2026' : '2026-02-01')
      for (const details of await page.locator('.profile-item details').all()) await details.evaluate((el) => { (el as HTMLDetailsElement).open = true })
      expect(await overflow(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await capture(page, info, `${lang}-fleet-verified`)
    })

    test('without the storage interface only the date is shown', async ({ page, context }) => {
      await context.addInitScript(() => { Object.defineProperty(navigator, 'storage', { configurable: true, value: undefined }) })
      await open(page, '/fleet')
      await expect(page.getByTestId('storage-status')).toHaveText(msg(lang, 'data.copy.never'))
    })
  })
}
