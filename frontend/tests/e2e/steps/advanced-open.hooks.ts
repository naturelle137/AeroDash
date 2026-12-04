// Features tagged @advanced-open exercise controls inside collapsed
// "advanced" sections; open every such section as soon as it renders.
// Default visibility is covered by the cockpit-ux budget scenario.

import { createBdd } from 'playwright-bdd'

const { Before } = createBdd()

Before({ tags: '@advanced-open' }, async ({ page }) => {
  await page.addInitScript(() => {
    const openAll = () => document.querySelectorAll<HTMLDetailsElement>('details.advanced-section:not([open])').forEach((d) => { d.open = true })
    new MutationObserver(openAll).observe(document, { childList: true, subtree: true })
  })
})
