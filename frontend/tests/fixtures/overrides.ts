import { expect, type Page } from '@playwright/test'

/** Opens the Takeoff & landing "Overrides and units" section, which holds every override input. */
export async function openOverrides(page: Page): Promise<void> {
  const fold = page.getByTestId('performance-overrides')
  if (await fold.count()) await fold.evaluate((details) => { (details as HTMLDetailsElement).open = true })
}

/** The runway pairs of Takeoff & landing are calculated: each row names a required and an available distance, none waits for an input. */
export async function runwayPairsComputed(page: Page, ids: readonly string[] = ['tor', 'tod', 'ld', 'lr']): Promise<string[]> {
  const rows = page.locator('#prep-card-performance [data-testid^="answer-row-"]')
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
  if (await briefingDialog(page).count()) {
    await page.getByRole('button', { name: 'Back to preparation' }).click()
    await briefingDialog(page).waitFor({ state: 'detached' })
  }
  // The step comes back as it was left, the overrides the specs keep editing open again.
  await openOverrides(page)
}

/** The briefing section of one operation: "Takeoff"/"Landing" corrected distances (also "partially corrected"). */
export function correctedSection(page: Page, phase: string) {
  return briefingDialog(page).locator('section').filter({ has: page.getByRole('heading', { name: new RegExp(`^${phase} (partially )?corrected distances$`) }) }).last()
}

export function rawSection(page: Page, phase: string) {
  return briefingDialog(page).locator('section').filter({ has: page.getByRole('heading', { name: new RegExp(`^${phase}(?!.*\\bcorrected)`) }) }).last()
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




const cellMatches = (cell: string | undefined, pattern: string | RegExp) => cell !== undefined && (typeof pattern === 'string' ? cell === pattern : pattern.test(cell))

/** The raw distance cells equal the patterns, in order (strings exactly, regular expressions by match). */
export async function expectCells(page: Page, phase: string, patterns: readonly (string | RegExp)[]): Promise<void> {
  const deadline = Date.now() + 15000
  let cells: string[] = []
  while (Date.now() < deadline) {
    cells = await rawCells(page, phase)
    if (cells.length === patterns.length && patterns.every((pattern, index) => cellMatches(cells[index], pattern))) return
    await page.waitForTimeout(500)
  }
  throw new Error(`${phase} raw distances ${JSON.stringify(cells)} do not match ${patterns.map(String).join(', ')}`)
}

export async function expectCellCount(page: Page, phase: string, count: number): Promise<void> {
  const deadline = Date.now() + 15000
  let cells: string[] = []
  while (Date.now() < deadline) {
    cells = await rawCells(page, phase)
    if (cells.length === count) return
    await page.waitForTimeout(500)
  }
  throw new Error(`${phase} raw distances show ${cells.length} cells, expected ${count}: ${JSON.stringify(cells)}`)
}

/** The Briefing raw section of an operation contains (or, with \`absent\`, lacks) a text. */
export async function expectRawText(page: Page, phase: string, text: string, absent = false): Promise<void> {
  const deadline = Date.now() + 15000
  let seen = ''
  while (Date.now() < deadline) {
    seen = await briefingRawText(page, phase)
    if (seen.includes(text) !== absent) return
    await page.waitForTimeout(500)
  }
  throw new Error(`${phase} raw distances ${absent ? 'still contain' : 'lack'} "${text}": ${seen}`)
}

export async function expectFirstCell(page: Page, phase: string, pattern: string | RegExp, contains = false): Promise<void> {
  const deadline = Date.now() + 15000
  let first: string | undefined
  while (Date.now() < deadline) {
    first = (await rawCells(page, phase))[0]
    if (first !== undefined && (contains ? (typeof pattern === 'string' ? first.includes(pattern) : pattern.test(first)) : cellMatches(first, pattern))) return
    await page.waitForTimeout(500)
  }
  throw new Error(`${phase} first raw cell ${JSON.stringify(first)} does not match ${String(pattern)}`)
}

/**
 * The raw distances of an operation in the Briefing Pack: the cells and the text of their own group, or, once corrected
 * distances apply and the group is left out, of the corrected section that quotes each value as "raw X".
 */
async function briefingRaw(page: Page, phase: string): Promise<{ cells: string[], text: string }> {
  await openBriefing(page)
  const own = rawSection(page, phase)
  let result: { cells: string[], text: string }
  if (await own.count()) {
    result = { cells: (await own.locator('td').allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim()), text: (await own.innerText()).replace(/\s+/g, ' ') }
  } else {
    const corrected = correctedSection(page, phase)
    const cells = (await corrected.count()) ? await corrected.locator('td').allInnerTexts() : []
    result = {
      cells: cells.map(cell => cell.replace(/\s+/g, ' ').match(/raw ([^,)]*?)(?:ESTIMATED[^,)]*)?[,)]/)?.[1]?.trim() ?? '').filter(Boolean),
      text: (await corrected.count()) ? (await corrected.innerText()).replace(/\s+/g, ' ') : '',
    }
  }
  await closeBriefing(page)
  return result
}

export const rawCells = async (page: Page, phase: string): Promise<string[]> => (await briefingRaw(page, phase)).cells
export const briefingRawText = async (page: Page, phase: string): Promise<string> => (await briefingRaw(page, phase)).text
export const briefingRawValues = async (page: Page, phase: string): Promise<string> => (await briefingRaw(page, phase)).cells.join(' | ')

/** The whole Briefing Pack contains a text. */
export async function expectBriefingText(page: Page, text: string): Promise<void> {
  await openBriefing(page)
  await expect(briefingDialog(page)).toContainText(text, { timeout: 15000 })
  await closeBriefing(page)
}

/** The step's takeoff answer holds no computed value (rows missing or failing), without opening the pack. */
export async function expectNoTakeoffDistance(page: Page): Promise<void> {
  await expect(page.locator('#prep-card-performance [data-testid$="-tor"][data-state="ok"]')).toHaveCount(0, { timeout: 15000 })
}
