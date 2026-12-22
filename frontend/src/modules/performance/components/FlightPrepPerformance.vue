<script setup lang="ts">
import { computed } from 'vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import AnnotationPanel from '@/modules/annotations/AnnotationPanel.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import ManualRunwayPanel from '@/modules/airport/components/ManualRunwayPanel.vue'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { hasManualRunwayDraftContent } from '@/core/logic/manual-runway'
import CorrectionSourcePanel from './CorrectionSourcePanel.vue'
import ManualWindComponentPanel from './ManualWindComponentPanel.vue'
import PerformanceStepPanel from './PerformanceStepPanel.vue'
import PerformanceTableBounds from './PerformanceTableBounds.vue'
import UnitPreferencesFieldset from './UnitPreferencesFieldset.vue'
import type { PerformanceStep, PerformanceStepContext } from '../composables/performance-step'
import type { WindComponentInput } from '@/core/logic/wind-components'
import { massToDisplay } from '@/core/logic/mb-display-units'
import { useLoadedUnitPreferences } from '../stores/unit-preferences.store'
import { formatNumberUp } from '../services/performance-presentation'
import { useFlightPlanStore } from '@/modules/flight-plan/stores/flight-plan.store'
import { aerodromeLabel } from '@/modules/flight-plan/services/aerodrome-summary'
import { useI18n } from '@/shared/i18n/translate'

const { t } = useI18n()
const wind = defineModel<WindComponentInput>('wind', { required: true })
const props = defineProps<{ step: PerformanceStep; context: PerformanceStepContext; notesEnabled: boolean }>()
defineEmits<{ windCompared: [complete: boolean] }>()
const massUnit = useLoadedUnitPreferences()
const shownMass = (kg: number) => `${formatNumberUp(massToDisplay(kg, massUnit.preferences.resultMass))} ${massUnit.preferences.resultMass}`
const { tables, rangeAttention, inputKey, manualConfiguration } = props.step
// The takeoff reason already stands in the line above; the shared mass source keeps it for other readers.
const landingReason = computed(() => {
  const { takeoff, landing } = props.context
  if (landing.status === 'ready') return ''
  return takeoff.status === 'ready' ? landing.reason : landing.reason.replace(` ${takeoff.reason}`, '')
})
// Open while the form holds an entry, a saved declaration or an error so nothing feeding the runway comparison is hidden.
const runway = useManualRunwayStore()
if (!runway.loaded) runway.load()
const flightPlan = useFlightPlanStore()
// Landing is still calculated for the departure aerodrome; a flight with another destination says so.
const legNotes = computed(() => {
  const departure = flightPlan.departure
  if (!departure) return undefined
  const label = aerodromeLabel(departure)
  return {
    takeoff: t('perf.leg.departure', { label }),
    landing: flightPlan.local ? t('perf.leg.local', { label })
      : props.step.destinationLeg.value ? t('perf.leg.destination', { label: aerodromeLabel(props.step.destinationLeg.value.record) })
        : t('perf.leg.chooseDestination'),
  }
})
const runwayActive = computed(() => !!runway.saved || !!runway.storageError || runway.recentError || hasManualRunwayDraftContent(runway.draft))
</script>

<template>
  <div class="flight-prep-performance">
    <p v-if="!context.profile" role="status">{{ context.ready ? t('perf.selectAircraft') : context.notReadyReason }}</p>
    <template v-else>
      <p v-if="context.profile.status !== 'verified'" class="aircraft">{{ t('perf.draftProfile') }}</p>
      <PerformanceTableBounds v-if="tables?.status === 'blocked'" :tables="tables" />
      <AdvancedSection class="ranges-fold" :summary="t('perf.ranges.summary')" :active="rangeAttention" stack>
        <p><RouterLink to="/fleet">{{ t('perf.openFleet') }}</RouterLink></p>
        <PerformanceTableBounds v-if="tables?.status === 'ready'" :tables="tables" />
      </AdvancedSection>
    </template>
    <section class="panel" aria-labelledby="fp-performance-lookup">
      <h3 id="fp-performance-lookup">{{ t('perf.lookup.heading') }}</h3>
      <PerformanceStepPanel weather-on-page :leg-notes="legNotes" :step="step" :can-compute="context.ready && !!context.profile">
        <template #masses>
          <p>{{ t('perf.masses.used') }} <InfoPopover term="lookupMasses" /></p>
          <dl class="masses" :aria-label="t('perf.masses.used')">
            <div>
              <dt>{{ t('perf.masses.takeoff') }}</dt>
              <dd v-if="context.takeoff.status === 'ready'">{{ shownMass(context.takeoff.massKg) }} — {{ context.takeoff.origin }}</dd>
              <dd v-else class="unavailable">{{ t('perf.masses.unavailable', { reason: context.takeoff.reason }) }}</dd>
            </div>
            <div>
              <dt>{{ t('perf.masses.landing') }}</dt>
              <dd v-if="context.landing.status === 'ready'">{{ shownMass(context.landing.massKg) }} — {{ context.landing.origin }}</dd>
              <dd v-else class="unavailable">{{ t('perf.masses.unavailable', { reason: landingReason }) }}</dd>
            </div>
          </dl>
        </template>
      </PerformanceStepPanel>
      <AdvancedSection v-if="notesEnabled && context.profile && context.ready" :summary="t('perf.instructorNotes')">
        <AnnotationPanel v-if="notesEnabled && context.profile && context.ready" :key="context.profile.id" :aircraft-id="context.profile.id" :warnings="step.annotationWarnings.value" performance />
      </AdvancedSection>
    </section>
    <AdvancedSection class="runway-fold" :summary="t('perf.manualRunway')" stack :active="runwayActive">
      <ManualRunwayPanel compact />
    </AdvancedSection>
    <ManualWindComponentPanel v-model="wind" weather-on-page :aircraft-id="context.profile?.id" :wind-limits="context.profile?.windLimits" @compared="$emit('windCompared', $event)" />
    <AdvancedSection :summary="t('perf.unitsAndSources')" :active="!!manualConfiguration">
      <UnitPreferencesFieldset />
      <CorrectionSourcePanel v-model:configuration="manualConfiguration" :profile="context.profile ?? undefined" :tables-complete="tables?.status === 'ready'"
      :ready="context.ready" :inputs-revision="inputKey" />
    </AdvancedSection>
  </div>
</template>

<style scoped>
.flight-prep-performance { display: grid; gap: 1rem; min-width: 0; }
p { margin: 0; line-height: 1.6; overflow-wrap: anywhere; }
.aircraft { font-weight: 600; }
.panel { padding: 1rem; border: 1px solid var(--color-border); border-radius: 12px; min-width: 0; }
h3 { margin: 0 0 .75rem; }
.masses { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: .75rem; margin: 0; }
dt { font-weight: 600; }
dd { margin: .25rem 0 0; overflow-wrap: anywhere; }
.unavailable { padding-left: .5rem; border-left: 4px solid var(--color-warning, #ba7b24); }
/* The fold already frames the form; a second border and padding would squeeze it on narrow screens. */
.runway-fold :deep(.manual-runway) { padding: 0; border: 0; }
a { color: var(--color-primary); text-decoration: underline; display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; }
[role="alert"] { padding: .75rem; border-left: 4px solid var(--color-warning, #ba7b24); }
</style>
