import { expect, type Page } from '@playwright/test'

const viaHome = async (page: Page, link: RegExp) => {
  // The sticky strip of Flight Prep can lie over the navigation link: click without the pointer.
  await page.locator('nav a[href="/"]:visible').first().evaluate((link: HTMLElement) => link.click())
  await page.getByRole('main').getByRole('link', { name: link }).click()
}

/**
 * Runs a runway-form action. The form is in Flight Preparation only: from Performance the action
 * runs there and the pilot returns, client-side so the stores stay as they were.
 */
export async function atRunwayForm<T>(page: Page, action: () => Promise<T>): Promise<T> {
  const fromPerformance = new URL(page.url()).pathname === '/performance'
  // The Performance page keeps its entries in the view, so they are carried back by hand.
  const entries = fromPerformance ? await page.locator('main.performance-view').evaluate((view) => [...view.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')]
    .map((el) => ({ id: el.id, label: [...(el.labels?.[0]?.childNodes ?? [])].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join('').trim(), type: el instanceof HTMLInputElement ? el.type : 'select', value: el.value, checked: el instanceof HTMLInputElement ? el.checked : false }))) : []
  if (fromPerformance) {
    await viaHome(page, /^Mass & Balance/)
    await expect(page.getByRole('heading', { name: 'Manual runway', exact: true })).toBeVisible()
  }
  const result = await action()
  if (fromPerformance) {
    await viaHome(page, /^Performance/)
    await expect(page.locator('main.performance-view')).toBeVisible()
    // Twice: choosing a method reveals the fields that follow it.
    for (let pass = 0; pass < 2; pass++) {
      for (const entry of entries) {
        // Some fields have no id; their label text finds them.
        const byLabel = entry.label ? page.locator('main.performance-view').getByLabel(entry.label, { exact: true }).first() : null
        const field = entry.id ? page.locator(`main.performance-view [id="${entry.id}"]`) : byLabel
        if (!field) continue
        // The fleet loads after the page opens: the profile select appears late. Other fields appear once earlier ones are set.
        if (entry.id === 'performance-aircraft') await expect(field).toHaveCount(1)
        else if (!(await field.count())) continue
        if (entry.type === 'radio') { if (entry.checked) await field.check() }
        else if (entry.type === 'checkbox') await field.setChecked(entry.checked)
        else if (entry.type === 'select') {
          // The fleet may still be loading: keep choosing until the profile stays selected.
          if (entry.value) await expect.poll(async () => { await field.selectOption(entry.value); return field.inputValue() }).toBe(entry.value)
        }
        // A field left empty stays empty; it may sit in a section that is closed.
        else if (entry.value) {
          await field.fill(entry.value)
        }
      }
    }
  }
  return result
}
