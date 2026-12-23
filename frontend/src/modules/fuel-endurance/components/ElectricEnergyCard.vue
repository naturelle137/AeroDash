<script setup lang="ts">
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import DismissibleWarning from '@/shared/components/DismissibleWarning.vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import TripTimeHelper from './TripTimeHelper.vue'
import type { ElectricPlanning } from '../services/use-electric-planning'
import { fuelText, localNumbers } from '../services/fuel-text'
import { useI18n } from '@/shared/i18n/translate'
const { t } = useI18n()
const props = defineProps<{ planning: ElectricPlanning }>()
const { available, power, minutes, tripHelper, reserveMinutes, presentation } = props.planning
const store = useMassBalanceStore()
// A different aircraft or reserve deficit is a changed warning, so it reappears after dismissal.
const warningKey = (label: string) => `${label} ${store.aircraft?.id} ${presentation.value.rows.find(row => row.label === label)?.value}`
</script>

<template>
  <div>
    <p>{{ t('fuel.el.estimate') }}</p>
    <AdvancedSection :summary="t('fuel.el.assumptions')" stack>
      <p>{{ t('fuel.el.assumptionsText') }}</p>
    </AdvancedSection>
    <fieldset>
      <legend>{{ t('fuel.el.budget') }}</legend>
      <InfoPopover term="energyBudget" />
      <p><label for="energy-available">{{ t('fuel.el.available') }}</label> <InfoPopover term="availableEnergy" /> <input id="energy-available" v-model="available" type="text" inputmode="decimal" /></p>
      <p><label for="energy-power">{{ t('fuel.el.power') }}</label> <InfoPopover term="averagePower" /> <input id="energy-power" v-model="power" type="text" inputmode="decimal" /></p>
      <p><label for="energy-trip">{{ t('fuel.el.trip') }}</label> <InfoPopover term="flightDuration" /> <input id="energy-trip" v-model="minutes" type="text" inputmode="decimal" /></p>
      <TripTimeHelper :helper="tripHelper" id-prefix="energy-helper" :duration-label="t('fuel.el.tripTarget')" />
      <p><label for="energy-reserve">{{ t('fuel.el.reserve') }}</label> <InfoPopover term="reserveDuration" /> <input id="energy-reserve" v-model="reserveMinutes" type="text" inputmode="decimal" /></p>
    </fieldset>
    <p v-if="presentation.enduranceReason" role="status">{{ t('fuel.el.enduranceUnavailable', { reason: fuelText(presentation.enduranceReason) }) }}</p>
    <p v-if="presentation.reason" role="status">{{ t('fuel.el.budgetUnavailable', { reason: fuelText(presentation.reason) }) }}</p>
    <p v-if="presentation.reserveReason" role="status">{{ t('fuel.el.reserveUnavailable', { reason: fuelText(presentation.reserveReason) }) }}</p>
    <div v-if="presentation.rows.length" :aria-label="t('fuel.el.results')" aria-live="polite">
      <p>{{ t('fuel.el.resultsHeading') }} <InfoPopover term="energyResults" /></p>
      <dl><template v-for="row in presentation.rows" :key="row.label"><dt>{{ fuelText(row.label) }}</dt><dd>{{ localNumbers(row.value) }}</dd></template></dl>
      <DismissibleWarning v-if="presentation.reserveWarning" :key="warningKey('Difference to reserve floor after trip and added reserve')" :message="fuelText(presentation.reserveWarning)" :dismiss-label="t('fuel.el.dismissAdded')" />
      <DismissibleWarning v-if="presentation.warning" :key="warningKey('Difference to reserve floor')" :message="fuelText(presentation.warning)" :dismiss-label="t('fuel.el.dismissReserve')" />
    </div>
  </div>
</template>

<style scoped>
fieldset { min-width: 0; }
input { max-width: 100%; min-height: 44px; box-sizing: border-box; font: inherit; padding: .5rem; }
</style>
