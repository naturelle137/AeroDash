// Features tagged @local-flight exercise a flight that lands where it departed.
import { createBdd } from 'playwright-bdd'
import { startAsLocalFlight } from '../../fixtures/local-flight'

const { Before } = createBdd()

Before({ tags: '@local-flight' }, ({ page }) => startAsLocalFlight(page))
