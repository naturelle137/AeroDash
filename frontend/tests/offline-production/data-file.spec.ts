import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { msg } from '../fixtures/catalogue'

const ID = '00000000-0000-4000-a000-000000000428'
const signoff = { verifiedOn: '2026-02-01', verifiedBy: 'AB', pohRevision: 'Synthetic Rev 3' }

/** Synthetic values only: an aircraft with its aerodromes, a cross-country preparation and its return flight. */
async function seedDeviceA(page: Page) {
  const aircraft = { ...testPohAircraft(), verification: { ...signoff, sourceWeighingDate: '2026-01-01' },
    loadPoints: [{ name: 'Synthetic pilot', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 150, defaultQuantity: 0, unit: 'kg', allowableCategories: null, fuelTank: null }] }
  await page.evaluate(async ({ aircraft, id }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aerodash-fleet', 2)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('aircraft_profiles', 'readwrite')
      tx.objectStore('aircraft_profiles').put(aircraft)
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    })
    const obstacle = { id: 'trees', description: 'Synthetic trees', height: { value: 15, unit: 'm', reference: 'aerodrome' }, distance: { value: 300, unit: 'm' } }
    const runway = (icao: string, designator: string) => ({ schemaVersion: 8, savedAt: '2026-03-01T00:00:00.000Z',
      runway: { aerodrome: icao, icao, designator, tora: { value: 900, unit: 'm' }, lda: { value: 800, unit: 'm' }, fieldElevation: { value: 100, unit: 'ft' }, surface: { type: 'paved', condition: 'dry' }, obstacles: [obstacle] } })
    const flat = [runway('EDAA', '09'), runway('EDBB', '27'), runway('EDCC', '18')]
    const conditions = { temperature: '14', temperatureUnit: '°C', wind: { windDirection: '270', windSpeed: '8', unit: 'kt', gustSpeed: '' }, qnh: { qnh: '1010', qnhUnit: 'hPa' } }
    const plan = { version: 1, dateTime: '2026-12-27T10:30', local: false, destination: { aerodrome: 'EDBB', designator: '27' }, alternate: { aerodrome: 'EDCC', designator: '18' }, alternateMinutes: '20', alternateFuel: '', alternateFuelUnit: null, destinationConditions: conditions, alternateConditions: conditions }
    const session = { version: 1, aircraftId: id, activeCategory: 'Normal', stations: [{ index: 0, weight: 82, touched: true, verified: true }], savedAt: '2026-03-01T00:00:00.000Z' }
    const entries = { aircraftId: id, savedAt: '2026-03-01T00:00:00.000Z', fuel: { method: 'duration', sequence: '', directTripFuel: '', consumption: '30', trip: '60', reserve: '45' },
      performance: { temperature: '', pressureAltitude: { method: '', direct: '', qnh: '', qnhUnit: 'hPa', elevation: '', elevationUnit: 'ft' }, corrections: { takeoff: { headwind: '', slope: '' }, landing: { headwind: '', slope: '' } }, safetyFactors: { takeoff: { preset: 'poh-afm', custom: '' }, landing: { preset: 'poh-afm', custom: '' } }, obstacle: { height: '', heightUnit: 'ft', distance: '', distanceUnit: 'm' } } }
    localStorage.setItem('aerodash.performance.recent-airports.v1', JSON.stringify(flat))
    localStorage.setItem('aerodash.performance.manual-runway.v1', JSON.stringify(flat[0]))
    localStorage.setItem('aerodash.flight-plan.v1', JSON.stringify(plan))
    localStorage.setItem('aerodash:session:payload', JSON.stringify(session))
    localStorage.setItem('aerodash:flightprep:draft', JSON.stringify({ version: 1, drafts: { [id]: entries } }))
    localStorage.setItem('aerodash.return-slot.v1', JSON.stringify({ version: 1, holds: 'outbound', departure: { aerodrome: 'EDAA', designator: '09' }, plan, session, entries, wind: { runwayHeading: '90', windDirection: '', windSpeed: '', unit: 'kt' } }))
  }, { aircraft, id: ID })
}

async function open(page: Page, path: string) {
  await page.goto(path)
  const gate = page.getByTestId('disclaimer-gate-accept')
  await gate.or(page.getByRole('heading', { level: 1 })).first().waitFor()
  if (await gate.isVisible()) await gate.click()
}

async function capture(page: Page, info: TestInfo, name: string) {
  const width = info.project.use.viewport!.width
  const dir = process.env.CAPTURE_DATA_FILE_SCREENSHOTS
  const path = dir ? `${dir}/${name}-${width}.png` : info.outputPath(`${name}-${width}.png`)
  if (dir) mkdirSync(dir, { recursive: true })
  await page.screenshot({ path, animations: 'disabled' })
}

for (const locale of ['en-GB', 'de-DE'] as const) {
  test.describe(locale, () => {
    test.use({ locale })
    const lang = locale.startsWith('de') ? 'de' : 'en'

    test('one file carries everything to an empty device, offline, with a choice on every difference', async ({ page, browser }, info) => {
      await open(page, '/fleet')
      await expect(page.getByTestId('export-all-btn')).toBeVisible()
      await seedDeviceA(page)
      await open(page, '/fleet')
      await expect(page.getByTestId('data-file')).toContainText(msg(lang, 'data.personal'))
      const download = page.waitForEvent('download')
      await page.getByTestId('export-all-btn').click()
      const file = await readFile((await (await download).path())!, 'utf8')

      const context = await browser.newContext({ viewport: info.project.use.viewport!, locale, baseURL: info.project.use.baseURL!, serviceWorkers: 'allow' })
      const other = await context.newPage()
      await open(other, '/fleet')
      await other.evaluate(async () => { await navigator.serviceWorker.ready })
      await other.reload()
      await expect.poll(() => other.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
      await context.setOffline(true)
      const choose = (text: string) => other.getByTestId('data-restore-file').setInputFiles({ name: 'aerodash-data.json', mimeType: 'application/json', buffer: Buffer.from(text) })
      const preview = other.getByTestId('data-preview')

      await choose(file)
      await expect(preview.getByRole('listitem')).toHaveCount(6)
      await expect(preview.getByText(msg(lang, 'data.state.new'), { exact: true })).toHaveCount(6)
      await preview.scrollIntoViewIfNeeded()
      await capture(other, info, `${lang}-preview`)
      await other.getByTestId('data-confirm').click()
      await expect(other.getByTestId('restore-notice')).toContainText(msg(lang, 'data.done'))
      const stored = () => other.evaluate(() => ({ ...localStorage }) as Record<string, string>)
      const restored = await stored()
      expect(JSON.parse(restored['aerodash:session:payload']!).stations[0].weight).toBe(82)
      expect(JSON.parse(restored['aerodash.return-slot.v1']!).holds).toBe('outbound')
      expect(JSON.parse(restored['aerodash.performance.recent-airports.v1']!).aerodromes).toHaveLength(3)
      expect(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

      // One verification, prefilled with the previous sign-off.
      await other.getByRole('button', { name: msg(lang, 'fleet.list.verifyAria').replace('{reg}', 'D-TEST'), exact: true }).click()
      const dialog = other.getByRole('dialog')
      await expect(dialog.getByRole('textbox').first()).toHaveValue(signoff.verifiedBy)
      await expect(dialog.getByRole('textbox').nth(1)).toHaveValue(signoff.pohRevision)
      await expect(dialog.locator('input[type="date"]')).toHaveValue(signoff.verifiedOn)
      await capture(other, info, `${lang}-verify-prefilled`)
      await other.keyboard.press('Escape')

      // A different version here: kept unless the pilot picks the file's.
      await other.evaluate(() => {
        const session = JSON.parse(localStorage.getItem('aerodash:session:payload')!)
        session.stations[0].weight = 95
        delete session.integrity
        localStorage.setItem('aerodash:session:payload', JSON.stringify(session))
      })
      await choose(file)
      const conflict = other.getByTestId('data-item-preparation')
      await expect(conflict).toContainText(msg(lang, 'data.state.conflict'))
      await expect(conflict.getByRole('radio', { name: msg(lang, 'data.keep') })).toBeChecked()
      await conflict.scrollIntoViewIfNeeded()
      await capture(other, info, `${lang}-conflict`)
      await conflict.getByRole('radio', { name: msg(lang, 'data.useFile') }).check()
      const reloaded = other.waitForEvent('load')
      await other.getByTestId('data-confirm').click()
      await reloaded
      await expect.poll(async () => JSON.parse((await stored())['aerodash:session:payload']!).stations[0].weight).toBe(82)

      const before = await stored()
      await choose(file.replace('"weight": 82', '"weight": 83'))
      await expect(other.getByTestId('data-error')).toHaveText(msg(lang, 'data.err.edited'))
      await other.getByTestId('data-error').scrollIntoViewIfNeeded()
      await capture(other, info, `${lang}-edited-refused`)
      expect(await stored()).toEqual(before)
      await context.close()
    })
  })
}
