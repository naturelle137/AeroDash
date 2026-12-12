import { createBdd } from 'playwright-bdd'
import { checkEditor, checkFleetList, checkWizard, importSyntheticProfile } from '../fixtures/fleet-overflow'

const { Given, Then } = createBdd()

Given('the fleet viewport is {int} by {int}', async ({ page }, width: number, height: number) => {
  await page.setViewportSize({ width, height })
})

Given('a synthetic aircraft is in the fleet', async ({ page }) => {
  await importSyntheticProfile(page)
})

Then('the Fleet list fits the viewport', async ({ page, $testInfo }) => {
  await checkFleetList(page)
  await $testInfo.attach('fleet-list', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

Then('every wizard step fits the viewport', async ({ page, $testInfo }) => {
  await checkWizard(page)
  await $testInfo.attach('wizard-review', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})

Then('every editor section fits the viewport', async ({ page, $testInfo }) => {
  await checkEditor(page)
  await $testInfo.attach('editor', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
})
