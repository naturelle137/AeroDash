<script setup lang="ts">
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import { TRIP_DISTANCE_UNITS, TRIP_SPEED_UNITS } from '@/core/logic/trip-time'
import type { TripTimeHelper } from '../services/use-trip-time-helper'

const props = defineProps<{ helper: TripTimeHelper; idPrefix: string; durationLabel: string }>()
const { distance, distanceUnit, speed, speedUnit, minutes, apply } = props.helper
</script>

<template>
  <AdvancedSection summary="Trip time from distance (optional)" :active="!!(distance || speed)">
    <div class="trip-time-helper" role="group" aria-label="Trip time from distance and ground speed">
      <div class="helper-field">
        <label :for="`${idPrefix}-distance`">Trip distance ({{ distanceUnit }})</label>
        <div class="with-unit">
          <input :id="`${idPrefix}-distance`" v-model="distance" type="text" inputmode="decimal" />
          <select v-model="distanceUnit" aria-label="Trip distance unit">
            <option v-for="unit in TRIP_DISTANCE_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
      </div>
      <div class="helper-field">
        <label :for="`${idPrefix}-speed`">Planned ground speed ({{ speedUnit }})</label>
        <div class="with-unit">
          <input :id="`${idPrefix}-speed`" v-model="speed" type="text" inputmode="decimal" />
          <select v-model="speedUnit" aria-label="Planned ground speed unit">
            <option v-for="unit in TRIP_SPEED_UNITS" :key="unit" :value="unit">{{ unit }}</option>
          </select>
        </div>
      </div>
      <p role="status" data-testid="trip-time-result">
        <template v-if="minutes !== null">Trip time: {{ minutes }} min (rounded up to the next whole minute)</template>
        <template v-else>Enter distance ≥ 0 and ground speed &gt; 0 to see the trip time. Blank fields are unconfigured.</template>
      </p>
      <button type="button" data-testid="trip-time-apply" :disabled="minutes === null" @click="apply">Apply trip time to {{ durationLabel }}</button>
    </div>
  </AdvancedSection>
</template>

<style scoped>
.trip-time-helper { grid-column: 1 / -1; display: grid; gap: var(--space-3); min-width: 0; }
.helper-field { display: flex; flex-direction: column; gap: var(--space-2); min-width: 0; }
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
@media (min-width: 768px) { .trip-time-helper { grid-template-columns: 1fr 1fr; } .trip-time-helper > p, .trip-time-helper > button { grid-column: 1 / -1; } button { width: auto; justify-self: start; } }
</style>
