import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'

test('synthetic weighing moment derives CG and requires confirmation after unit changes', async ({ page }) => {
  await page.goto('/fleet')
  await page.getByTestId('disclaimer-gate-accept').click()
  await page.getByRole('button', { name: '+ Add New Aircraft', exact: true }).click()
  await page.getByLabel('Manufacturer', { exact: true }).selectOption('Tecnam')
  await page.locator('#model-input').selectOption({ label: 'P2008 JC' })
  await page.getByLabel('Registration', { exact: true }).fill('D-TEST')
  await page.getByLabel('ICAO Type Designator', { exact: true }).fill('P208')
  await page.getByLabel('Reference Datum — Description', { exact: true }).fill('Synthetic fixture')
  await page.getByRole('button', { name: 'Continue →', exact: true }).click()
  await page.getByLabel(/MTOM.*Maximum Take-Off Mass/).fill('630')
  for (const [i, arm, mass] of [[1, '1.8', '0'], [2, '1.8', '630'], [3, '2.1', '630'], [4, '2.1', '0']] as const) {
    await page.getByLabel(new RegExp(`^Arm for point ${i}`)).fill(arm)
    await page.getByLabel(new RegExp(`^Mass for point ${i}`)).fill(mass)
  }
  await page.getByRole('button', { name: 'Continue →', exact: true }).click()
  await page.getByLabel(/^BEM/).fill('500')
  await page.getByLabel('CG entry method').selectOption('moment')
  await expect(page.getByRole('button', { name: 'Continue →', exact: true })).toBeDisabled()
  await page.getByLabel('Empty moment', { exact: true }).fill('1000')
  await expect(page.locator('output')).toContainText('2.000 (m)')
  if (process.env.CAPTURE_WEIGHING) for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.screenshot({ path: resolve(`../docs/pr-artifacts/agent-7348/weighing-${width}.png`), fullPage: true })
  }
  await page.getByLabel('Moment unit').selectOption('in-lb')
  await expect(page.getByRole('button', { name: 'Continue →', exact: true })).toBeDisabled()
})
