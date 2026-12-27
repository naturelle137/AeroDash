import type { Locator, Page } from '@playwright/test'

/** Weather and Result units show as text with a one-tap change; open the picker, then choose. */
export async function chooseUnit(scope: Page | Locator, label: string, value: string): Promise<void> {
  const change = scope.getByRole('button', { name: `${label}: `, exact: false }).filter({ hasText: /▾|\S/ })
  if (await change.count()) await change.first().click()
  await scope.getByLabel(label, { exact: true }).selectOption(value)
}

/** Opens a unit picker and returns it, for position and value checks. */
export async function openUnit(scope: Page | Locator, label: string): Promise<Locator> {
  const change = scope.getByRole('button', { name: `${label}: `, exact: false })
  if (await change.count()) await change.first().click()
  return scope.getByLabel(label, { exact: true })
}
