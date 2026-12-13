import { expect, type Page } from '@playwright/test'
import { testPohAircraft } from '../../fixtures/poh-aircraft'

export const FLEET_WIDTHS = [
  { width: 320, height: 640 },
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
] as const

/** Layout-only check: the page never scrolls sideways and no control or label is clipped. */
export async function expectNoOverflow(page: Page, where: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), { message: `${where}: page scrolls horizontally` }).toBe(true)
  const offenders = await page.evaluate(() => {
    const scrolls = (el: Element) => /(auto|scroll)/.test(getComputedStyle(el).overflowX)
    const inScroller = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) if (scrolls(p)) return true
      return false
    }
    const found: string[] = []
    const name = (el: Element) => `${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ')[0] : ''}[${(el.textContent ?? '').trim().slice(0, 24)}]`
    for (const el of document.querySelectorAll('main input, main select, main textarea, main button, main label, main th, main td, [role="dialog"] *, main h1, main h2, main h3')) {
      const rect = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      if (rect.width === 0 || rect.height === 0 || style.visibility !== 'visible') continue
      const scroller = inScroller(el)
      if (!scroller && (rect.left < -0.5 || rect.right > innerWidth + 0.5)) found.push(`outside viewport: ${name(el)}`)
      if (scroller && scrolls(el)) continue
      // A date control clips its value inside the shadow DOM, so scrollWidth stays silent: demand room for "dd.mm.yyyy" plus the picker icon.
      if (el instanceof HTMLInputElement && el.type === 'date' && rect.width < 120) found.push(`date clipped: ${name(el)} (${Math.round(rect.width)} px)`)
      const checkbox = el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type)
      if (!scroller && !checkbox && el.scrollWidth > el.clientWidth + 1 && !/(visible)/.test(style.overflowX)) found.push(`clipped: ${name(el)}`)
    }
    return found
  })
  expect(offenders, `${where}: ${offenders.join('; ')}`).toEqual([])
}

export async function importSyntheticProfile(page: Page): Promise<void> {
  const profile = testPohAircraft()
  await page.goto('/fleet')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible().catch(() => false)) await accept.click()
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({
    name: 'synthetic.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })),
  })
  await expect(page.getByRole('listitem').filter({ hasText: profile.registration })).toBeVisible()
}

export async function checkFleetList(page: Page): Promise<void> {
  await page.goto('/fleet')
  await expect(page.locator('.profile-item').first()).toBeVisible()
  await expectNoOverflow(page, 'fleet list')
  const item = page.locator('.profile-item').first()
  const verify = item.getByRole('button', { name: /^Verify / })
  if (await verify.count()) {
    await verify.click()
    const dialog = page.getByRole('dialog').first()
    await expect(dialog).toBeVisible()
    await expectNoOverflow(page, 'verify dialog')
    await page.keyboard.press('Escape')
    if (await dialog.isVisible()) await dialog.getByRole('button', { name: /cancel|close/i }).first().click()
  }
}

export async function checkEditor(page: Page): Promise<void> {
  await page.goto('/fleet')
  await page.locator('.profile-item').first().getByRole('button', { name: /^Edit / }).click()
  await expect(page).toHaveURL(/\/edit$/)
  const headers = page.locator('.accordion-header')
  await expect(headers.first()).toBeVisible()
  const count = await headers.count()
  expect(count).toBeGreaterThan(4)
  await expectNoOverflow(page, 'editor collapsed')
  for (let i = 0; i < count; i++) {
    const header = page.locator('.accordion-header').nth(i)
    const title = ((await header.textContent()) ?? '').trim().slice(0, 30)
    if ((await header.getAttribute('aria-expanded')) !== 'true') await header.click()
    await expectNoOverflow(page, `editor section ${title}`)
  }
  // Empty sections hide their tables: add a seat and a fuel tank so the rows are measured.
  await page.getByRole('button', { name: '+ Add Load Station' }).click()
  await page.getByRole('button', { name: '+ Add Fuel Tank' }).click()
  await expect(page.locator('.load-point-row')).toHaveCount(2)
  await expectNoOverflow(page, 'editor load stations with rows')
}

/** Fills the synthetic wizard up to the given step (1 = Identity); with `fillTarget` the target step's own rows are filled too. */
export async function openWizardStep(page: Page, target: number, fillTarget = false): Promise<void> {
  await page.goto('/fleet/new')
  const accept = page.getByTestId('disclaimer-gate-accept')
  if (await accept.isVisible().catch(() => false)) await accept.click()
  await expect(page.getByRole('heading', { name: /Step 1/ })).toBeVisible()
  const fills = [
    async () => {
      await page.getByLabel('Manufacturer', { exact: true }).selectOption('Tecnam')
      const model = page.locator('#model-input')
      if ((await model.evaluate((el) => el.tagName)) === 'SELECT') await model.selectOption({ label: 'P2008 JC' })
      else await model.fill('P2008 JC')
      await page.getByLabel('Registration').fill('D-LAYT')
      const icao = page.getByLabel('ICAO Type Designator', { exact: true })
      await icao.clear()
      await icao.fill('P208')
    },
    async () => {
      await page.getByLabel(/MTOM.*Maximum Take-Off Mass/i).fill('630')
      const points = [[0, 0], [0, 1], [1, 1], [1, 0]]
      for (const [i, [arm, mass]] of points.entries()) {
        await page.getByLabel(new RegExp(`^Arm for point ${i + 1}`)).fill(String(arm))
        await page.getByLabel(new RegExp(`^Mass for point ${i + 1}`)).fill(String(mass))
      }
    },
    async () => {
      await page.getByLabel('BEM').fill('433')
      await page.getByLabel('Empty CG').fill('1.882')
    },
    async () => {
      await page.getByRole('button', { name: '+ Add Load Station' }).click()
      const seat = page.locator('.load-point-row').first()
      await seat.getByLabel('Station Name').fill('Pilot & Passenger')
      await seat.getByLabel(/^Arm(?: \([^)]+\))?$/).fill('1.145')
      await page.getByRole('button', { name: '+ Add Fuel Tank' }).click()
      const tank = page.locator('.load-point-row').last()
      await tank.getByLabel(/^Arm(?: \([^)]+\))?$/).fill('1.1')
      await tank.getByRole('textbox', { name: 'Unusable Fuel' }).fill('2')
    },
    async () => {}, // Wind limits are optional.
  ]
  for (let step = 1; step < target; step++) {
    await fills[step - 1]!()
    await next(page, step + 1)
  }
  if (fillTarget && fills[target - 1]) await fills[target - 1]!()
}

export async function checkWizard(page: Page): Promise<void> {
  await page.goto('/fleet/new')
  await expect(page.getByRole('heading', { name: /Step 1/ })).toBeVisible()
  await expectNoOverflow(page, 'wizard step 1')
  await page.getByLabel('Manufacturer', { exact: true }).selectOption('Tecnam')
  const model = page.locator('#model-input')
  if ((await model.evaluate((el) => el.tagName)) === 'SELECT') await model.selectOption({ label: 'P2008 JC' })
  else await model.fill('P2008 JC')
  await page.getByLabel('Registration').fill('D-LAYT')
  const icao = page.getByLabel('ICAO Type Designator', { exact: true })
  await icao.clear()
  await icao.fill('P208')
  await next(page, 2)
  await page.getByLabel(/MTOM.*Maximum Take-Off Mass/i).fill('630')
  const points = [[0, 0], [0, 1], [1, 1], [1, 0]]
  for (const [i, [arm, mass]] of points.entries()) {
    await page.getByLabel(new RegExp(`^Arm for point ${i + 1}`)).fill(String(arm))
    await page.getByLabel(new RegExp(`^Mass for point ${i + 1}`)).fill(String(mass))
  }
  await expectNoOverflow(page, 'wizard step 2')
  await next(page, 3)
  await page.getByLabel('BEM').fill('433')
  await page.getByLabel('Empty CG').fill('1.882')
  await next(page, 4)
  await page.getByRole('button', { name: '+ Add Load Station' }).click()
  const seat = page.locator('.load-point-row').first()
  await seat.getByLabel('Station Name').fill('Pilot & Passenger')
  await seat.getByLabel(/^Arm(?: \([^)]+\))?$/).fill('1.145')
  await page.getByRole('button', { name: '+ Add Fuel Tank' }).click()
  const tank = page.locator('.load-point-row').last()
  await tank.getByLabel(/^Arm(?: \([^)]+\))?$/).fill('1.1')
  await tank.getByRole('textbox', { name: 'Unusable Fuel' }).fill('2')
  await expectNoOverflow(page, 'wizard step 4')
  await next(page, 5)
  await expectNoOverflow(page, 'wizard step 5')
  await next(page, 6)
  await expectNoOverflow(page, 'wizard step 6')
}

async function next(page: Page, step: number): Promise<void> {
  await page.getByRole('button', { name: 'Continue →' }).click()
  await expect(page.getByRole('heading', { name: new RegExp(`Step ${step}`) })).toBeVisible()
}
