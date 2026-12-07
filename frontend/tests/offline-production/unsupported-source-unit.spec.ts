import { expect, test } from '@playwright/test'
import { testPohAircraft } from '../fixtures/poh-aircraft'

// Synthetic profile with a historic unit spelling the app must never read as kg/m.
test('stored profile with unsupported source unit loads flagged and blocks calculation', async ({ page }, info) => {
  const profile = { ...testPohAircraft(), registration: 'D-UNSU', sourceUnit: 'lbs-inch', status: 'draft' }
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async (doc) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aerodash-fleet')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('aircraft_profiles', 'readwrite')
      tx.objectStore('aircraft_profiles').add(doc)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    db.close()
  }, profile)
  await page.reload()
  const shot = async (name: string) => {
    const path = info.outputPath(`${name}.png`)
    await page.screenshot({ path, fullPage: true })
    await info.attach(name, { path, contentType: 'image/png' })
  }
  await expect(page.getByRole('button', { name: 'Edit D-UNSU', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Edit D-UNSU', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Declare the POH unit' })).toBeVisible()
  await shot('unsupported-unit-editor')
  await page.goto('/mass-balance')
  await page.getByLabel('Select aircraft', { exact: true }).selectOption(profile.id)
  const warning = page.getByRole('button', { name: 'Continue anyway', exact: true })
  if (await warning.isVisible()) await warning.click()
  await expect(page.getByTestId('state-banner')).toContainText('Declare the POH unit')
  await expect(page.getByRole('region', { name: 'Calculation results' })).toHaveCount(0)
  await shot('unsupported-unit-blocks-calculation')
})
