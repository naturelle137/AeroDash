import type { Page } from '@playwright/test'

const conditions = { temperature: '', temperatureUnit: '°C', wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' }, qnh: { qnh: '', qnhUnit: 'hPa' } }

// For tests of a local flight: a stored preparation with "Local flight" already chosen. A new preparation is
// a cross-country flight. Seeds only while the device holds no flight plan, so later choices survive reloads.
export async function startAsLocalFlight(page: Page): Promise<void> {
  await page.addInitScript((plan) => {
    if (window.localStorage.getItem('aerodash.flight-plan.v1') === null) window.localStorage.setItem('aerodash.flight-plan.v1', JSON.stringify(plan))
  }, { version: 1, dateTime: '', local: true, destination: null, alternate: null, destinationConditions: conditions, alternateConditions: conditions })
}
