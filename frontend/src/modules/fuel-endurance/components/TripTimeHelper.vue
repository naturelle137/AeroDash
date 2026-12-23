<script setup lang="ts">
import InfoPopover from '@/shared/components/InfoPopover.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import { TRIP_DISTANCE_UNITS, TRIP_SPEED_UNITS } from '@/core/logic/trip-time'
import type { TripTimeHelper } from '../services/use-trip-time-helper'
import { useI18n } from '@/shared/i18n/translate'

const { t } = useI18n()
const props = defineProps<{ helper: TripTimeHelper; idPrefix: string; durationLabel: string }>()
const { distance, distanceUnit, speed, speedUnit, minutes, apply } = props.helper
</script>

<template>
  <AdvancedSection :summary="t('fuel.trip.summary')" :active="!!(distance || speed)">
    <div class="trip-time-helper" role="group" :aria-label="t('fuel.trip.group')">
      <div class="helper-field">
        <div class="label-row"><label :for="`${idPrefix}-distance`">{{ t('fuel.trip.distance', { unit: distanceUnit }) }}</label><InfoPopover term="tripDistance" /></div>
        <div class="with-unit">
          <input :id="`${idPrefix}-distance`" v-model="distance" type="text" inputmode="decimal" />
          <select v-model="distanceUnit" :aria-label="t('fuel.trip.distanceUnit')">
            <option v-for="unit in TRIP_DISTANCE_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
      </div>
      <div class="helper-field">
        <div class="label-row"><label :for="`${idPrefix}-speed`">{{ t('fuel.trip.speed', { unit: speedUnit }) }}</label><InfoPopover term="tripGroundSpeed" /></div>
        <div class="with-unit">
          <input :id="`${idPrefix}-speed`" v-model="speed" type="text" inputmode="decimal" />
          <select v-model="speedUnit" :aria-label="t('fuel.trip.speedUnit')">
            <option v-for="unit in TRIP_SPEED_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
      </div>
      <p role="status" data-testid="trip-time-result">
        <template v-if="minutes !== null">{{ t('fuel.trip.result', { minutes }) }}</template>
        <template v-else>{{ t('fuel.trip.enter') }}</template>
      </p>
      <div class="apply-row">
        <button type="button" data-testid="trip-time-apply" :disabled="minutes === null" @click="apply">{{ t('fuel.trip.apply', { target: durationLabel }) }}</button>
        <InfoPopover term="tripTimeApply" />
      </div>
    </div>
  </AdvancedSection>
</template>

<style scoped>
.trip-time-helper { grid-column: 1 / -1; display: grid; gap: var(--space-3); min-width: 0; }
.helper-field { display: flex; flex-direction: column; gap: var(--space-2); min-width: 0; }
.label-row, .apply-row { display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--space-2); min-width: 0; }
.apply-row button { flex: 0 1 auto; }
.with-unit { display: grid; grid-template-columns: 1fr 7rem; gap: var(--space-2); }
p { margin: 0; line-height: 1.5; }
input, select, button {
  min-height: 44px; width: 100%; box-sizing: border-box; font: inherit; padding: var(--space-2);
  border: 1px solid var(--color-border); border-radius: var(--radius-md);
  background: var(--color-surface); color: var(--color-text);
}
button { cursor: pointer; }
button:disabled { cursor: not-allowed; opacity: .6; }
input:focus-visible, select:focus-visible, button:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
@media (min-width: 768px) { .trip-time-helper { grid-template-columns: 1fr 1fr; } .trip-time-helper > p, .trip-time-helper > .apply-row { grid-column: 1 / -1; } button { width: auto; justify-self: start; } }
</style>
