import { expect, type Page } from '@playwright/test'

/** Value cell of one row of a step's answer, the only place the step states it. */
export const answerValue = (page: Page, block: 'load' | 'fuel', row: string) =>
  page.getByTestId(`answer-row-${block}-${row}`).locator('.decision-row__value')

export const answerPart = (page: Page, block: 'load' | 'fuel', row: string, part: 'limit' | 'difference') =>
  page.getByTestId(`answer-row-${block}-${row}`).locator(`.decision-row__${part}`)

/** Text of the Briefing Pack appendix, which holds what the steps no longer print. Leaves the pack closed again. */
export async function briefingText(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
  const pack = page.getByRole('dialog', { name: 'Briefing Pack preview' })
  await expect(pack.locator('.briefing-appendix')).toBeVisible()
  const text = (await pack.innerText()).replace(/[ \t\n]+/g, ' ')
  await pack.getByRole('button', { name: 'Back to preparation' }).click()
  return text
}
