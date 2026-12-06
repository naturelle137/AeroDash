// Features tagged @advanced-open exercise controls inside collapsed sections.
// Default visibility is covered by the cockpit-ux budget scenario.

import { createBdd } from 'playwright-bdd'
import { openAdvancedSections } from '../../fixtures/advanced-open'

const { Before } = createBdd()

Before({ tags: '@advanced-open' }, ({ page }) => openAdvancedSections(page))
