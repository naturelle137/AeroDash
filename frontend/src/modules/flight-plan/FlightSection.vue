<script setup lang="ts">
import { computed } from 'vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import ManualRunwayPanel from '@/modules/airport/components/ManualRunwayPanel.vue'
import WeatherLink from '@/modules/performance/components/WeatherLink.vue'
import { hasManualRunwayDraftContent } from '@/core/logic/manual-runway'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { surfaceTypeLabel, conditionLabel } from '@/modules/performance/services/correction-source-messages'
import { useI18n } from '@/shared/i18n/translate'
import { aerodromeLabel, libraryKey, summarizeAerodrome } from './services/aerodrome-summary'
import { useFlightPlanStore, type Leg } from './stores/flight-plan.store'

const { t, n } = useI18n()
const plan = useFlightPlanStore()
const runways = useManualRunwayStore()
if (!runways.loaded) runways.load()
// Open while the form holds an entry that is not saved yet or an error; saved runways are read from the selectors above and stay out of the way.
const runwayActive = computed(() => !!runways.storageError || runways.recentError || (hasManualRunwayDraftContent(runways.draft) && !runways.current && !runways.enteringLeg))

const optionLabel = (record: ManualRunwayRecord) => `${aerodromeLabel(record)}${record.runway.airportName && record.runway.airportName !== record.runway.aerodrome ? ` (${record.runway.airportName})` : ''}`
/** Directions of one aerodrome (same identifier, elevation and variation) are offered together. */
const aerodromeOptions = computed(() => {
  const groups = new Map<string, { label: string; records: ManualRunwayRecord[] }>()
  for (const record of plan.library) {
    const { runway } = record
    const key = JSON.stringify([runway.aerodrome.toLowerCase(), runway.fieldElevation, runway.magneticVariation ?? null])
    const group = groups.get(key)
    if (group) group.records.push(record)
    else groups.set(key, { label: `${runway.aerodrome} · ${n(runway.fieldElevation.value)} ${runway.fieldElevation.unit}`, records: [record] })
  }
  return [...groups.values()]
})
const keyOf = (record: ManualRunwayRecord | null) => record ? libraryKey(record.runway) : ''
const recordFor = (key: string) => plan.library.find(record => libraryKey(record.runway) === key) ?? null

function onSelect(leg: Leg, event: Event): void {
  const record = recordFor((event.target as HTMLSelectElement).value)
  if (leg === 'departure') { if (record) plan.selectDeparture(record); return }
  if (leg === 'destination') plan.selectDestination(record)
  else plan.selectAlternate(record)
  if (record) runways.markUsed(record)
}

function onInUse(leg: Leg, event: Event): void {
  if (leg !== 'departure') plan.setRunwayInUse(leg, recordFor((event.target as HTMLSelectElement).value))
}

function onEntered(leg: 'destination' | 'alternate', record: ManualRunwayRecord): void {
  if (leg === 'destination') plan.selectDestination(record)
  else plan.selectAlternate(record)
}
function newRunway(leg: 'destination' | 'alternate'): void {
  if (!runways.startEntry(leg)) return
  const fold = document.querySelector<HTMLDetailsElement>('details.runway-fold')
  if (fold) { fold.open = true; fold.scrollIntoView?.({ block: 'start' }) }
}

const legs = computed(() => ([
  { leg: 'departure' as const, title: t('fpx.flight.departure'), record: plan.departure, required: true },
  ...(plan.local ? [] : [{ leg: 'destination' as const, title: t('fpx.flight.destination'), record: plan.destination, required: true }]),
  { leg: 'alternate' as const, title: t('fpx.flight.alternate'), record: plan.alternate, required: false },
]).map(item => {
  const weather = plan.weatherOf(item.leg)
  const fixed = item.leg === 'destination' ? plan.destinationFixed : item.leg === 'alternate' && plan.alternateFixed
  const directions = item.leg !== 'departure' && item.record ? plan.directionsOf(item.record) : []
  const shown = item.record ? (fixed || !directions.length ? [item.record] : directions) : []
  return {
    ...item,
    directions,
    inUse: fixed ? keyOf(item.record) : '',
    shown: shown.map(record => ({ record, summary: summarizeAerodrome(record, weather, { windReference: weather.effectiveWindReference }) })),
    missing: item.leg === 'destination' ? plan.destinationMissing : item.leg === 'alternate' ? plan.alternateMissing : false,
  }
}))
const declared = (record: ManualRunwayRecord) => {
  const { runway } = record
  const length = (value?: { value: number; unit: string }) => value ? `${n(value.value)} ${value.unit}` : t('fpx.flight.notDeclared')
  return t('fpx.flight.declared', {
    elevation: `${n(runway.fieldElevation.value)} ${runway.fieldElevation.unit}`,
    heading: runway.heading === undefined ? t('fpx.flight.notDeclared') : `${n(runway.heading)}°`,
    tora: length(runway.tora),
    toda: length(runway.toda),
    lda: length(runway.lda),
    surface: `${surfaceTypeLabel(runway.surface.type)}, ${conditionLabel(runway.surface.condition)}`,
  })
}
</script>

<template>
  <div class="flight-section">
    <p v-if="plan.storageNotice" role="alert">{{ plan.storageNotice }}</p>
    <label class="field">{{ t('fpx.flight.dateTime') }}
      <input id="flight-datetime" v-model="plan.dateTime" type="datetime-local" />
    </label>
    <label class="check"><input id="flight-local" v-model="plan.local" type="checkbox" /> {{ t('fpx.flight.local') }}</label>
    <div class="legs">
      <section v-for="item in legs" :key="item.leg" class="leg" :aria-label="item.title" :data-testid="`flight-leg-${item.leg}`">
        <h3>{{ item.title }}</h3>
        <label class="field">{{ t('fpx.flight.aerodromeRunway') }}
          <select :id="`flight-${item.leg}`" :value="keyOf(item.record)" :disabled="!plan.library.length" @change="onSelect(item.leg, $event)">
            <option value="">{{ item.required ? t('fpx.flight.selectSaved') : t('fpx.flight.noAlternate') }}</option>
            <optgroup v-for="group in aerodromeOptions" :key="keyOf(group.records[0]!)" :label="group.label">
              <option v-for="record in group.records" :key="keyOf(record)" :value="keyOf(record)">{{ optionLabel(record) }}</option>
            </optgroup>
          </select>
        </label>
        <p v-if="item.leg === 'departure' && !plan.library.length" class="hint" data-testid="flight-library-empty">{{ t('fpx.flight.libraryEmpty') }}</p>
        <button v-if="item.leg !== 'departure'" type="button" class="secondary" :data-testid="`flight-new-${item.leg}`" @click="newRunway(item.leg)">{{ t('fpx.flight.newRunway') }}</button>
        <p v-if="item.missing" role="alert">{{ t('fpx.flight.missing') }}</p>
        <label v-if="item.directions.length > 1" class="field">{{ t('fpx.flight.runwayInUse') }}
          <select :id="`flight-${item.leg}-in-use`" :value="item.inUse" @change="onInUse(item.leg, $event)">
            <option value="">{{ t('fpx.flight.allDirections') }}</option>
            <option v-for="record in item.directions" :key="keyOf(record)" :value="keyOf(record)">{{ t('fpx.flight.fixedDirection', { designator: record.runway.designator }) }}</option>
          </select>
        </label>
        <template v-for="direction in item.shown" :key="keyOf(direction.record)">
          <p class="declared">{{ declared(direction.record) }}</p>
          <dl class="derived" :aria-label="t('fpx.flight.conditionsAt', { label: direction.summary.label })">
            <div><dt>{{ t('fpx.flight.paAt', { label: direction.summary.label }) }}</dt><dd :class="{ missing: direction.summary.pressureAltitude.status === 'missing' }">{{ direction.summary.pressureAltitude.text }}</dd></div>
            <div><dt>{{ t('fpx.flight.windAt', { label: direction.summary.label }) }}</dt><dd :class="{ missing: direction.summary.wind.status === 'missing' }"><WeatherLink v-if="direction.summary.wind.status === 'missing' && direction.summary.wind.field === 'magnetic-variation'" target="manual-runway-variation" :runway="direction.record">{{ direction.summary.wind.text }}</WeatherLink><template v-else>{{ direction.summary.wind.text }}</template></dd></div>
          </dl>
        </template>
      </section>
    </div>
    <AdvancedSection v-if="runways.loaded" class="runway-fold" :summary="t('perf.manualRunway')" stack :active="runwayActive || !!runways.enteringLeg || !!runways.oppositeOf" :start-open="!plan.library.length">
      <ManualRunwayPanel compact @entered="onEntered" />
    </AdvancedSection>
    <p class="hint">{{ t('fpx.flight.hint') }}</p>
  </div>
</template>

<style scoped>
.flight-section { display: grid; gap: 1rem; min-width: 0; }
.legs { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 1rem; }
.leg { border: 1px solid var(--color-border); border-radius: 12px; padding: 1rem; display: grid; gap: .5rem; min-width: 0; align-content: start; }
h3 { margin: 0; }
p { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
.field { display: grid; gap: .25rem; }
.field select, .field input { min-height: 44px; max-width: 100%; box-sizing: border-box; }
.leg > button { min-height: 44px; justify-self: start; max-width: 100%; }
.check { display: flex; gap: .5rem; align-items: center; min-height: 44px; }
.check input { width: 44px; height: 44px; flex: none; margin: 0; }
.derived { display: grid; gap: .5rem; margin: 0; }
dt { font-weight: 600; }
dd { margin: 0; overflow-wrap: anywhere; }
.missing { padding-left: .5rem; border-left: 4px solid var(--color-warning, #ba7b24); }
.declared, .hint { color: var(--color-text-secondary, inherit); }
/* The fold already frames the form; a second border and padding would squeeze it on narrow screens. */
.runway-fold :deep(.manual-runway) { padding: 0; border: 0; }
[role="alert"] { padding: .75rem; border-left: 4px solid var(--color-warning, #ba7b24); }
@media (max-width: 767.98px) {
  .flight-section, .legs { gap: .5rem; }
  .leg { padding: .75rem; gap: .25rem; }
}
</style>
