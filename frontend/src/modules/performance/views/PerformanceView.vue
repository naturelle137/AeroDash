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
import { useI18n } from '@/shared/i18n/translate'

const { t } = useI18n()
const fleet = useFleetStore()
const workspaces = useWorkspaceStore()
/** The selected organization's fleet, else the local fleet. */
const profiles = computed(() => (workspaces.orgActive ? workspaces.orgProfiles : fleet.profiles))
const selectedId = ref('')
const mass = ref('')
const windInput = ref<WindComponentInput>({ runwayHeading: '', windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '', runwayReference: 'not-stated', windReference: 'not-stated', variation: '' })
const statusText = (status: string) => (status === 'draft' || status === 'verified' ? t(status === 'draft' ? 'perf.status.draft' : 'perf.status.verified') : status)
const profile = computed(() => profiles.value.find((item) => item.id === selectedId.value) ?? null)
// The standalone lookup applies one entered mass to both groups; Flight Prep uses current masses.
const step = usePerformanceStep(() => {
  const source = massSourceFromText(mass.value, t('perf.view.enteredMass'))
  return {
    ready: fleet.fleetLoadState === 'READY',
    notReadyReason: t('perf.view.loadFleet'),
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
      <h1>{{ t('perf.view.title') }}</h1>
      <p class="eyebrow">{{ t('perf.view.eyebrow') }}</p>
      <p>{{ t('perf.view.intro') }}</p>
    </header>
    <section class="panel" aria-labelledby="aircraft-heading">
      <h2 id="aircraft-heading">{{ t('perf.view.aircraftSource') }}</h2>
      <p v-if="fleet.fleetLoadState === 'LOADING'" role="status">{{ t('perf.view.loadingFleet') }}</p>
      <div v-else-if="fleet.fleetLoadState === 'ERROR'" role="alert">
        {{ t('perf.view.fleetError', { error: fleet.fleetLoadError ?? '' }) }}
        <button type="button" @click="fleet.loadAll()">{{ t('perf.view.retry') }}</button>
      </div>
      <template v-else>
        <div class="help-row"><label for="performance-aircraft">{{ t('perf.view.profile') }}</label><InfoPopover term="performanceProfile" /></div>
        <select id="performance-aircraft" v-model="selectedId">
          <option value="">{{ t('perf.view.selectProfile') }}</option>
          <option v-for="item in profiles" :key="item.id" :value="item.id">
            {{ item.registration }} — {{ item.model }} ({{ statusText(item.status) }})
          </option>
        </select>
        <p v-if="!profiles.length">{{ t('perf.view.noProfiles') }}</p>
      </template>
      <p><RouterLink to="/fleet">{{ t('perf.view.fleetLink') }}</RouterLink></p>
      <div v-if="profile" class="source-info">
        <p>{{ profile.manufacturer }} {{ profile.model }} · {{ profile.registration }} · {{ statusText(profile.status) }}</p>
        <p>{{ t('perf.view.snapshotId') }} <code>{{ profile.id }}</code> · {{ t('perf.view.schemaVersion', { version: profile.schemaVersion }) }}</p>
        <p v-if="profile.verification">{{ t('perf.view.userReview', { by: profile.verification.verifiedBy, on: profile.verification.verifiedOn, revision: profile.verification.pohRevision }) }}</p>
        <p v-else>{{ t('perf.view.noSignoff') }}</p>
        <p>{{ t('perf.view.verifiedNote') }}</p>
      </div>
      <template v-if="profile">
        <div class="help-row"><span>{{ t('perf.view.rangeLimits') }}</span><InfoPopover term="tableRanges" /></div>
        <PerformanceTableBounds v-if="step.tables.value?.status === 'blocked'" :tables="step.tables.value" />
        <AdvancedSection v-else :summary="t('perf.ranges.summary')" :active="step.rangeAttention.value" stack>
          <PerformanceTableBounds :tables="step.tables.value" />
        </AdvancedSection>
      </template>
      <p v-if="profile?.status === 'draft'" role="status">{{ t('perf.view.draftNote') }}</p>
    </section>
    <section class="panel" aria-labelledby="lookup-heading">
      <h2 id="lookup-heading">{{ t('perf.view.lookupHeading') }}</h2>
      <PerformanceStepPanel :step="step" :can-compute="!!profile && fleet.fleetLoadState === 'READY'">
        <template #masses>
          <div class="fields">
            <div class="help-field">
              <label>{{ t('perf.view.mass') }}<input id="performance-mass" v-model="mass" type="text" inputmode="decimal" /></label>
              <InfoPopover term="lookupMass" />
            </div>
          </div>
          <p>{{ t('perf.view.massNote') }}</p>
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
