import { expect, test } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'

test.beforeEach(({ page }) => openAdvancedSections(page))

const exchange = (aerodrome: string) => JSON.stringify({ format: 'aerodash-airport-sources', version: 1, records: [{
  schemaVersion: 1, retrievedAt: '2026-01-01T00:00:00.000Z', source: {
    provider: 'Synthetic', dataset: 'Fixture', version: '1', recordId: 'r1', jurisdiction: 'XX', aerodrome, runway: '27',
    publicationDate: null, effectiveDate: null, expiryDate: null, superseded: null, restrictionCoverage: null,
    tora: { value: 1000, unit: 'm' }, lda: null,
  },
}] })

test('confirms source replacement and preserves cancelled imports after offline reload', async ({ page, context }, info) => {
  await page.goto('/mass-balance')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  expect((await page.reload())?.fromServiceWorker()).toBe(true)
  const sources = page.getByRole('region', { name: 'Stored airport source records' })
  const input = sources.getByLabel('Import airport source file (JSON)')
  const store = sources.getByRole('button', { name: 'Store airport source records' })
  await input.fill(exchange('FIRST'))
  await store.click()
  await expect(sources).toContainText('FIRST — 27')
  await input.fill(exchange('SECOND'))
  page.once('dialog', async dialog => {
    expect(dialog.message()).toContain('Existing records will be removed')
    await dialog.dismiss()
  })
  await store.click()
  await expect(sources).toContainText('Import cancelled')
  await sources.scrollIntoViewIfNeeded()
  const path = info.outputPath(`airport-source-cancelled-${info.project.name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach('cancelled-import', { path, contentType: 'image/png' })
  await page.reload()
  await expect(sources).toContainText('FIRST — 27')
  await input.fill(exchange('SECOND'))
  page.once('dialog', dialog => dialog.accept())
  await store.click()
  await expect(sources).toContainText('SECOND — 27')
  await expect(sources).not.toContainText('FIRST — 27')
  await page.reload()
  await expect(sources).toContainText('SECOND — 27')
  await expect(sources).toContainText('Unverified')
})
