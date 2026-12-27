<script setup lang="ts">
import { FUEL_VOLUME_LABELS, FUEL_VOLUME_UNITS, LENGTH_UNITS, isLengthUnit, type FuelVolumeUnit } from '@/core/logic/unit-preferences'
import { TEMPERATURE_UNITS, type TemperatureUnit } from '@/core/domain/units'
import { TRIP_DISTANCE_UNITS, TRIP_SPEED_UNITS, type TripDistanceUnit, type TripSpeedUnit } from '@/core/logic/trip-time'
import { WIND_SPEED_UNITS, type WindSpeedUnit } from '@/core/logic/wind-components'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { useLoadedUnitPreferences } from '@/modules/performance/stores/unit-preferences.store'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { useI18n } from '@/shared/i18n/translate'

const { t } = useI18n()
const units = useLoadedUnitPreferences()
const massBalance = useMassBalanceStore()

function chooseTemperature(event: Event): void {
  units.set('temperature', (event.target as HTMLSelectElement).value as TemperatureUnit)
}

function chooseWindSpeed(event: Event): void {
  units.set('windSpeed', (event.target as HTMLSelectElement).value as WindSpeedUnit)
}

function chooseFuelVolume(event: Event): void {
  units.set('fuelVolume', (event.target as HTMLSelectElement).value as FuelVolumeUnit)
}

function chooseTrip(field: 'tripDistance' | 'tripSpeed', event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (field === 'tripDistance') units.set(field, value as TripDistanceUnit)
  else units.set(field, value as TripSpeedUnit)
}

function choose(field: 'fieldElevation' | 'runwayDistance' | 'pressureAltitude', event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (isLengthUnit(value)) units.set(field, value)
}
</script>

<template>
  <fieldset class="unit-preferences" aria-describedby="unit-preferences-origin">
    <legend>{{ t('perf.units.legend') }}</legend>
    <div><InfoPopover term="unitPreferences" /></div>
    <dl>
      <div><dt>QNH</dt><dd>hPa</dd></div>
    </dl>
    <div class="fields">
      <div class="field">
        <label for="unit-pref-temperature">{{ t('perf.units.temperature') }}</label>
        <select id="unit-pref-temperature" :value="units.preferences.temperature" @change="chooseTemperature($event)">
          <option v-for="unit in TEMPERATURE_UNITS" :key="unit" :value="unit">{{ unit }}</option>
        </select>
      </div>
      <div class="field">
        <label for="unit-pref-wind-speed">{{ t('perf.units.wind') }}</label>
        <select id="unit-pref-wind-speed" :value="units.preferences.windSpeed" @change="chooseWindSpeed($event)">
          <option v-for="unit in WIND_SPEED_UNITS" :key="unit" :value="unit">{{ unit }}</option>
        </select>
      </div>
      <div class="field">
        <label for="unit-pref-fuel-volume">{{ t('perf.units.fuel') }}</label>
        <select id="unit-pref-fuel-volume" :value="units.preferences.fuelVolume" @change="chooseFuelVolume($event)">
          <option v-for="unit in FUEL_VOLUME_UNITS" :key="unit" :value="unit">{{ FUEL_VOLUME_LABELS[unit] }}</option>
        </select>
      </div>
      <div class="field">
        <label for="unit-pref-trip-distance">{{ t('perf.units.distance') }}</label>
        <select id="unit-pref-trip-distance" :value="units.preferences.tripDistance" @change="chooseTrip('tripDistance', $event)">
          <option v-for="unit in TRIP_DISTANCE_UNITS" :key="unit" :value="unit">{{ unit }}</option>
        </select>
      </div>
      <div class="field">
        <label for="unit-pref-trip-speed">{{ t('perf.units.groundSpeed') }}</label>
        <select id="unit-pref-trip-speed" :value="units.preferences.tripSpeed" @change="chooseTrip('tripSpeed', $event)">
          <option v-for="unit in TRIP_SPEED_UNITS" :key="unit" :value="unit">{{ unit }}</option>
        </select>
      </div>
      <div class="field">
        <label for="unit-pref-pressure-altitude">{{ t('perf.units.pressureAltitude') }}</label>
        <select id="unit-pref-pressure-altitude" :value="units.preferences.pressureAltitude" @change="choose('pressureAltitude', $event)">
          <option v-for="unit in LENGTH_UNITS" :key="unit" :value="unit">{{ unit }}</option>
        </select>
      </div>
      <div class="field">
        <label for="unit-pref-elevation">{{ t('perf.units.elevation') }}</label>
        <select id="unit-pref-elevation" :value="units.preferences.fieldElevation" @change="choose('fieldElevation', $event)">
          <option v-for="unit in LENGTH_UNITS" :key="unit" :value="unit">{{ unit }}</option>
        </select>
      </div>
      <div class="field">
        <label for="unit-pref-runway">{{ t('perf.units.runway') }}</label>
        <select id="unit-pref-runway" :value="units.preferences.runwayDistance" @change="choose('runwayDistance', $event)">
          <option v-for="unit in LENGTH_UNITS" :key="unit" :value="unit">{{ unit }}</option>
        </select>
      </div>
    </div>
    <p id="unit-preferences-origin">{{ massBalance.isDemoActive
      ? t('perf.units.demo')
      : units.origin === 'saved'
      ? t('perf.units.saved')
      : t('perf.units.default') }}</p>
    <p v-if="units.notice" role="alert">{{ t(units.notice) }}</p>
  </fieldset>
</template>

<style scoped>
.unit-preferences { border: 1px solid var(--color-border); border-radius: 8px; padding: 1rem; margin: 0; display: grid; gap: .5rem; min-width: 0; }
legend { font-weight: 700; padding: 0 .25rem; }
dl { display: flex; flex-wrap: wrap; gap: 1.5rem; margin: 0; }
dl div { display: flex; gap: .5rem; }
dt { font-weight: 600; }
dd { margin: 0; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 1rem; }
.field { display: grid; gap: .5rem; }
select { font: inherit; padding: .75rem; min-height: 44px; border-radius: 6px; border: 1px solid var(--color-border); background: var(--color-surface); color: inherit; }
p { margin: 0; line-height: 1.6; }
[role="alert"] { padding: .75rem; border-left: 4px solid var(--color-warning, #ba7b24); }
</style>
