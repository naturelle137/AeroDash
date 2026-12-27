import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

import { onPerformancePage } from '../../fixtures/overrides'
const { When, Then } = createBdd()
const result = (page: Page) => page.getByRole('region', { name: 'Base performance distances', exact: true })
const derived = (page: Page) => page.getByLabel('Derived pressure altitude', { exact: true })
const qnhSection = (page: Page) => page.getByRole('region', { name: 'QNH and field elevation', exact: true })
const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true })


When('the pilot sets mass {string} kg and temperature {string} °C for the Test profile', async ({ page }, mass: string, temperature: string) => {
  // The runway was entered in Flight Preparation; the profile and tables are on the Performance page.
  if (new URL(page.url()).pathname !== '/performance') {
    await page.locator('nav a[href="/"]:visible').first().click()
    await page.getByRole('main').getByRole('link', { name: /^Performance/ }).click()
  }
  const select = page.getByLabel('Aircraft profile', { exact: true })
  const id = await select.locator('option').nth(1).getAttribute('value')
  await select.selectOption(id!)
  await page.getByLabel('Mass (kg)', { exact: true }).fill(mass)
  await page.locator('#performance-temperature').fill(temperature)
})

Then('raw distances are refused until a pressure-altitude method is chosen', async ({ page }) => {
  await onPerformancePage(page)
  await expect(radio(page, 'Enter pressure altitude directly')).not.toBeChecked()
  await expect(radio(page, 'Derive from QNH and field elevation')).not.toBeChecked()

  await expect(page.getByRole('alert')).toContainText('Choose a pressure altitude source.')
  await expect(result(page)).toHaveCount(0)
})

When('the pilot enters pressure altitude {string} ft directly', async ({ page }, value: string) => {
  await radio(page, 'Enter pressure altitude directly').check()
  await page.getByLabel('Pressure altitude', { exact: true }).fill(value)
})

When('the pilot enters pressure altitude {string} m directly', async ({ page }, value: string) => {
  await radio(page, 'Enter pressure altitude directly').check()
  await page.getByLabel('Pressure altitude unit', { exact: true }).selectOption('m')
  await page.getByLabel('Pressure altitude', { exact: true }).fill(value)
})

When('the pilot derives pressure altitude from QNH {string} {string} and field elevation {string} {string}',
  async ({ page }, qnh: string, qnhUnit: string, elevation: string, elevationUnit: string) => {
    await radio(page, 'Derive from QNH and field elevation').check()
    const section = qnhSection(page)
    // Unit first: changing the unit converts any number already entered.
    await section.getByLabel('QNH unit', { exact: true }).selectOption(qnhUnit)
    await section.getByLabel('QNH', { exact: true }).fill(qnh)
    await section.getByLabel('Pressure-altitude field elevation unit', { exact: true }).selectOption(elevationUnit)
    await section.getByLabel('Pressure-altitude field elevation', { exact: true }).fill(elevation)
  })

When('the pilot changes the QNH to {string}', async ({ page }, qnh: string) => {
  await qnhSection(page).getByLabel('QNH', { exact: true }).fill(qnh)
})

When('the pilot switches back to direct pressure-altitude entry', async ({ page }) => {
  await radio(page, 'Enter pressure altitude directly').check()
})

When('the pilot copies the saved runway elevation', async ({ page }) => {
  await qnhSection(page).getByRole('button', { name: 'Use saved manual runway elevation', exact: true }).click()
})

Then('the takeoff roll is {string} using pressure altitude {string}', async ({ page }, distance: string, basis: string) => {

  await expect(result(page).locator('dd').first()).toHaveText(distance)
  await expect(result(page)).toContainText(`Pressure altitude used: ${basis}`)
})

Then('no raw distances are shown', async ({ page }) => {
  await onPerformancePage(page)
  await expect(result(page)).toHaveCount(0)
})

Then('the derived pressure altitude is {string} from field elevation {string} entered by the pilot', async ({ page }, pa: string, elevation: string) => {
  await expect(derived(page)).toContainText(`Derived pressure altitude: ${pa}`)
  await expect(qnhSection(page).getByLabel('Pressure-altitude field elevation', { exact: true })).toHaveValue(elevation.split(' ')[0]!)
  await expect(qnhSection(page)).toContainText('Field elevation source: Entered by you.')
  await expect(qnhSection(page)).toContainText('not the 30 ft/hPa rule of thumb')
})

Then('the derived pressure altitude is {string} from the departure runway {string}', async ({ page }, pa: string, runway: string) => {
  await expect(derived(page)).toContainText(`Derived pressure altitude: ${pa}`)
  // The elevation is typed once, in the saved runway; the field stays an empty override.
  await expect(qnhSection(page).getByLabel('Pressure-altitude field elevation', { exact: true })).toHaveValue('')
  await expect(qnhSection(page)).toContainText(`From the departure runway ${runway}`)
})

Then('the derived pressure altitude is {string} from field elevation {string} copied from runway {string}', async ({ page }, pa: string, elevation: string, runway: string) => {
  await expect(derived(page)).toContainText(`Derived pressure altitude: ${pa}`)
  await expect(qnhSection(page).getByLabel('Pressure-altitude field elevation', { exact: true })).toHaveValue(elevation.split(' ')[0]!)
  await expect(qnhSection(page)).toContainText(`Copied by you from the saved manual runway ${runway}`)
})

Then('the direct pressure altitude still reads {string}', async ({ page }, value: string) => {
  await expect(page.getByLabel('Pressure altitude', { exact: true })).toHaveValue(value)
})

Then('no derived pressure altitude is shown', async ({ page }) => {
  await expect(derived(page)).toHaveCount(0)
})

Then('no derived pressure altitude is shown and the pilot is told {string}', async ({ page, $testInfo }, message: string) => {
  await expect(derived(page)).toHaveCount(0)
  await expect(qnhSection(page).locator('.field-error').filter({ hasText: message })).toBeVisible()
  await expect(qnhSection(page)).toContainText('No derived pressure altitude.')
  const path = $testInfo.outputPath(`pressure-altitude-invalid-${$testInfo.title.replace(/\W+/g, '-').slice(-40)}.png`)
  await qnhSection(page).screenshot({ path })
  await $testInfo.attach('Refused derivation', { path, contentType: 'image/png' })
})

Then('the pilot is asked only to {string}', async ({ page, $testInfo }, prompt: string) => {
  const section = qnhSection(page)
  await expect(section.getByText(prompt, { exact: true })).toBeVisible()
  await expect(section.locator('.field-error:visible')).toHaveCount(0)
  await expect(section.locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(section.getByRole('button', { name: 'Use saved manual runway elevation', exact: true })).toHaveCount(0)
  await expect(derived(page)).toHaveCount(0)
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const path = $testInfo.outputPath(`pressure-altitude-prompt-${page.viewportSize()!.width}-${prompt.replace(/\W+/g, '-')}.png`)
  await section.screenshot({ path, animations: 'disabled' })
  await $testInfo.attach(prompt, { path, contentType: 'image/png' })
})

Then('the pilot is warned {string}', async ({ page }, id: string) => {
  await expect(qnhSection(page).getByRole('alert')).toContainText(id)
})

When('the pilot confirms the QNH entry {string} {string}', async ({ page }, value: string, unit: string) => {
  const button = qnhSection(page).getByRole('button', { name: `Confirm QNH ${value} ${unit} entry`, exact: true })
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await button.focus()
  await page.keyboard.press('Enter')
})

Then('the QNH warning is confirmed by the pilot and still active', async ({ page }) => {
  await expect(qnhSection(page).getByRole('alert')).toContainText('WARN-UI-001')
  await expect(qnhSection(page).getByRole('alert')).toContainText('Confirmed by pilot')
})

Then('the QNH warning is not confirmed', async ({ page }) => {
  await expect(qnhSection(page).getByRole('alert')).toContainText('WARN-UI-001')
  await expect(qnhSection(page).getByRole('alert')).not.toContainText('Confirmed by pilot')
  await expect(qnhSection(page).getByRole('button', { name: /^Confirm QNH / })).toBeVisible()
})

Then('the copied field elevation has been removed', async ({ page }) => {
  const section = qnhSection(page)
  await expect(section.getByLabel('Pressure-altitude field elevation', { exact: true })).toHaveValue('')
  await expect(section.getByLabel('Pressure-altitude field elevation unit', { exact: true })).toHaveValue('ft')
  await expect(section.getByRole('status')).toContainText('copied field elevation was removed')
  await expect(derived(page)).toHaveCount(0)
})

Then('no pressure-altitude method or derived value remains', async ({ page }) => {
  await expect(radio(page, 'Enter pressure altitude directly')).not.toBeChecked()
  await expect(radio(page, 'Derive from QNH and field elevation')).not.toBeChecked()
  await expect(page.getByText('No method selected.')).toBeVisible()
  await expect(result(page)).toHaveCount(0)
  await radio(page, 'Derive from QNH and field elevation').check()
  await expect(qnhSection(page).getByLabel('QNH', { exact: true })).toHaveValue('')
  await expect(qnhSection(page).getByLabel('Pressure-altitude field elevation', { exact: true })).toHaveValue('')
  await expect(derived(page)).toHaveCount(0)
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((key) => /pressure|qnh/i.test(key)))
  expect(keys).toEqual([])
})

Then('the direct pressure-altitude evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const path = $testInfo.outputPath(`pressure-altitude-${name}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`Pressure altitude ${name}`, { path, contentType: 'image/png' })
})

Then('the pressure-altitude evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  await radio(page, 'Derive from QNH and field elevation').check()
  expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  await qnhSection(page).scrollIntoViewIfNeeded()
  const path = $testInfo.outputPath(`pressure-altitude-${name}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`Pressure altitude ${name}`, { path, contentType: 'image/png' })
  await radio(page, 'Enter pressure altitude directly').check()
})

Then('the QNH edit updates raw distances live', async ({ page }) => {
  await onPerformancePage(page)
  await expect(result(page).locator('dd').first()).not.toHaveText('228.7 m')
  await expect(result(page).locator('dd')).toHaveCount(4)
})

const temperatureAdvisory = (page: Page) => page.locator('[data-warning="WARN-UI-001"]')

When('the pilot enters temperature {string} °C', async ({ page }, temperature: string) => {
  await page.locator('#performance-temperature').fill(temperature)
})

Then('the temperature advisory names {string} °C', async ({ page }, temperature: string) => {
  await expect(temperatureAdvisory(page)).toContainText(`WARNING WARN-UI-001: Temperature ${temperature} °C`)
})

Then('no temperature advisory is shown', async ({ page }) => {
  await expect(temperatureAdvisory(page)).toHaveCount(0)
})

Then('the temperature advisory evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const path = $testInfo.outputPath(`temperature-advisory-${name}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`Temperature advisory ${name}`, { path, contentType: 'image/png' })
})

When('the pilot confirms the temperature entry {string} °C', async ({ page }, value: string) => {
  const button = page.getByRole('button', { name: `Confirm temperature ${value} °C entry`, exact: true })
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await button.focus()
  await page.keyboard.press('Enter')
})

Then('the temperature advisory is confirmed by the pilot and still active', async ({ page }) => {
  await expect(temperatureAdvisory(page)).toContainText('WARN-UI-001')
  await expect(temperatureAdvisory(page)).toContainText('Confirmed by pilot')
})

Then('the temperature advisory is not confirmed', async ({ page }) => {
  await expect(temperatureAdvisory(page)).toContainText('WARN-UI-001')
  await expect(temperatureAdvisory(page)).not.toContainText('Confirmed by pilot')
})

Then('the temperature confirmation evidence is captured as {string}', async ({ page, $testInfo }, name: string) => {
  const path = $testInfo.outputPath(`temperature-confirmation-${name}.png`)
  await page.screenshot({ path, fullPage: true })
  await $testInfo.attach(`Temperature confirmation ${name}`, { path, contentType: 'image/png' })
})

When('the pilot clears the temperature', async ({ page }) => {
  await page.locator('#performance-temperature').clear()
})
