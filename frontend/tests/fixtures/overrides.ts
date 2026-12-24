import type { Page } from '@playwright/test'

/** Opens the Takeoff & landing "Overrides and units" section, which holds every override input. */
export async function openOverrides(page: Page): Promise<void> {
  const fold = page.getByTestId('performance-overrides')
  if (await fold.count()) await fold.evaluate((details) => { (details as HTMLDetailsElement).open = true })
}

/** The runway pairs of Takeoff & landing are calculated: each row names a required and an available distance, none waits for an input. */
export async function runwayPairsComputed(page: Page, ids: readonly string[] = ['tor', 'tod', 'ld', 'lr']): Promise<string[]> {
  const rows = page.locator('#prep-card-performance [data-testid^="step-decision-row-"]')
  return rows.evaluateAll((list, wanted) => list
    .filter(el => wanted.some(id => (el.getAttribute('data-testid') ?? '').endsWith(`-${id}`)))
    .map(el => `${el.getAttribute('data-state')}: ${el.textContent?.replace(/\s+/g, ' ').trim()}`), ids as string[])
}

/** The derivation (raw and corrected distances, used values) lives on the Performance page, not in the Flight Prep step. */
export async function onPerformancePage(page: Page): Promise<void> {
  if (new URL(page.url()).pathname === '/performance') return
  await page.goto('/performance')
  await page.locator('main.performance-view').waitFor()
}

const briefingDialog = (page: Page) => page.getByRole('dialog', { name: 'Briefing Pack preview' })

/** Opens the Briefing Pack preview, which carries the derivation that Takeoff & landing no longer shows. */
export async function openBriefing(page: Page): Promise<void> {
  if (await briefingDialog(page).count() === 0) await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  await briefingDialog(page).waitFor()
}

export async function closeBriefing(page: Page): Promise<void> {
  if (await briefingDialog(page).count()) await page.getByRole('button', { name: 'Back to preparation' }).click()
}

/** The briefing section of one operation: "Takeoff"/"Landing" corrected distances (also "partially corrected"). */
export function correctedSection(page: Page, phase: string) {
  return briefingDialog(page).locator('section').filter({ has: page.getByRole('heading', { name: new RegExp(`^${phase} (partially )?corrected distances$`) }) }).last()
}

export function rawSection(page: Page, phase: string) {
  return briefingDialog(page).locator('section').filter({ has: page.getByRole('heading', { name: new RegExp(`^${phase}$`) }) }).last()
}

const standalone = (page: Page) => new URL(page.url()).pathname === '/performance'

/** The corrected distances: the standalone Performance page shows them, Flight Prep keeps them in the Briefing Pack. */
export function correctedView(page: Page, phase: string) {
  return standalone(page) ? page.getByRole('region', { name: `${phase} corrected distances`, exact: true }) : correctedSection(page, phase)
}

export function rawView(page: Page, phase: string) {
  return standalone(page) ? page.getByRole('group', { name: `${phase} raw distances` }) : rawSection(page, phase)
}

export function comparisonOf(page: Page, region: ReturnType<Page['locator']>) {
  return standalone(page) ? region.locator('.comparison') : region
}

/** Opens the Briefing Pack unless the standalone Performance page already shows the derivation. */
export async function enterDerivation(page: Page): Promise<void> {
  if (!standalone(page)) await openBriefing(page)
}

/** Cell texts of the Briefing Pack raw distances of one operation; empty when the briefing shows none. */
export async function briefingRawValues(page: Page, phase: string): Promise<string> {
  await openBriefing(page)
  const section = rawSection(page, phase)
  const text = (await section.count()) ? (await section.locator('td').allInnerTexts()).join(' | ') : ''
  await closeBriefing(page)
  return text
}
