import { mkdirSync } from 'node:fs'
import process from 'node:process'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { openAdvancedSections } from '../fixtures/advanced-open'
import { testPohAircraft } from '../fixtures/poh-aircraft'
import { flushFleetSeed, stageFleetSeed } from '../e2e/fixtures/fleet-seed'

const OUT = process.env.THEME_AUDIT_DIR ?? 'test-results-theme/theme-audit'
const STORAGE_KEY = 'aerodash.disclaimer.ack.v1'
const WIDTHS = [{ w: 320, h: 640 }, { w: 390, h: 844 }, { w: 1440, h: 1000 }]
// Mobile projects keep their emulated device viewport instead of the reference widths.
const isMobileProject = (name: string) => name.startsWith('mobile-')

// Synthetic data: wiring/visual check only, not operational performance.
async function seedAircraft(page: Page): Promise<void> {
  await page.goto('/fleet')
  const profile = testPohAircraft()
  profile.weighingReports[0]!.bem = 750
  profile.loadPoints = [
    { name: 'Synthetic payload', kind: 'occupant', occupancy: 'required', arm: 1, armLookup: [], operationalLimit: 1000, defaultQuantity: 100, unit: 'kg', allowableCategories: null, fuelTank: null },
    { name: 'Synthetic tank', kind: 'fuel', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 50, unit: 'kg', allowableCategories: null, fuelTank: { unusableFuel: 0, permissibleFuelTypes: ['AvGas 100LL'], burnSequences: [] } },
  ]
  await page.getByLabel('Or import from Exchange File (.json)').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'aerodash-aircraft', version: 1, profile })) })
  await page.getByRole('button', { name: 'Verify D-TEST', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Verifier initials').fill('TS')
  await dialog.getByLabel('POH revision').fill('Synthetic wiring only')
  await dialog.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(dialog).toBeHidden()
}

// Readability gate: axe colour-contrast on the rendered screen plus a
// computed 3:1 check of the CG chart's non-text marks against its background.
async function assertContrast(page: Page, screen: string): Promise<void> {
  // Entry fades start a frame after the DOM change: settle until none is running.
  await page.evaluate(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    for (let i = 0; i < 20; i++) {
      await frame()
      const running = document.getAnimations().filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
      if (running.length === 0 && i > 2) return
      await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)))
    }
  })
  const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
  const found = violations.flatMap(({ nodes }) => nodes.map((node) => `${node.target.join(' ')}: ${node.failureSummary}`))
  expect.soft(found, `${screen}: axe color-contrast`).toEqual([])
}

async function assertChartContrast(page: Page, screen: string): Promise<void> {
  const marks = await page.evaluate(() => {
    const parse = (value: string): number[] => (value.match(/[\d.]+/g) ?? []).map(Number)
    const channel = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    const lum = ([r, g, b]: number[]) => 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!)
    const blend = (fg: number[], bg: number[], alpha: number) => [0, 1, 2].map((i) => fg[i]! * alpha + bg[i]! * (1 - alpha))
    const svg = document.querySelector('svg.cg-chart')
    if (!svg) return null
    let background = [255, 255, 255]
    const stack: Element[] = []
    for (let el: Element | null = svg; el; el = el.parentElement) stack.unshift(el)
    for (const el of stack) {
      const [r, g, b, a = 1] = parse(getComputedStyle(el).backgroundColor)
      if (a > 0) background = blend([r!, g!, b!], background, a)
    }
    const targets = [
      ...svg.querySelectorAll('[data-testid="cg-envelope-polygon"]'),
      ...svg.querySelectorAll('circle[fill], polygon[fill], rect[fill], path[stroke]:not([fill="url(#cg-arrow)"])'),
    ]
    return targets.flatMap((el) => {
      const style = getComputedStyle(el)
      const out: { name: string; ratio: number }[] = []
      for (const prop of ['stroke', 'fill'] as const) {
        const [r, g, b, a = 1] = parse(style[prop])
        if (!style[prop].startsWith('rgb') || a === 0 || style[prop].includes('url')) continue
        const mixed = blend([r!, g!, b!], background, a * Number(style.opacity))
        const [hi, lo] = [lum(mixed), lum(background)].sort((x, y) => y - x)
        out.push({ name: `${el.tagName}[${el.getAttribute('data-testid') ?? ''}] ${prop} ${style[prop]}`, ratio: (hi! + 0.05) / (lo! + 0.05) })
      }
      return out
    })
  })
  expect(marks, `${screen}: CG chart is rendered`).not.toBeNull()
  // Translucent envelope fills are tints, not marks; strokes and points must reach 3:1.
  const failing = marks!.filter(({ name, ratio }) => !name.includes('polygon[cg-envelope-polygon] fill') && ratio < 3)
  expect.soft(failing, `${screen}: chart marks below 3:1`).toEqual([])
}

for (const theme of ['light', 'dark'] as const) {
  for (const { w, h } of WIDTHS) {
    test(`views ${theme} ${w}px`, async ({ page }, testInfo) => {
      // Each theme walks every screen plus the transient alert surfaces.
      test.setTimeout(120_000)
      const mobile = isMobileProject(testInfo.project.name)
      test.skip(mobile && w !== 390, 'mobile projects run once at device width')
      const tag = mobile ? testInfo.project.name : String(w)
      mkdirSync(OUT, { recursive: true })
      // Critical banners flash by design; the static (reduced-motion) rendering is the stable colour to measure.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await openAdvancedSections(page)
      if (!mobile) await page.setViewportSize({ width: w, height: h })
      const version = (await import('../../package.json', { with: { type: 'json' } })).default.version
      const baseline = version.split('.').slice(0, 2).join('.')
      await page.addInitScript(({ key, version, baseline, theme }) => {
        localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, acceptedVersion: version, acceptedBaseline: baseline, acceptedAt: Date.now() }))
        localStorage.setItem('aerodash-theme', theme)
      }, { key: STORAGE_KEY, version, baseline, theme })
      // WebKit refuses captures above 32767 device pixels per side; the long Mass & Balance page at
      // the iPhone 13 scale factor of 3 exceeds that. CSS-pixel scale keeps the whole page in one image.
      const stateShot = (name: string) => page.screenshot({ path: `${OUT}/${name}-${theme}-${tag}.png`, scale: 'css' })
      const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}-${theme}-${tag}.png`, fullPage: true, scale: 'css' })

      await seedAircraft(page)
      await shot('fleet')

      await page.goto('/mass-balance')
      const picker = page.getByLabel('Select aircraft', { exact: true })
      await picker.selectOption((await picker.locator('option').filter({ hasText: 'D-TEST' }).getAttribute('value'))!)
      for (const [name, value] of [['Synthetic payload', '100'], ['Synthetic tank', '50']]) {
        const input = page.getByRole('textbox', { name, exact: true })
        await input.fill(value!)
        await input.blur()
      }
      await shot('mass-balance')
      if (theme === 'dark') {
        await assertContrast(page, 'mass-balance within limits')
        await assertChartContrast(page, 'mass-balance within limits')
        const payload = page.getByRole('textbox', { name: 'Synthetic payload', exact: true })
        await payload.fill('600')
        await payload.blur()
        await expect(page.getByRole('alert').first()).toBeVisible()
        await shot('mass-balance-critical')
        await assertContrast(page, 'mass-balance critical')
        await assertChartContrast(page, 'mass-balance critical')
        await payload.fill('100')
        await payload.blur()
      }

      {
        const popover = page.locator('.info-popover__button:visible').first()
        await popover.scrollIntoViewIfNeeded()
        await popover.click()
        await expect(popover).toHaveAttribute('aria-expanded', 'true')
        await stateShot('info-popover')
        await assertContrast(page, 'open info popover')
        await popover.click()

        // The toast auto-dismisses after 5 s (7 s default); software-rendered WebKit needs longer than that
        // for the screenshot and axe pass, so keep it open until the audit has clicked Undo.
        await page.evaluate(() => {
          const nativeSetTimeout = window.setTimeout.bind(window)
          window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) =>
            nativeSetTimeout(handler, delay === 5000 || delay === 7000 ? 600_000 : delay, ...args)) as typeof window.setTimeout
        })
        await page.getByRole('button', { name: 'Reset Payload', exact: true }).click()
        await page.getByRole('alertdialog').getByRole('button', { name: 'Reset', exact: true }).click()
        await expect(page.getByRole('status').filter({ hasText: 'Payload reset' })).toBeVisible()
        await stateShot('undo-toast')
        await assertContrast(page, 'undo toast')
        await page.getByRole('button', { name: 'Undo', exact: true }).click()
        for (const [name, value] of [['Synthetic payload', '100'], ['Synthetic tank', '50']]) {
          const input = page.getByRole('textbox', { name, exact: true })
          await input.fill(value!)
          await input.blur()
        }
      }

      const training = page.getByTestId('training-review')
      await training.getByTestId('training-role').selectOption('student')
      await training.getByTestId('training-name').fill('Synthetic student')
      await training.screenshot({ path: `${OUT}/training-${theme}-${tag}.png`, scale: 'css' })
      if (theme === 'dark') await assertContrast(page, 'training')

      const notes = page.getByRole('region', { name: 'Mass and Balance' }).getByTestId('annotation-panel')
      await notes.getByRole('button', { name: 'Add instructor note' }).click()
      await notes.getByLabel('Author', { exact: true }).fill('Synthetic instructor')
      await notes.getByLabel('Note', { exact: true }).fill('Synthetic teaching note')
      await notes.screenshot({ path: `${OUT}/annotation-${theme}-${tag}.png`, scale: 'css' })
      if (theme === 'dark') await assertContrast(page, 'annotation')
      await notes.getByRole('button', { name: 'Cancel' }).click()

      const fuel = page.getByRole('region', { name: 'Fuel & Endurance', exact: true })
      await fuel.getByLabel('Planning method').selectOption('direct')
      await fuel.getByLabel('Trip Fuel (kg)').fill('20')
      await fuel.scrollIntoViewIfNeeded()
      await fuel.screenshot({ path: `${OUT}/fuel-${theme}-${tag}.png`, scale: 'css' })
      if (theme === 'dark') await assertContrast(page, 'fuel')

      const performance = page.getByRole('region', { name: 'Performance', exact: true })
      const runway = performance.getByRole('form', { name: 'Manual runway', exact: true })
      await runway.getByLabel('ICAO location indicator', { exact: true }).fill('EDXX')
      await runway.getByLabel('Runway designator', { exact: true }).fill('18')
      await runway.getByLabel('TORA — takeoff run available', { exact: true }).fill('1000')
      await runway.getByLabel('LDA — landing distance available', { exact: true }).fill('900')
      await runway.getByLabel('Field elevation', { exact: true }).fill('1000')
      await runway.getByLabel('Surface type', { exact: true }).selectOption('paved')
      await runway.getByLabel('Surface condition', { exact: true }).selectOption('dry')
      await runway.getByRole('button', { name: 'Save runway inputs', exact: true }).click()
      await performance.getByRole('radio', { name: 'Enter pressure altitude directly', exact: true }).check()
      await performance.getByLabel('Pressure altitude', { exact: true }).fill('1000')
      await performance.getByLabel('Temperature (°C)', { exact: true }).fill('10')
      await performance.scrollIntoViewIfNeeded()
      await performance.screenshot({ path: `${OUT}/performance-${theme}-${tag}.png`, scale: 'css' })
      if (theme === 'dark') {
        await assertContrast(page, 'performance')
        const temperature = performance.getByLabel('Temperature (°C)', { exact: true })
        await temperature.fill('80')
        await temperature.blur()
        await expect(performance.getByText('WARN-UI-001').first()).toBeVisible()
        await assertContrast(page, 'performance warning')
        await temperature.fill('10')
        await temperature.blur()
      }

      {
        // The saved manual runway is unverified, so exporting raises the unverified-data gate.
        await page.getByTestId('flight-prep-export').click()
        const gate = page.getByRole('alertdialog')
        await expect(gate).toContainText('CRIT-UI-001')
        await stateShot('unverified-dialog')
        await assertContrast(page, 'unverified-data dialog')
        await gate.getByRole('button', { name: /cancel/i }).click()
        await expect(gate).toBeHidden()
      }

      await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
      const preview = page.getByRole('dialog', { name: 'Briefing Pack preview' })
      await expect(preview.getByRole('heading', { name: 'M&B results' })).toBeVisible()
      await preview.screenshot({ path: `${OUT}/briefing-pack-${theme}-${tag}.png`, scale: 'css' })
      if (theme === 'dark') await assertContrast(page, 'briefing pack')
      await page.keyboard.press('Escape')

      {
        const payload = page.getByRole('textbox', { name: 'Synthetic payload', exact: true })
        await payload.fill('600')
        await payload.blur()
        await page.getByRole('button', { name: 'Briefing Pack', exact: true }).click()
        await expect(preview.getByText('Overall status')).toHaveCount(0)
        await expect(preview.getByText('CRIT-MB-002').or(preview.getByText('CRITICAL').first()).first()).toBeVisible()
        await preview.screenshot({ path: `${OUT}/briefing-pack-no-go-${theme}-${tag}.png`, scale: 'css' })
        await assertContrast(page, 'briefing pack No-Go status')
        await page.keyboard.press('Escape')
        await payload.fill('100')
        await payload.blur()
      }

      await page.goto('/performance')
      await expect(page.locator('.performance-view')).toBeVisible()
      const performancePicker = page.getByLabel('Aircraft profile', { exact: true })
      await performancePicker.selectOption((await performancePicker.locator('option').filter({ hasText: 'D-TEST' }).getAttribute('value'))!)
      await page.getByRole('button', { name: 'Assess correction sources', exact: true }).click()
      await expect(page.getByRole('region', { name: 'Correction source assessment' })).toBeVisible()
      await shot('performance-view')
      if (theme === 'dark') await assertContrast(page, 'performance view')

      const electric = testPohAircraft()
      electric.id = '00000000-0000-4000-a000-000000000429'
      electric.registration = 'D-ELEC'
      electric.powertrain = 'electric'
      electric.batteryPack = { usableEnergyKwh: 24.8, reserveFloorKwh: 5 }
      electric.loadPoints = electric.loadPoints.filter((point) => point.fuelTank === null)
      await page.goto('/fleet')
      stageFleetSeed(page, electric)
      await flushFleetSeed(page)
      await page.goto('/mass-balance')
      const electricPicker = page.getByLabel('Select aircraft', { exact: true })
      await electricPicker.selectOption((await electricPicker.locator('option').filter({ hasText: 'D-ELEC' }).getAttribute('value'))!)
      const energy = page.getByRole('region', { name: 'Energy & Endurance', exact: true })
      await expect(energy).toBeVisible()
      await energy.locator('#energy-available').fill('20')
      await energy.locator('#energy-power').fill('10')
      await energy.locator('#energy-trip').fill('30')
      await expect(energy.getByLabel('Estimated energy budget')).toBeVisible()
      await energy.screenshot({ path: `${OUT}/energy-${theme}-${tag}.png`, scale: 'css' })
      if (theme === 'dark') await assertContrast(page, 'electric energy')

      await page.goto('/weather')
      await shot('weather')
      if (theme === 'dark') await assertContrast(page, 'weather')
    })
  }
}
