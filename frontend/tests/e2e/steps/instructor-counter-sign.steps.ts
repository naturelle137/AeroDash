import { expect, type Page, type TestInfo } from '@playwright/test'
import { declareObstacle, saveRunway } from './obstacle-helpers'
import { createBdd } from 'playwright-bdd'
import { flushFleetSeed, stageFleetSeed } from '../fixtures/fleet-seed'
import { mbScenarioFleet } from '../fixtures/mb-scenario-fleet'
import { openAdvancedSections } from '../../fixtures/advanced-open'

const { When, Then, After } = createBdd()

interface Exchange { submission: string; decision: string; instructor?: Page }
const exchanges = new WeakMap<Page, Exchange>()
const exchangeOf = (page: Page) => {
  const exchange = exchanges.get(page) ?? { submission: '', decision: '' }
  exchanges.set(page, exchange)
  return exchange
}
After(async ({ page }) => { await exchanges.get(page)?.instructor?.context().close() })

/** Attached to the report; also written to disk when evidence for a PR is wanted. */
async function capture(page: Page, testInfo: TestInfo, name: string, target: 'training-review' | 'review-badge' | 'training-own-submission' = 'review-badge') {
  const file = `${name}-${page.viewportSize()!.width}.png`
  // Centred, so the sticky header and the bottom bar do not cover it.
  await page.getByTestId(target).evaluate((el, block) => el.scrollIntoView({ block }), target === 'training-review' ? 'start' as const : 'center' as const)
  const dir = process.env.EVIDENCE_DIR
  const body = await page.screenshot(dir ? { path: `${dir}/${file}` } : {})
  await testInfo.attach(file, { body, contentType: 'image/png' })
  // The panel must fit its real container at this width.
  const overflow = await page.getByTestId('training-review').evaluate((el) => ({
    panel: el.scrollWidth - el.clientWidth,
    page: document.documentElement.scrollWidth - window.innerWidth,
  }))
  expect(overflow.panel).toBeLessThanOrEqual(0)
  expect(overflow.page).toBeLessThanOrEqual(0)
}

async function download(page: Page, trigger: () => Promise<void>): Promise<string> {
  const event = page.waitForEvent('download')
  await trigger()
  return (await (await event).path())!
}

async function setRole(page: Page, role: 'student' | 'instructor', name: string) {
  await page.getByTestId('training-role').selectOption(role)
  const input = page.getByTestId('training-name')
  await input.fill(name)
  await input.blur()
}

When('the student {string} submits the preparation for review', async ({ page, $testInfo }, name: string) => {
  await setRole(page, 'student', name)
  exchangeOf(page).submission = await download(page, async () => {
    await page.getByTestId('training-submit').click()
    await page.getByRole('button', { name: 'Acknowledge unverified data and continue' }).click()
  })
  await capture(page, $testInfo, 'student-submitted')
})

/** A second device with its own storage and the same synthetic aircraft. */
async function instructorOpens(page: Page, name: string): Promise<Page> {
  const disclaimer = await page.evaluate(() => localStorage.getItem('aerodash.disclaimer.ack.v1')!)
  const context = await page.context().browser()!.newContext({ viewport: page.viewportSize(), baseURL: new URL(page.url()).origin })
  await context.addInitScript((record) => localStorage.setItem('aerodash.disclaimer.ack.v1', record), disclaimer)
  const device = await context.newPage()
  exchangeOf(page).instructor = device
  await openAdvancedSections(device)
  stageFleetSeed(device, ...mbScenarioFleet())
  await device.goto('/mass-balance')
  await expect(device.getByRole('button', { name: /Add Aircraft/i })).toBeVisible()
  await flushFleetSeed(device)
  await device.reload()
  const select = device.getByLabel('Select aircraft')
  const label = await select.locator('option', { hasText: 'D-EBPN' }).textContent()
  await select.selectOption({ label: label!.trim() })
  await device.getByRole('alertdialog', { name: 'Unverified profile acknowledgement' }).getByRole('button', { name: 'Continue anyway' }).click()
  await setRole(device, 'instructor', name)
  await device.getByTestId('training-submission-file').setInputFiles(exchangeOf(page).submission)
  await expect(device.getByTestId('training-notice')).toContainText('Opened the plan of Sam Student')
  // The reviewed screen is exactly the submitted plan.
  await expect(device.getByTestId('review-badge')).toHaveAttribute('data-status', 'submitted')
  await expect(device.locator('.mass-station-input').getByLabel('Pilot & Passenger', { exact: true })).toHaveValue('140')
  const factor = await page.locator('#performance-takeoff-surface-factor').inputValue()
  await expect(device.locator('#performance-takeoff-surface-factor')).toHaveValue(factor)
  return device
}

When('the instructor {string} reviews the submission and counter-signs it', async ({ page, $testInfo }, name: string) => {
  const device = await instructorOpens(page, name)
  const approve = device.getByTestId('training-approve')
  await expect(approve).toBeDisabled()
  await device.getByLabel('I reviewed Mass & Balance and performance').check()
  await capture(device, $testInfo, 'instructor-review', 'training-review')
  exchangeOf(page).decision = await download(device, () => approve.click())
  // The signing device's own key never counts as counter-signed there.
  await expect(device.getByTestId('review-badge')).toHaveAttribute('data-status', 'own-signature')
})

When('the student switches this device to the instructor {string}', async ({ page, $testInfo }, name: string) => {
  await setRole(page, 'instructor', name)
  await expect(page.getByTestId('training-own-submission')).toBeVisible()
  await expect(page.getByTestId('training-approve')).toHaveCount(0)
  await expect(page.getByTestId('training-return')).toHaveCount(0)
  await capture(page, $testInfo, 'own-submission', 'training-own-submission')
  // Opening the saved file again does not make it someone else's.
  await page.getByTestId('training-submission-file').setInputFiles(exchangeOf(page).submission)
  await expect(page.getByTestId('training-notice')).toContainText('Opened the plan of Sam Student')
  await expect(page.getByTestId('training-approve')).toHaveCount(0)
  await expect(page.getByTestId('review-badge')).toHaveAttribute('data-status', 'submitted')
})

When('the student enters a takeoff surface multiplier {string}', async ({ page }, factor: string) => {
  await page.getByLabel('Manual ground-roll surface multiplier (optional)').first().fill(factor)
  await page.locator('#performance-takeoff-surface-source').fill('Synthetic section 5')
})

When('the instructor {string} returns the submission with {string}', async ({ page }, name: string, comment: string) => {
  const device = await instructorOpens(page, name)
  await device.getByTestId('training-comment').fill(comment)
  exchangeOf(page).decision = await download(device, () => device.getByTestId('training-return').click())
})

When('the student opens the instructor\'s decision', async ({ page }) => {
  await page.getByTestId('training-decision-file').setInputFiles(exchangeOf(page).decision)
  await expect(page.getByTestId('training-notice')).toContainText('Instructor decision recorded')
})

When('the student confirms the instructor\'s key', async ({ page, $testInfo }) => {
  const key = await exchangeOf(page).instructor!.getByTestId('training-own-key').locator('strong').textContent()
  const trust = page.getByTestId('training-trust')
  await expect(trust).toContainText(key!)
  await capture(page, $testInfo, 'student-untrusted-key', 'training-review')
  await trust.getByRole('checkbox').check()
  await trust.getByRole('button', { name: 'Trust this instructor key' }).click()
})

Then('the preparation is shown as not approved because {string}', async ({ page, $testInfo }, reason: string) => {
  const badge = page.getByTestId('review-badge')
  await expect(badge).toContainText(reason)
  await expect(badge).not.toHaveAttribute('data-status', 'approved')
  if (reason.startsWith('differs')) await capture(page, $testInfo, 'student-changed')
})

Then('the preparation is shown as counter-signed by {string}', async ({ page, $testInfo }, name: string) => {
  await expect(page.getByTestId('review-badge')).toContainText(`COUNTER-SIGNED by ${name}`)
  await capture(page, $testInfo, 'student-counter-signed')
})

Then('the briefing pack records the counter-signature', async ({ page }) => {
  await page.getByRole('button', { name: 'Briefing Pack' }).click()
  const pack = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await expect(pack).toContainText('Training review: COUNTER-SIGNED by Ida Instructor')
  await page.getByRole('button', { name: 'Back to preparation' }).click()
})

Then('the student sees the instructor comment {string}', async ({ page, $testInfo }, comment: string) => {
  await expect(page.getByTestId('training-review')).toContainText(`Instructor comment: ${comment}`)
  await capture(page, $testInfo, 'student-returned', 'training-review')
})

When('the student enters weather, wind, obstacle and trip entries', async ({ page }) => {
  await page.getByLabel('Planning method').first().selectOption('direct')
  await page.getByLabel('Trip Fuel (kg)').fill('20')
  await page.locator('#weather-temperature').fill('18')
  await page.locator('#weather-wind-direction').fill('120')
  await page.locator('#weather-wind-speed').fill('8')
  await page.locator('#weather-qnh').fill('1009')
  await page.locator('#wind-runway-heading').fill('90')
  await declareObstacle(page, { description: 'Synthetic tree', height: '15', heightUnit: 'ft', distance: '600', distanceUnit: 'm' })
})

When('the student changes the obstacle height', async ({ page }) => {
  await page.locator('[data-obstacle-editor] input[id$="-height"]').first().fill('30')
  await saveRunway(page)
})

When('the student returns to the preparation later', async ({ page }) => {
  await page.reload()
  const gate = page.getByRole('alertdialog', { name: 'Unverified profile acknowledgement' })
  await gate.getByRole('button', { name: 'Continue anyway' }).click({ timeout: 5000 }).catch(() => {})
  await expect(page.locator('.aircraft-label')).toContainText('D-EBPN')
  await openAdvancedSections(page)
})
