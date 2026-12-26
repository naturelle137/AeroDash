import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { When, Then } = createBdd()

When('the pilot fills the tank with {string} kg', async ({ page }, quantity: string) => {
  const tank = page.getByRole('textbox', { name: 'Synthetic tank', exact: true })
  await tank.fill(quantity)
  await tank.blur()
})

Then('the decision view pairs the tank quantity {string} with its limit', async ({ page }, quantity: string) => {
  const load = page.getByTestId('decision-view').getByTestId('decision-block-load')
  await expect(load).toContainText('Synthetic tank')
  await expect(load).toContainText(quantity)
  await expect(load).toContainText('max. 100.0 kg')
  await expect(page.getByTestId('decision-view').getByTestId('decision-block-fuel')).toContainText('loading within limits')
})

Then('the decision view names the tank load as missing', async ({ page }) => {
  await expect(page.getByTestId('decision-view').getByTestId('decision-block-load')).toContainText('missing: load of Synthetic tank')
  await expect(page.getByRole('textbox', { name: 'Synthetic tank', exact: true })).toHaveValue('')
})

Then('the payload station still holds {string}', async ({ page }, quantity: string) => {
  await expect(page.getByRole('textbox', { name: 'Synthetic payload', exact: true })).toHaveValue(quantity)
  await expect(page.getByText('could not be restored')).toHaveCount(0)
})
