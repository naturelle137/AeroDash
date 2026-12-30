<script setup lang="ts">
import { computed, onScopeDispose, watch } from 'vue'
import DismissibleWarning from '@/shared/components/DismissibleWarning.vue'
import type { AircraftProfileWindLimit } from '@/core/adapters/aircraft.schema'
import type { Notification } from '@/core/domain/notification.schema'
import { assessLegWindLimits, WIND_LIMITS_NOT_CHECKED_NOTE, type LegWind } from '@/core/logic/wind-limits'
import { useI18n } from '@/shared/i18n/translate'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useLoadedUnitPreferences } from '../stores/unit-preferences.store'
import { keyedCoreText, localizeCoreText } from '../services/core-text'

const { t } = useI18n()
const units = useLoadedUnitPreferences()
const props = defineProps<{ legs: readonly LegWind[]; aircraftId?: string; windLimits?: AircraftProfileWindLimit[] }>()
const assessed = computed(() => props.legs.map(leg => ({
  leg, ...assessLegWindLimits(leg, props.windLimits, units.preferences.windSpeed === 'kt' ? undefined : units.preferences.windSpeed),
})).filter(item => item.notifications.length || item.notChecked))
const legTitle = (leg: LegWind) => t(leg.role === 'destination' ? 'perf.wind.legDestination' : 'perf.wind.legAlternate', { place: leg.place }).trim()
const shared = useNotificationsStore()
watch(assessed, list => shared.replace('windLegs', list.flatMap(item => item.notifications).map(({ id, severity, message }) => ({
  id, severity: severity as Notification['severity'], message, ...keyedCoreText(message), context: 'Wind.Limits', persistent: false, dismissible: true,
}))), { immediate: true, flush: 'sync' })
onScopeDispose(() => shared.clear('windLegs'))
// A dismissed warning returns for another aircraft, another limit text or another wind on that leg.
const warningKey = (leg: LegWind, message: string) => JSON.stringify([props.aircraftId, message, leg.input])
</script>

<template>
  <section v-if="assessed.length" class="leg-wind-limits" :aria-label="t('perf.wind.legLimits')">
    <div v-for="{ leg, notifications, notChecked } in assessed" :key="leg.role" class="leg" :data-leg="leg.role">
      <h3>{{ legTitle(leg) }}</h3>
      <p v-if="notChecked" data-advisory="wind-limits-not-checked"><strong>{{ t('perf.wind.limitsNotChecked') }}</strong> {{ localizeCoreText(notChecked).replace(/\.$/, '') }}. {{ localizeCoreText(WIND_LIMITS_NOT_CHECKED_NOTE) }}</p>
      <template v-for="note in notifications" :key="warningKey(leg, note.message)">
        <p v-if="note.severity === 'CRITICAL'" role="alert" class="critical banner--critical banner--flashing">{{ note.severity }} {{ note.id }}: {{ localizeCoreText(note.message) }}</p>
        <DismissibleWarning v-else data-warning="WARN-WX-001" :message="`${note.id}: ${localizeCoreText(note.message)}`"
          :dismiss-label="t('perf.wind.dismiss', { component: localizeCoreText(note.component === 'MaxTotalWind' ? 'Total wind' : note.component.slice(3)), provenance: `${localizeCoreText(note.provenance)}, ${legTitle(leg)}` })" />
      </template>
    </div>
  </section>
</template>

<style scoped>
.leg-wind-limits { display: grid; gap: 1rem; min-width: 0; }
.leg { display: grid; gap: .5rem; min-width: 0; }
h3, p { margin: 0; line-height: 1.6; overflow-wrap: anywhere; }
.critical { color: var(--color-critical, #b91c1c); font-weight: 700; padding: .75rem; }
</style>
