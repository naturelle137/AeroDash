<script setup lang="ts">
import { ambiguousCommaMessage } from '../services/planning-decimal'
import TripTimeHelper from './TripTimeHelper.vue'
import InputHelp from '@/modules/performance/components/InputHelp.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { infoTerm } from '@/shared/i18n/info-terms'
import DismissibleWarning from '@/shared/components/DismissibleWarning.vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { formatFuelConservativeNonZero, formatMassConservativeNonZero } from '@/core/logic/display-rounding'
import { massToDisplay } from '@/core/logic/mb-display-units'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { FUEL_UNIT_LABELS, useFuelPlanning, type FuelPlanning } from '../services/use-fuel-planning'
import { useTripTimeHelper } from '../services/use-trip-time-helper'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { storeToRefs } from 'pinia'
const units = Object.entries(FUEL_UNIT_LABELS) as [keyof typeof FUEL_UNIT_LABELS, string][]
const resultUnits = useLoadedUnitPreferences()
const store = useMassBalanceStore()
// Display only (REQ-SYS-051): rounded from the unrounded kg value in the selected unit.
const up = (kg: number) => `${formatMassConservativeNonZero(massToDisplay(kg, resultUnits.preferences.resultMass))} ${resultUnits.preferences.resultMass}`
const down = (kg: number) => `${formatFuelConservativeNonZero(massToDisplay(kg, resultUnits.preferences.resultMass))} ${resultUnits.preferences.resultMass}`
// The alternate's fuel entries belong to the flight plan, so they are saved with it; no alternate, no input.
const flightPlan = useFlightPlanStore()
const { alternateMinutes, alternateFuel } = storeToRefs(flightPlan)
const alternateHelper = useTripTimeHelper(alternateMinutes)
const props = defineProps<{ planning?: FuelPlanning }>()
const { method, directTripFuel, directTripFuelUnit, consumption, consumptionUnit, density, volumeUnavailableReason, trip, tripHelper, reserve, sequence, sequences, fuel, plan, arrival, arrivalCg, pathAssessment, arrivalCgDisplay, volumeText, presentation } = props.planning ?? useFuelPlanning()
// A different aircraft or shortfall is a changed warning, so it reappears after dismissal.
const shortfallKey = () => `${store.aircraft?.id} ${presentation.value.rows.find(row => row.label === 'Fuel shortfall')?.value}`
</script>

<template>
  <div class="fuel-planner">

    <p v-if="fuel.ok" data-testid="fuel-summary">
      <span data-testid="usable-fuel">Usable fuel <InfoPopover term="usableFuel" /> {{ formatFuelConservativeNonZero(fuel.usableFuelKg) }} kg{{ volumeText(fuel.usableFuelKg, 'down') }} · unusable {{ formatMassConservativeNonZero(fuel.excludedUnusableKg) }} kg excluded</span>
      <span v-if="method && density?.ok" data-testid="fuel-density-used"> · {{ density.densityKgPerL }} kg/L {{ density.fuelType }}</span>
    </p>
    <p v-else role="status">{{ fuel.reason }}</p>
    <p v-if="fuel.ok" role="status" data-testid="trip-path">Burn path: {{ pathAssessment.replace(/\.$/, '') }}.</p>
    <fieldset :disabled="!fuel.ok" aria-labelledby="fe-plan-legend">
      <legend class="help-head"><span id="fe-plan-legend">Manual fuel plan</span>
        <InfoPopover term="fuelPlan" />
      </legend>
      <div class="plan-field">
        <div class="help-head">
          <label for="fe-method">Planning method</label>
          <InputHelp :label="infoTerm('fuelPlanning').label">
            <ul>
              <li v-for="line in infoTerm(method === 'duration' ? 'fuelPlanning' : 'fuelPlanningDirect').explanation.split('\n')" :key="line">{{ line }}</li>
            </ul>
          </InputHelp>
        </div>
        <select id="fe-method" v-model="method">
          <option value="" disabled>Choose a planning method</option>
          <option value="duration">Duration and consumption</option>
          <option value="direct">Direct Trip Fuel</option>
        </select>
      </div>
      <div v-if="sequences.length" class="plan-field">
        <label for="fe-sequence">Arrival CG burn sequence</label> <InfoPopover term="burnSequence" />
        <select id="fe-sequence" v-model="sequence">
          <option value="" disabled>Choose a named burn sequence</option>
          <option v-for="name in sequences" :key="name" :value="name">{{ name }}</option>
        </select>
      </div>
      <div v-if="method === 'direct'" class="plan-field">
        <div class="help-head">
          <label for="fe-direct-trip">Trip Fuel ({{ FUEL_UNIT_LABELS[directTripFuelUnit] }})</label>
          <InfoPopover term="tripFuel" />
        </div>
        <div class="with-unit">
          <input id="fe-direct-trip" v-model="directTripFuel" type="text" inputmode="decimal" />
          <select v-model="directTripFuelUnit" aria-label="Trip Fuel unit" @change="alternateFuel = ''">
            <option v-for="[unit, label] in units" :key="unit" :value="unit" :disabled="(unit === 'L' || unit === 'USG') && !density?.ok">{{ label }}</option>
          </select>
        </div>
      </div>
      <div v-if="method === 'direct' && flightPlan.alternate" class="plan-field">
        <div class="help-head">
          <label for="fe-alternate-fuel">Alternate fuel ({{ FUEL_UNIT_LABELS[directTripFuelUnit] }})</label>
          <InfoPopover term="alternateFuel" />
        </div>
        <input id="fe-alternate-fuel" v-model="alternateFuel" type="text" inputmode="decimal" @input="flightPlan.alternateFuelUnit = directTripFuelUnit" />
      </div>
      <template v-if="method === 'duration'">
        <div class="plan-field">
          <div class="help-head">
            <label for="fe-consumption">Planned average consumption ({{ FUEL_UNIT_LABELS[consumptionUnit] }}/h)</label>
            <InfoPopover term="consumption" />
          </div>
          <div class="with-unit">
            <input id="fe-consumption" v-model="consumption" type="text" inputmode="decimal" />
            <select v-model="consumptionUnit" aria-label="Planned average consumption unit">
              <option v-for="[unit, label] in units" :key="unit" :value="unit" :disabled="(unit === 'L' || unit === 'USG') && !density?.ok">{{ label }}/h</option>
            </select>
          </div>
        </div>
        <div class="plan-field">
          <div class="help-head">
            <label for="fe-trip">Planned flight duration (min)</label>
            <InfoPopover term="flightDuration" />
          </div>
          <input id="fe-trip" v-model="trip" type="text" inputmode="decimal" />
        </div>
        <TripTimeHelper :helper="tripHelper" id-prefix="fe-helper" duration-label="planned flight duration" />
        <div class="plan-field">
          <div class="help-head">
            <label for="fe-reserve">Reserve duration (min)</label>
            <InfoPopover term="reserveDuration" />
          </div>
          <input id="fe-reserve" v-model="reserve" type="text" inputmode="decimal" />
        </div>
        <div v-if="flightPlan.alternate" class="plan-field">
          <div class="help-head">
            <label for="fe-alternate-time">Time to alternate (min)</label>
            <InfoPopover term="alternateTime" />
          </div>
          <input id="fe-alternate-time" v-model="alternateMinutes" type="text" inputmode="decimal" data-testid="fe-alternate-time" />
        </div>
        <TripTimeHelper v-if="flightPlan.alternate" :helper="alternateHelper" id-prefix="fe-alternate-helper" duration-label="time to alternate" />
      </template>
    </fieldset>
    <p v-if="fuel.ok && method && volumeUnavailableReason" role="status" data-testid="fuel-volume-unavailable">{{ volumeUnavailableReason }}</p>
    <div
      v-if="fuel.ok && (plan || (method === 'direct' && arrival?.ok))"
      role="region"
      aria-label="Fuel planning results"
      aria-live="polite"
    >
      <p v-if="plan">Fuel budget <InfoPopover term="fuelBudget" /></p>
      <dl v-if="plan">
        <template v-for="row in presentation.rows.filter(r => ['Total endurance', 'Trip fuel', 'Required reserve fuel', 'Trip + reserve fuel', 'Fuel shortfall', 'Remaining after trip + reserve'].includes(r.label))" :key="row.label">
          <dt>{{ row.label }} <InfoPopover v-if="row.label === 'Required reserve fuel'" term="reserveFuel" /></dt>
          <dd :class="{ warned: row.warnings?.length }">{{ row.value }}{{ row.volume }}</dd>
        </template>
      </dl>
      <section v-if="arrival?.ok" aria-label="Estimated trip arrival" aria-live="polite">
        <h3>Estimated trip arrival <InfoPopover term="arrivalEstimate" /></h3>
        <dl>
          <dt>Takeoff mass</dt>
          <dd>{{ up(arrival.takeoffMassKg) }}</dd>
          <dt>Trip fuel burned</dt>
          <dd>{{ up(arrival.tripFuelKg) }}{{ volumeText(arrival.tripFuelKg, 'up') }}</dd>
          <dt>Estimated arrival mass</dt>
          <dd>{{ up(arrival.arrivalMassKg) }}</dd>
          <dt>Usable fuel remaining on arrival</dt>
          <dd>{{ down(arrival.remainingFuelKg) }}{{ volumeText(arrival.remainingFuelKg, 'down') }}</dd>
          <template v-if="arrivalCg?.ok">
            <dt>Estimated arrival CG</dt>
            <dd data-testid="arrival-cg">{{ arrivalCgDisplay(arrivalCg.arrivalCgM).value }} {{ arrivalCgDisplay(arrivalCg.arrivalCgM).unit }}</dd>
          </template>
        </dl>
        <p v-if="arrivalCg && !arrivalCg.ok" role="status">
          Estimated arrival CG unavailable: {{ arrivalCg.reason }}
        </p>
      </section>
      <p v-else-if="arrival" role="status">Arrival estimate unavailable: {{ arrival.reason }}</p>
      <template v-for="warning in presentation.warnings" :key="warning">
        <DismissibleWarning v-if="warning.startsWith('WARN-FE-001')" :key="shortfallKey()" :message="warning" dismiss-label="Dismiss fuel shortfall warning" />
        <p v-else role="alert">{{ warning }}</p>
      </template>
    </div>
    <p v-else-if="fuel.ok && presentation.reason === ambiguousCommaMessage" role="status">{{ presentation.reason }}</p>
    <p v-else-if="fuel.ok && arrival && !arrival.ok" role="status">
      Arrival estimate unavailable: {{ arrival.reason }}
    </p>
    <p v-else-if="fuel.ok && !method" role="status">
      Choose a planning method to configure the plan.
    </p>
    <p v-else-if="fuel.ok" role="status">
      {{ method === 'direct' ? 'Enter Trip Fuel.' : 'Enter consumption, flight duration and reserve.' }}
    </p>
  </div>
</template>

<style scoped>
.warned { border-left: 4px solid var(--color-warning); padding-left: .5rem; }
.fuel-planner {
  padding: var(--space-4);
}
fieldset {
  display: grid;
  gap: var(--space-4);
  min-width: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-3);
}
.with-unit { display: grid; grid-template-columns: 1fr 7rem; gap: var(--space-2); }
/* The heading text wraps beside its toggle instead of pushing it to the next row. */
.help-head > :is(label, span:first-child) { max-width: calc(100% - 44px - .5rem); }
.plan-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}
input,
select {
  min-height: 44px;
  width: 100%;
  box-sizing: border-box;
  font: inherit;
  padding: var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
}
input:focus-visible,
select:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
dl {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: var(--space-2);
}
dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}
p {
  line-height: 1.5;
}
p[role='alert'] {
  padding: var(--space-3);
  background: var(--color-warning-bg);
  color: var(--color-text);
  border-left: 3px solid var(--color-warning);
}
@media (min-width: 768px) {
  fieldset {
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
