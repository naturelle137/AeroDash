<script setup lang="ts">
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import DismissibleWarning from '@/shared/components/DismissibleWarning.vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import TripTimeHelper from './TripTimeHelper.vue'
import type { ElectricPlanning } from '../services/use-electric-planning'
const props = defineProps<{ planning: ElectricPlanning }>()
const { available, power, minutes, tripHelper, reserveMinutes, presentation } = props.planning
const store = useMassBalanceStore()
// A different aircraft or reserve deficit is a changed warning, so it reappears after dismissal.
const warningKey = (label: string) => `${label} ${store.aircraft?.id} ${presentation.value.rows.find(row => row.label === label)?.value}`
</script>

<template>
  <div>
    <p>Estimate — verify against POH/AFM.</p>
    <AdvancedSection summary="Battery assumptions" stack>
      <p>Manual estimate assumes constant pilot-entered consumption; it does not determine flight suitability. The pilot-added reserve is separate from the aircraft profile reserve floor; no regulatory reserve is assumed. Battery use does not change aircraft mass. Inputs are saved locally per aircraft and restored when it is loaded.</p>
    </AdvancedSection>
    <fieldset>
      <legend>Manual energy budget</legend>
      <InfoPopover term="energyBudget" />
      <p><label for="energy-available">Current available energy (kWh)</label> <InfoPopover term="availableEnergy" /> <input id="energy-available" v-model="available" type="text" inputmode="decimal" /></p>
      <p><label for="energy-power">Average consumption (kW)</label> <InfoPopover term="averagePower" /> <input id="energy-power" v-model="power" type="text" inputmode="decimal" /></p>
      <p><label for="energy-trip">Planned trip duration (min)</label> <InfoPopover term="flightDuration" /> <input id="energy-trip" v-model="minutes" type="text" inputmode="decimal" /></p>
      <TripTimeHelper :helper="tripHelper" id-prefix="energy-helper" duration-label="planned trip duration" />
      <p><label for="energy-reserve">Pilot-added reserve duration (min)</label> <InfoPopover term="reserveDuration" /> <input id="energy-reserve" v-model="reserveMinutes" type="text" inputmode="decimal" /></p>
    </fieldset>
    <p v-if="presentation.enduranceReason" role="status">Endurance estimate unavailable: {{ presentation.enduranceReason }}</p>
    <p v-if="presentation.reason" role="status">Energy budget unavailable: {{ presentation.reason }}</p>
    <p v-if="presentation.reserveReason" role="status">Added reserve budget unavailable: {{ presentation.reserveReason }}</p>
    <div v-if="presentation.rows.length" aria-label="Estimated energy budget" aria-live="polite">
      <p>Energy results <InfoPopover term="energyResults" /></p>
      <dl><template v-for="row in presentation.rows" :key="row.label"><dt>{{ row.label }}</dt><dd>{{ row.value }}</dd></template></dl>
      <DismissibleWarning v-if="presentation.reserveWarning" :key="warningKey('Difference to reserve floor after trip and added reserve')" :message="presentation.reserveWarning" dismiss-label="Dismiss added reserve warning" />
      <DismissibleWarning v-if="presentation.warning" :key="warningKey('Difference to reserve floor')" :message="presentation.warning" dismiss-label="Dismiss energy reserve warning" />
    </div>
  </div>
</template>

<style scoped>
fieldset { min-width: 0; }
input { max-width: 100%; min-height: 44px; box-sizing: border-box; font: inherit; padding: .5rem; }
</style>
