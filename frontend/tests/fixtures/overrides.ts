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
