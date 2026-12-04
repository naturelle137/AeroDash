import type { Page } from '@playwright/test'

// For tests that exercise controls inside collapsed "advanced" sections: open
// every such section as soon as it renders, including after reloads.
export async function openAdvancedSections(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const openAll = () => document.querySelectorAll<HTMLDetailsElement>('details.advanced-section:not([open])').forEach((d) => { d.open = true })
    new MutationObserver(openAll).observe(document, { childList: true, subtree: true })
  })
}
