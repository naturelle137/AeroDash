import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Stores the entered runway. Flight Prep has no save button: a valid entry is stored on its own,
 * so there the saved declaration appearing is the proof; the Airport page still has the button.
 */
export async function saveRunwayInputs(target: Page | Locator): Promise<void> {
  const form = 'goto' in target ? target.getByRole('form', { name: 'Manual runway' }) : target
  const button = form.getByRole('button', { name: 'Save runway inputs', exact: true })
  if (await button.count()) { await button.click(); return }
  await expect(form.getByLabel('Saved manual runway')).toBeVisible({ timeout: 10_000 })
}

/** Like saveRunwayInputs, but only lets a Flight Prep entry settle: for scenarios where the entry must not be stored. */
export async function submitRunwayInputs(target: Page | Locator): Promise<void> {
  const form = 'goto' in target ? target.getByRole('form', { name: 'Manual runway' }) : target
  const button = form.getByRole('button', { name: 'Save runway inputs', exact: true })
  if (await button.count()) { await button.click(); return }
  // Longer than the debounce before a valid entry is stored.
  await form.page().waitForTimeout(1000)
}
