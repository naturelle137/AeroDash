<script setup lang="ts">
import { ambiguousCommaMessage } from '../services/planning-decimal'
import FuelRangeLine from './FuelRangeLine.vue'
import TripTimeHelper from './TripTimeHelper.vue'
import UsualFuelNote from './UsualFuelNote.vue'
import SaveUsualFuel from './SaveUsualFuel.vue'
import InputHelp from '@/modules/performance/components/InputHelp.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import { infoTerm } from '@/shared/i18n/info-terms'
import { useI18n } from '@/shared/i18n/translate'
import { computed } from 'vue'
import { fuelText, localNumbers as dec } from '../services/fuel-text'
import DismissibleWarning from '@/shared/components/DismissibleWarning.vue'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { formatFuelConservativeNonZero } from '@/core/logic/display-rounding'
import { massToDisplay } from '@/core/logic/mb-display-units'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { FUEL_UNIT_LABELS, useFuelPlanning, type FuelPlanning } from '../services/use-fuel-planning'
import { useTripTimeHelper } from '../services/use-trip-time-helper'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { storeToRefs } from 'pinia'
const { t } = useI18n()
const units = Object.entries(FUEL_UNIT_LABELS) as [keyof typeof FUEL_UNIT_LABELS, string][]
const resultUnits = useLoadedUnitPreferences()
const store = useMassBalanceStore()
// Display only (REQ-SYS-051): rounded from the unrounded kg value in the selected unit.
const down = (kg: number) => `${formatFuelConservativeNonZero(massToDisplay(kg, resultUnits.preferences.resultMass))} ${resultUnits.preferences.resultMass}`
// The alternate's fuel entries belong to the flight plan, so they are saved with it; no alternate, no input.
const flightPlan = useFlightPlanStore()
const { alternateMinutes, alternateFuel } = storeToRefs(flightPlan)
const alternateHelper = useTripTimeHelper(alternateMinutes)
const props = defineProps<{ planning?: FuelPlanning; runwayFails?: boolean }>()
const planning = props.planning ?? useFuelPlanning()
const { method, directTripFuel, directTripFuelUnit, consumption, consumptionUnit, density, volumeUnavailableReason, trip, tripHelper, reserve, reserveKind, reserveUnit, extra, extraKind, extraUnit, taxi, taxiUnit, needsConsumption, sequence, sequences, fuel, plan, arrival, arrivalCg, pathAssessment, volumeText, presentation, fromAircraft } = planning
// A different aircraft or shortfall is a changed warning, so it reappears after dismissal.
const shortfallKey = () => `${store.aircraft?.id} ${presentation.value.rows.find(row => row.label === 'Fuel shortfall')?.value}`
const warnings = computed(() => presentation.value.warnings)
const hasResults = computed(() => fuel.value.ok && (!!plan.value || (method.value === 'direct' && !!arrival.value?.ok)))
const volumeBlocked = (unit: string) => (unit === 'L' || unit === 'USG') && !density.value?.ok
</script>

<template>
  <div class="fuel-planner">

    <p v-if="!fuel.ok" role="status">{{ fuelText(fuel.reason) }}</p>
    <fieldset :disabled="!fuel.ok" aria-labelledby="fe-plan-legend">
      <legend class="help-head"><span id="fe-plan-legend">{{ t('fuel.plan') }}</span>
        <InfoPopover term="fuelPlan" />
      </legend>
      <div class="plan-field">
        <div class="help-head">
          <label for="fe-method">{{ t('fuel.method') }}</label>
          <InputHelp :label="infoTerm('fuelPlanning').label">
            <ul>
              <li v-for="line in infoTerm(method === 'duration' ? 'fuelPlanning' : 'fuelPlanningDirect').explanation.split('\n')" :key="line">{{ line }}</li>
            </ul>
          </InputHelp>
        </div>
        <select id="fe-method" v-model="method">
          <option value="" disabled>{{ t('fuel.method.choose') }}</option>
          <option value="duration">{{ t('fuel.method.duration') }}</option>
          <option value="direct">{{ t('fuel.method.direct') }}</option>
        </select>
        <UsualFuelNote :source="fromAircraft.method" />
      </div>
      <!-- The conversion behind every mass-to-volume figure on this step, stated beside the inputs it applies to. -->
      <p v-if="fuel.ok && method && density?.ok" class="density-used" data-testid="fuel-density-used">{{ t('fuel.densityUsed') }} {{ dec(String(density.densityKgPerL)) }} {{ "kg/L" }} {{ density.fuelType }}</p>
      <div v-if="sequences.length" class="plan-field">
        <label for="fe-sequence">{{ t('fuel.sequence') }}</label> <InfoPopover term="burnSequence" />
        <select id="fe-sequence" v-model="sequence">
          <option value="" disabled>{{ t('fuel.sequence.choose') }}</option>
          <option v-for="name in sequences" :key="name" :value="name">{{ name }}</option>
        </select>
      </div>
      <div v-if="method === 'direct'" class="plan-field">
        <div class="help-head">
          <label for="fe-direct-trip">{{ t('fuel.tripFuelLabel', { unit: FUEL_UNIT_LABELS[directTripFuelUnit] }) }}</label>
          <InfoPopover term="tripFuel" />
        </div>
        <div class="with-unit">
          <input id="fe-direct-trip" v-model="directTripFuel" type="text" inputmode="decimal" />
          <select v-model="directTripFuelUnit" :aria-label="t('fuel.tripFuelUnit')" @change="alternateFuel = ''">
            <option v-for="[unit, label] in units" :key="unit" :value="unit" :disabled="(unit === 'L' || unit === 'USG') && !density?.ok">{{ label }}</option>
          </select>
        </div>
      </div>
      <div v-if="method === 'direct' && flightPlan.alternate" class="plan-field">
        <div class="help-head">
          <label for="fe-alternate-fuel">{{ t('fuel.alternateFuel', { unit: FUEL_UNIT_LABELS[directTripFuelUnit] }) }}</label>
          <InfoPopover term="alternateFuel" />
        </div>
        <input id="fe-alternate-fuel" v-model="alternateFuel" type="text" inputmode="decimal" @input="flightPlan.alternateFuelUnit = directTripFuelUnit" />
      </div>
      <div v-if="method === 'direct'" class="plan-field">
        <label for="fe-reserve-kind">{{ t('fuel.reserveKind') }}</label>
        <select id="fe-reserve-kind" v-model="reserveKind">
          <option value="fuel">{{ t('fuel.amount.fuel') }}</option>
          <option value="time">{{ t('fuel.amount.time') }}</option>
        </select>
      </div>
      <div v-if="method === 'direct'" class="plan-field">
        <div class="help-head">
          <label for="fe-reserve">{{ reserveKind === 'time' ? t('fuel.reserveDuration') : t('fuel.reserveFuel', { unit: FUEL_UNIT_LABELS[reserveUnit] }) }}</label>
          <InfoPopover :term="reserveKind === 'time' ? 'reserveDuration' : 'reserveFuel'" />
        </div>
        <input v-if="reserveKind === 'time'" id="fe-reserve" v-model="reserve" type="text" inputmode="decimal" />
        <div v-else class="with-unit">
          <input id="fe-reserve" v-model="reserve" type="text" inputmode="decimal" />
          <select v-model="reserveUnit" :aria-label="t('fuel.reserveUnit')">
            <option v-for="[unit, label] in units" :key="unit" :value="unit" :disabled="volumeBlocked(unit)">{{ label }}</option>
          </select>
        </div>
        <UsualFuelNote :source="fromAircraft.reserve" />
      </div>
      <div v-if="needsConsumption" class="plan-field">
        <div class="help-head">
          <label for="fe-consumption">{{ t('fuel.consumptionLabel', { unit: `${FUEL_UNIT_LABELS[consumptionUnit]}/h` }) }}</label>
          <InfoPopover term="consumption" />
        </div>
        <div class="with-unit">
          <input id="fe-consumption" v-model="consumption" type="text" inputmode="decimal" />
          <select v-model="consumptionUnit" :aria-label="t('fuel.consumptionUnit')">
            <option v-for="[unit, label] in units" :key="unit" :value="unit" :disabled="volumeBlocked(unit)">{{ `${label}/h` }}</option>
          </select>
        </div>
        <UsualFuelNote :source="fromAircraft.consumption" />
      </div>
      <template v-if="method === 'duration'">
        <div class="plan-field">
          <div class="help-head">
            <label for="fe-trip">{{ t('fuel.flightDuration') }}</label>
            <InfoPopover term="flightDuration" />
          </div>
          <input id="fe-trip" v-model="trip" type="text" inputmode="decimal" />
        </div>
        <div class="plan-field">
          <div class="help-head">
            <label for="fe-reserve">{{ t('fuel.reserveDuration') }}</label>
            <InfoPopover term="reserveDuration" />
          </div>
          <input id="fe-reserve" v-model="reserve" type="text" inputmode="decimal" />
          <UsualFuelNote :source="fromAircraft.reserve" />
        </div>
        <div v-if="flightPlan.alternate" class="plan-field">
          <div class="help-head">
            <label for="fe-alternate-time">{{ t('fuel.alternateTime') }}</label>
            <InfoPopover term="alternateTime" />
          </div>
          <input id="fe-alternate-time" v-model="alternateMinutes" type="text" inputmode="decimal" data-testid="fe-alternate-time" />
        </div>
      </template>
      <!-- The answer follows the required inputs; the optional distance helpers come after it. -->
      <div v-if="$slots.answer" class="plan-answer"><slot name="answer" /></div>
      <FuelRangeLine class="plan-answer" :planning="planning" :runway-fails="props.runwayFails" />
      <div
        v-if="hasResults"
        class="plan-answer"
        role="region"
        :aria-label="t('fuel.results')"
        aria-live="polite"
      >
        <p v-if="arrival?.ok" class="help-head" data-testid="arrival-fuel">
          <span>{{ t('fuel.row.remainingOnArrival') }} <strong>{{ dec(down(arrival.remainingFuelKg)) }}{{ dec(volumeText(arrival.remainingFuelKg, 'down')) }}</strong></span>
          <InfoPopover term="arrivalEstimate" />
        </p>
        <p v-else-if="arrival" role="status">{{ t('fuel.arrivalUnavailable', { reason: fuelText(arrival.reason) }) }}</p>
        <p v-if="arrivalCg && !arrivalCg.ok" role="status">
          {{ t('fuel.arrivalCgUnavailable', { reason: fuelText(arrivalCg.reason) }) }}
        </p>
        <p v-else-if="arrivalCg?.ok && pathAssessment !== 'Inside envelope'" role="alert" data-testid="trip-path">{{ t('fuel.burnPath', { path: fuelText(pathAssessment).replace(/\.$/, '') }) }}</p>
        <template v-for="warning in warnings" :key="warning">
          <DismissibleWarning v-if="warning.startsWith('WARN-FE-001')" :key="shortfallKey()" :message="fuelText(warning)" :dismiss-label="t('fuel.dismissShortfall')" />
          <p v-else role="alert">{{ fuelText(warning) }}</p>
        </template>
      </div>
      <template v-if="method === 'duration'">
        <TripTimeHelper :helper="tripHelper" id-prefix="fe-helper" :duration-label="t('fuel.flightDurationTarget')" />
        <TripTimeHelper v-if="flightPlan.alternate" :helper="alternateHelper" id-prefix="fe-alternate-helper" :duration-label="t('fuel.alternateTimeLabel')" />
      </template>
      <AdvancedSection v-if="method" :summary="t('fuel.extra.summary')" :active="!!taxi || !!extra" contained>
        <div class="plan-field">
          <div class="help-head">
            <label for="fe-taxi">{{ t('fuel.taxiFuel', { unit: FUEL_UNIT_LABELS[taxiUnit] }) }}</label>
            <InfoPopover term="taxiFuel" />
          </div>
          <div class="with-unit">
            <input id="fe-taxi" v-model="taxi" type="text" inputmode="decimal" />
            <select v-model="taxiUnit" :aria-label="t('fuel.taxiUnit')">
              <option v-for="[unit, label] in units" :key="unit" :value="unit" :disabled="volumeBlocked(unit)">{{ label }}</option>
            </select>
          </div>
          <UsualFuelNote :source="fromAircraft.taxi" />
        </div>
        <div class="plan-field">
          <label for="fe-extra-kind">{{ t('fuel.extraKind') }}</label>
          <select id="fe-extra-kind" v-model="extraKind">
            <option value="fuel">{{ t('fuel.amount.fuel') }}</option>
            <option value="time">{{ t('fuel.amount.time') }}</option>
          </select>
        </div>
        <div class="plan-field">
          <div class="help-head">
            <label for="fe-extra">{{ extraKind === 'time' ? t('fuel.extraTime') : t('fuel.extraFuel', { unit: FUEL_UNIT_LABELS[extraUnit] }) }}</label>
            <InfoPopover term="extraFuel" />
          </div>
          <input v-if="extraKind === 'time'" id="fe-extra" v-model="extra" type="text" inputmode="decimal" />
          <div v-else class="with-unit">
            <input id="fe-extra" v-model="extra" type="text" inputmode="decimal" />
            <select v-model="extraUnit" :aria-label="t('fuel.extraUnit')">
              <option v-for="[unit, label] in units" :key="unit" :value="unit" :disabled="volumeBlocked(unit)">{{ label }}</option>
            </select>
          </div>
        </div>
        <SaveUsualFuel :planning="planning" />
      </AdvancedSection>
    </fieldset>
    <p v-if="fuel.ok && method && volumeUnavailableReason" role="status" data-testid="fuel-volume-unavailable">{{ fuelText(volumeUnavailableReason) }}</p>
    <!-- A reserve or extra can be ambiguous while the arrival estimate stands, so this is not tied to the results. -->
    <p v-if="fuel.ok && presentation.reason === ambiguousCommaMessage" role="status">{{ fuelText(presentation.reason) }}</p>
    <template v-else-if="!hasResults">
    <p v-if="fuel.ok && arrival && !arrival.ok" role="status">
      {{ t('fuel.arrivalUnavailable', { reason: fuelText(arrival.reason) }) }}
    </p>
    <p v-else-if="fuel.ok && !method" role="status">
      {{ t('fuel.chooseMethod') }}
    </p>
    <p v-else-if="fuel.ok" role="status">
      {{ t(method === 'direct' ? 'fuel.enterTripFuel' : 'fuel.enterDuration') }}
    </p>
    </template>
  </div>
</template>

<style scoped>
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
.density-used { grid-column: 1 / -1; margin: 0; font-size: .875rem; color: var(--color-text-secondary, #666); }
.plan-answer { grid-column: 1 / -1; min-width: 0; }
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

@media (max-width: 600px) {
  .fuel-planner { padding: var(--space-2) 0; }
  fieldset { gap: var(--space-2); }
  .plan-field { gap: var(--space-1); }
  [data-testid='arrival-fuel'] { margin: 0; }
  .help-head :deep(button) { margin-block: 0; }
  fieldset :deep(.advanced-section) { padding-block: 0; }
}
</style>
