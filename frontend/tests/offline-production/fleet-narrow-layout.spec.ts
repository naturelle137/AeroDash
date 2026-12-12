import { expect, test } from '@playwright/test'
import { checkEditor, checkFleetList, checkWizard, FLEET_WIDTHS, importSyntheticProfile } from '../e2e/fixtures/fleet-overflow'

for (const viewport of FLEET_WIDTHS) {
  test(`Fleet list, wizard and editor fit ${viewport.width} px offline`, async ({ page, context }) => {
    await page.setViewportSize(viewport)
    await importSyntheticProfile(page)
    await page.reload()
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
    await context.setOffline(true)
    await checkFleetList(page)
    await checkWizard(page)
    await checkEditor(page)
  })
}
