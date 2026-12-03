<script setup lang="ts">
import { ambiguousCommaMessage } from '../services/planning-decimal'
import TripTimeHelper from './TripTimeHelper.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import DismissibleWarning from '@/shared/components/DismissibleWarning.vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { formatFuelConservativeNonZero, formatMassConservativeNonZero } from '@/core/logic/display-rounding'
import { FUEL_VOLUME_LABELS, FUEL_VOLUME_UNITS, formatFuelVolume, type FuelVolumeUnit } from '@/core/logic/unit-preferences'
import { massToDisplay } from '@/core/logic/mb-display-units'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { FUEL_UNIT_LABELS, useFuelPlanning, type FuelPlanning } from '../services/use-fuel-planning'
const units = Object.entries(FUEL_UNIT_LABELS) as [keyof typeof FUEL_UNIT_LABELS, string][]
const resultUnits = useLoadedUnitPreferences()
const store = useMassBalanceStore()
// Display only (REQ-SYS-051): rounded from the unrounded kg value in the selected unit.
const up = (kg: number) => `${formatMassConservativeNonZero(massToDisplay(kg, resultUnits.preferences.resultMass))} ${resultUnits.preferences.resultMass}`
const down = (kg: number) => `${formatFuelConservativeNonZero(massToDisplay(kg, resultUnits.preferences.resultMass))} ${resultUnits.preferences.resultMass}`
const props = defineProps<{ planning?: FuelPlanning }>()
const { method, directTripFuel, directTripFuelUnit, consumption, consumptionUnit, density, volumeUnavailableReason, trip, tripHelper, reserve, sequence, sequences, fuel, plan, arrival, arrivalCg, pathAssessment, arrivalCgDisplay, presentation } = props.planning ?? useFuelPlanning()
// A different aircraft or shortfall is a changed warning, so it reappears after dismissal.
const shortfallKey = () => `${store.aircraft?.id} ${presentation.value.rows.find(row => row.label === 'Fuel shortfall')?.value}`
function chooseVolume(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  resultUnits.set('fuelVolume', (FUEL_VOLUME_UNITS as readonly string[]).includes(value) ? value as FuelVolumeUnit : undefined)
}
// Volume is shown only with the selected unit and a valid uniform density; mass stays the basis.
function volume(kg: number, round: 'down' | 'up'): string {
  const unit = resultUnits.preferences.fuelVolume
  return unit && density.value?.ok ? ` (${formatFuelVolume(kg, density.value.densityKgPerL, unit, round)})` : ''
}
function rowVolume(label: string): string {
  if (!plan.value) return ''
  switch (label) {
    case 'Trip fuel': return volume(plan.value.tripFuelKg, 'up')
    case 'Required reserve fuel': return volume(plan.value.reserveFuelKg, 'up')
    case 'Fuel shortfall': return volume(-plan.value.marginKg, 'up')
    case 'Remaining after trip + reserve': return volume(plan.value.marginKg, 'down')
    default: return ''
  }
}
</script>

<template>
  <div class="fuel-planner">

    <p v-if="fuel.ok" data-testid="usable-fuel">
      Usable fuel <InfoPopover term="usableFuel" />: {{ formatFuelConservativeNonZero(fuel.usableFuelKg) }} kg{{ volume(fuel.usableFuelKg, 'down') }}. Excluded unusable fuel:
      {{ formatMassConservativeNonZero(fuel.excludedUnusableKg) }} kg.
    </p>
    <p v-else role="status">{{ fuel.reason }}</p>
    <p role="status" data-testid="trip-path">Trip burn path: {{ pathAssessment.replace(/\.$/, '') }}. Based on the selected burn sequence and entered tank geometry; verify against the aircraft POH/AFM. This does not determine operational or landing suitability.</p>
    <div v-if="fuel.ok" class="plan-field">
      <label for="fe-volume-display">Show fuel volumes in</label>
      <select id="fe-volume-display" :value="resultUnits.preferences.fuelVolume ?? ''" @change="chooseVolume($event)">
        <option value="">Mass only</option>
        <option v-for="unit in FUEL_VOLUME_UNITS" :key="unit" :value="unit">{{ FUEL_VOLUME_LABELS[unit] }}</option>
      </select>
    </div>
    <fieldset :disabled="!fuel.ok">
      <legend>Manual fuel plan</legend>
      <InfoPopover term="fuelPlan" />
      <div class="plan-field">
        <label for="fe-method">Planning method</label>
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
        <label for="fe-direct-trip">Trip Fuel ({{ FUEL_UNIT_LABELS[directTripFuelUnit] }})</label> <InfoPopover term="tripFuel" />
        <div class="with-unit">
          <input id="fe-direct-trip" v-model="directTripFuel" type="text" inputmode="decimal" />
          <select v-model="directTripFuelUnit" aria-label="Trip Fuel unit">
            <option v-for="[unit, label] in units" :key="unit" :value="unit" :disabled="(unit === 'L' || unit === 'USG') && !density?.ok">{{ label }}</option>
          </select>
        </div>
      </div>
      <template v-if="method === 'duration'">
        <div class="plan-field">
          <label for="fe-consumption">Planned average consumption ({{ FUEL_UNIT_LABELS[consumptionUnit] }}/h)</label> <InfoPopover term="consumption" />
          <div class="with-unit">
            <input id="fe-consumption" v-model="consumption" type="text" inputmode="decimal" />
            <select v-model="consumptionUnit" aria-label="Planned average consumption unit">
              <option v-for="[unit, label] in units" :key="unit" :value="unit" :disabled="(unit === 'L' || unit === 'USG') && !density?.ok">{{ label }}/h</option>
            </select>
          </div>
        </div>
        <div class="plan-field">
          <label for="fe-trip">Planned flight duration (min)</label> <InfoPopover term="flightDuration" />
          <input id="fe-trip" v-model="trip" type="text" inputmode="decimal" />
        </div>
        <TripTimeHelper :helper="tripHelper" id-prefix="fe-helper" duration-label="planned flight duration" />
        <div class="plan-field">
          <label for="fe-reserve">Reserve duration (min)</label> <InfoPopover term="reserveDuration" />
          <input id="fe-reserve" v-model="reserve" type="text" inputmode="decimal" />
        </div>
      </template>
    </fieldset>
    <p v-if="fuel.ok && method && density?.ok" data-testid="fuel-density-used">Volume entries use {{ density.densityKgPerL }} kg/L ({{ density.fuelType }}).</p>
    <p v-else-if="fuel.ok && method && volumeUnavailableReason" role="status" data-testid="fuel-volume-unavailable">{{ volumeUnavailableReason }}</p>
    <p v-if="method === 'duration'">
      User-supplied consumption is assumed constant. Choose your own reserve; no regulatory minimum
      is supplied.
    </p>
    <p v-else>
      Enter the fuel mass expected to be burned during the trip. No duration, consumption or reserve
      budget is calculated.
    </p>
    <p>Inputs are saved locally per aircraft. Review restored inputs and results.</p>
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
          <dd :class="{ warned: row.warnings?.length }">{{ row.value }}{{ rowVolume(row.label) }}<p v-for="warning in row.warnings" :key="warning">{{ warning }}</p></dd>
        </template>
      </dl>
      <section v-if="arrival?.ok" aria-label="Estimated trip arrival" aria-live="polite">
        <h3>Estimated trip arrival <InfoPopover term="arrivalEstimate" /></h3>
        <dl>
          <dt>Takeoff mass</dt>
          <dd>{{ up(arrival.takeoffMassKg) }}</dd>
          <dt>Trip fuel burned</dt>
          <dd>{{ up(arrival.tripFuelKg) }}</dd>
          <dt>Estimated arrival mass</dt>
          <dd>{{ up(arrival.arrivalMassKg) }}</dd>
          <dt>Usable fuel remaining on arrival</dt>
          <dd>{{ down(arrival.remainingFuelKg) }}{{ volume(arrival.remainingFuelKg, 'down') }}</dd>
          <template v-if="arrivalCg?.ok">
            <dt>Estimated arrival CG</dt>
            <dd data-testid="arrival-cg">{{ arrivalCgDisplay(arrivalCg.arrivalCgM).value }} {{ arrivalCgDisplay(arrivalCg.arrivalCgM).unit }}</dd>
          </template>
        </dl>
        <p v-if="arrivalCg && !arrivalCg.ok" role="status">
          Estimated arrival CG unavailable: {{ arrivalCg.reason }}
        </p>
        <p>
          Arrival CG supports fixed-arm tanks and lookup tanks; multiple tanks require an
          explicit complete named burn sequence. A lookup table is supported only for tanks with
          no fixed arm and a strictly ascending table from zero quantity and zero moment that
          covers the current load.
          Empty available tanks count too.
        </p>
      </section>
      <p v-else-if="arrival" role="status">Arrival estimate unavailable: {{ arrival.reason }}</p>
      <p v-if="plan">
        Endurance = usable kg ÷ kg/h × 60. Required fuel = (trip min + reserve min) ÷ 60 × kg/h.
        Margin = usable − required kg.
      </p>
      <template v-for="warning in presentation.warnings" :key="warning">
        <DismissibleWarning v-if="warning.startsWith('WARN-FE-001')" :key="shortfallKey()" :message="warning" dismiss-label="Dismiss fuel shortfall warning" />
        <p v-else role="alert">{{ warning }}</p>
      </template>
      <p>
        Arithmetic planning aid only. Verify against your aircraft POH/AFM. This does not assess
        operational or landing suitability. Estimated
        arrival mass = validated M&amp;B takeoff mass − trip fuel burned. Reserve remains on board;
        fuel remaining on arrival differs from the budget margin after trip + reserve. The separate
        M&amp;B landing point assumes all usable fuel is burned. Estimated trip arrival CG subtracts
        the burned fuel moment from the current M&amp;B takeoff moment; for a lookup table this is
        the table moment at the takeoff load minus the table moment at the remaining load. It is
        separate from that all-usable-burned point.
      </p>
    </div>
    <p v-else-if="fuel.ok && presentation.reason === ambiguousCommaMessage" role="status">{{ presentation.reason }}</p>
    <p v-else-if="fuel.ok && arrival && !arrival.ok" role="status">
      Arrival estimate unavailable: {{ arrival.reason }}
    </p>
    <p v-else-if="fuel.ok && !method" role="status">
      Choose a planning method to configure the plan.
    </p>
    <p v-else-if="fuel.ok" role="status">
      Enter finite positive consumption and explicit nonnegative trip and reserve durations. Blank
      fields are unconfigured.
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
