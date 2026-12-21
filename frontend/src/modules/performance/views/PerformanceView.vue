<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useWorkspaceStore } from '@/modules/sync/workspace.store'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import AnnotationPanel from '@/modules/annotations/AnnotationPanel.vue'
import ManualRunwayPanel from '@/modules/airport/components/ManualRunwayPanel.vue'
import CorrectionSourcePanel from '../components/CorrectionSourcePanel.vue'
import ManualWindComponentPanel from '../components/ManualWindComponentPanel.vue'
import type { WindComponentInput } from '@/core/logic/wind-components'
import PerformanceStepPanel from '../components/PerformanceStepPanel.vue'
import UnitPreferencesFieldset from '../components/UnitPreferencesFieldset.vue'
import PerformanceTableBounds from '../components/PerformanceTableBounds.vue'
import { usePerformanceStep } from '../composables/performance-step'
import { massSourceFromText } from '../services/poh-inspection'
import { numericInputCode } from '@/core/logic/input-validation-code'

const fleet = useFleetStore()
const workspaces = useWorkspaceStore()
/** The selected organization's fleet, else the local fleet. */
const profiles = computed(() => (workspaces.orgActive ? workspaces.orgProfiles : fleet.profiles))
const selectedId = ref('')
const mass = ref('')
const windInput = ref<WindComponentInput>({ runwayHeading: '', windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '', runwayReference: 'not-stated', windReference: 'not-stated', variation: '' })
const profile = computed(() => profiles.value.find((item) => item.id === selectedId.value) ?? null)
// The standalone lookup applies one entered mass to both groups; Flight Prep uses current masses.
const step = usePerformanceStep(() => {
  const source = massSourceFromText(mass.value, 'entered lookup mass')
  return {
    ready: fleet.fleetLoadState === 'READY',
    notReadyReason: 'Load the fleet successfully before computing.',
    profile: profile.value,
    category: null,
    takeoff: source,
    landing: source,
  }
}, () => mass.value.trim() && massSourceFromText(mass.value, '').status === 'unavailable'
  ? [{ field: 'performance.mass', code: numericInputCode(mass.value, true) }] : [], () => windInput.value)
onMounted(() => fleet.loadAll())
</script>

<template>
  <main class="performance-view">
    <header>
      <h1>Performance</h1>
      <p class="eyebrow">RAW POH TABLE DISTANCES</p>
      <p>Uncorrected table distances from your aircraft tables, with no flight approval.</p>
    </header>
    <section class="panel" aria-labelledby="aircraft-heading">
      <h2 id="aircraft-heading">Aircraft and source</h2>
      <p v-if="fleet.fleetLoadState === 'LOADING'" role="status">Loading fleet…</p>
      <div v-else-if="fleet.fleetLoadState === 'ERROR'" role="alert">
        Could not load fleet. {{ fleet.fleetLoadError }}
        <button type="button" @click="fleet.loadAll()">Retry</button>
      </div>
      <template v-else>
        <div class="help-row"><label for="performance-aircraft">Aircraft profile</label><InfoPopover term="performanceProfile" /></div>
        <select id="performance-aircraft" v-model="selectedId">
          <option value="">Select a profile</option>
          <option v-for="item in profiles" :key="item.id" :value="item.id">
            {{ item.registration }} — {{ item.model }} ({{ item.status }})
          </option>
        </select>
        <p v-if="!profiles.length">No aircraft profiles. Import your own sourced data in Fleet.</p>
      </template>
      <p><RouterLink to="/fleet">Import, review or verify profiles in Fleet.</RouterLink></p>
      <div v-if="profile" class="source-info">
        <p>{{ profile.manufacturer }} {{ profile.model }} · {{ profile.registration }} · {{ profile.status }}</p>
        <p>Snapshot ID: <code>{{ profile.id }}</code> · Schema version {{ profile.schemaVersion }}</p>
        <p v-if="profile.verification">User review: {{ profile.verification.verifiedBy }} on
          {{ profile.verification.verifiedOn }} · POH/AFM {{ profile.verification.pohRevision }}</p>
        <p v-else>No POH/AFM revision sign-off recorded.</p>
        <p>Verified records user review, not aviation certification or operational validation; check results
          against the aircraft's official POH/AFM.</p>
      </div>
      <template v-if="profile">
        <div class="help-row"><span>Range limits</span><InfoPopover term="tableRanges" /></div>
        <PerformanceTableBounds v-if="step.tables.value?.status === 'blocked'" :tables="step.tables.value" />
        <AdvancedSection v-else summary="Supported table ranges" :active="step.rangeAttention.value" stack>
          <PerformanceTableBounds :tables="step.tables.value" />
        </AdvancedSection>
      </template>
      <p v-if="profile?.status === 'draft'" role="status">Draft: explicitly review and verify in Fleet before computation.</p>
    </section>
    <section class="panel" aria-labelledby="lookup-heading">
      <h2 id="lookup-heading">Table lookup conditions</h2>
      <PerformanceStepPanel :step="step" :can-compute="!!profile && fleet.fleetLoadState === 'READY'">
        <template #masses>
          <div class="fields">
            <div class="help-field">
              <label>Mass (kg)<input id="performance-mass" v-model="mass" type="text" inputmode="decimal" /></label>
              <InfoPopover term="lookupMass" />
            </div>
          </div>
          <p>The entered mass is used for both takeoff and landing tables.</p>
        </template>
      </PerformanceStepPanel>
      <AnnotationPanel v-if="profile && fleet.fleetLoadState === 'READY'" :key="profile.id" :aircraft-id="profile.id" :warnings="step.annotationWarnings.value" performance />
    </section>
    <UnitPreferencesFieldset />
    <ManualRunwayPanel />
    <ManualWindComponentPanel v-model="windInput" />
    <CorrectionSourcePanel v-model:configuration="step.manualConfiguration.value" :profile="profile ?? undefined" :tables-complete="step.tables.value?.status === 'ready'"
      :ready="fleet.fleetLoadState === 'READY'" :inputs-revision="step.inputKey.value" />
  </main>
</template>

<style scoped>
.help-row { display: flex; align-items: center; flex-wrap: wrap; gap: .25rem; }
.help-field { display: flex; align-items: end; gap: .25rem; min-width: 0; }
.help-field input { min-width: 0; width: 100%; box-sizing: border-box; }
.help-field label { flex: 1; min-width: 0; }
.performance-view { max-width: 960px; margin: auto; padding: 1.25rem; display: grid; gap: 1.25rem; color: var(--color-text-primary); }
h1, h2 { margin: 0 0 .75rem; }
p { line-height: 1.6; }
.eyebrow { font-weight: 700; letter-spacing: .06em; }
.panel { padding: 1.25rem; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface-card); min-width: 0; }
.source-info { overflow-wrap: anywhere; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 1rem; }
label { display: grid; gap: .5rem; }
input, select, button { font: inherit; padding: .75rem; min-height: 44px; border-radius: 6px; border: 1px solid var(--color-border); background: var(--color-surface); color: inherit; }
select { width: 100%; margin-top: .5rem; }
button { cursor: pointer; font-weight: 600; }
[role="alert"] { padding: .75rem; border-left: 4px solid var(--color-warning, #ba7b24); }
a { display: inline-flex; align-items: center; min-height: 44px; max-width: 100%; color: var(--color-primary); text-decoration: underline; }
</style>
