<script setup lang="ts">
import { computed } from 'vue'
import { formatWhen } from '@/shared/i18n/date-text'
import { useI18n } from '@/shared/i18n/translate'
import type { PlannedTimes } from '../services/planned-times'
import { useFlightPlanStore } from '../stores/flight-plan.store'

const props = defineProps<{ times: PlannedTimes; tripMinutes: number | null }>()
const { t } = useI18n()
const plan = useFlightPlanStore()
/** The time on this device's clock with its UTC equivalent, which the reports use. */
function when(time: number): string {
  const local = new Date(time - new Date(time).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  return t('fpx.times.value', { local: formatWhen(local), utc: formatWhen(new Date(time).toISOString()) })
}
const arrivalLabel = computed(() => t(plan.local ? 'fpx.times.return' : 'fpx.times.arrival'))
const early = computed(() => props.tripMinutes === null && !!plan.arrivalTime && !!plan.dateTime && props.times.arrival === null)
</script>

<template>
  <div class="flight-times" data-testid="flight-times">
    <p><strong>{{ t('fpx.times.departure') }}</strong>{{ ' ' }}<template v-if="times.departure !== null">{{ when(times.departure) }}{{ ' · ' }}<a href="#flight-datetime">{{ t('fpx.times.change') }}</a></template><a v-else href="#flight-datetime">{{ t('fpx.times.enter') }}</a></p>
    <p v-if="tripMinutes !== null && times.arrival !== null"><strong>{{ arrivalLabel }}</strong>{{ ' ' }}{{ when(times.arrival) }}{{ ' · ' + t('fpx.times.fromTrip', { minutes: tripMinutes }) }}</p>
    <label v-else-if="tripMinutes === null">{{ t('fpx.times.entered', { label: arrivalLabel }) }}<input id="flight-arrival" v-model="plan.arrivalTime" type="datetime-local" /></label>
    <p v-if="early" role="alert">{{ t('fpx.times.early') }}</p>
  </div>
</template>

<style scoped>
.flight-times { display: grid; gap: .5rem; min-width: 0; }
p { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
a { display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; }
label { display: grid; gap: .25rem; }
input { min-height: 44px; max-width: 100%; box-sizing: border-box; justify-self: start; }
[role="alert"] { color: var(--color-warning-text); font-weight: 600; }
</style>
