<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { useWorkspaceStore } from '@/modules/sync/workspace.store'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import { fleetErrorText } from '@/modules/aircraft/services/fleet-error-text'
import { evaluateUsualFuel, usualFuelForm } from '@/modules/aircraft/services/usual-fuel-form'
import { useWorded } from '@/shared/i18n/worded'
import { ambiguousComma } from '../services/planning-decimal'
import type { FuelPlanning } from '../services/use-fuel-planning'

const props = defineProps<{ planning: FuelPlanning }>()
const { t, locale } = useI18n()
const fleet = useFleetStore()
const workspaces = useWorkspaceStore()
const store = useMassBalanceStore()

// Organization aircraft are edited by the organization's editors, in the profile.
const profile = computed(() => (workspaces.orgActive || store.isDemoActive ? undefined : fleet.profiles.find((p) => p.id === store.aircraft?.id)))
const confirming = ref(false)
const saved = ref(false)
const [error, sayError] = useWorded()

/** The profile's figures with the entries on screen put over them; an empty entry keeps the stored figure. */
const next = computed(() => {
  const planning = props.planning
  const figures = planning.usual.value
  const form = usualFuelForm(figures, locale.value)
  const source = t('fuel.usual.savedSource', { date: new Date().toISOString().slice(0, 10) })
  const marked = planning.fromAircraft.value
  const method = planning.method.value
  if ((method === 'direct' || method === 'duration') && !marked.method) Object.assign(form, { method, methodSource: source })
  if (planning.taxi.value.trim() && marked.taxi === undefined) Object.assign(form, { taxi: planning.taxi.value, taxiUnit: planning.taxiUnit.value, taxiSource: source })
  if (method && planning.consumption.value.trim() && marked.consumption === undefined) Object.assign(form, { consumption: planning.consumption.value, consumptionUnit: planning.consumptionUnit.value, consumptionSource: source })
  if (method && planning.reserve.value.trim() && marked.reserve === undefined) {
    const reserveKind = method === 'duration' ? 'time' : planning.reserveKind.value
    Object.assign(form, { reserve: planning.reserve.value, reserveKind, reserveUnit: planning.reserveUnit.value, reserveSource: source })
  }
  const evaluated = evaluateUsualFuel(form)
  return {
    ...evaluated,
    invalid: Object.keys(evaluated.errors).length > 0 || [planning.taxi.value, planning.consumption.value, planning.reserve.value].some(ambiguousComma),
    changed: JSON.stringify(evaluated.usualFuel) !== JSON.stringify(evaluateUsualFuel(usualFuelForm(figures, locale.value)).usualFuel),
  }
})
const offered = computed(() => !!profile.value && (next.value.changed || next.value.invalid))
watch(() => [store.aircraft?.id, JSON.stringify(next.value.usualFuel)], () => {
  confirming.value = false
  sayError(null)
})
watch(() => next.value.changed, (changed) => { if (changed) saved.value = false })
watch(() => store.aircraft?.id, () => { saved.value = false })

async function save(): Promise<void> {
  const target = profile.value
  const { usualFuel, invalid } = next.value
  if (!target || invalid) return
  sayError(null)
  // A verified snapshot is never changed in place: the pilot confirms that it becomes a draft.
  if (target.status === 'verified' && !confirming.value) {
    confirming.value = true
    return
  }
  confirming.value = false
  try {
    if (target.status === 'verified') {
      await fleet.editVerifiedProfile(target.id, { usualFuel })
      props.planning.markProfileDraft()
    } else await fleet.updateProfile(target.id, { usualFuel })
    saved.value = true
  } catch (err) {
    sayError(() => err instanceof Error ? fleetErrorText(err) : t('fuel.usual.failed'))
  }
}
</script>

<template>
  <div v-if="offered || saved || error" class="usual-save">
    <template v-if="offered">
      <p v-if="confirming" role="alert">{{ t('fuel.usual.toDraft') }}</p>
      <div class="usual-actions">
        <button type="button" data-testid="save-usual-fuel" :disabled="next.invalid" @click="save">{{ confirming ? t('fuel.usual.confirm') : t('fuel.usual.save') }}</button>
        <button v-if="confirming" type="button" @click="confirming = false">{{ t('fuel.usual.cancel') }}</button>
      </div>
      <p v-if="next.invalid" role="status">{{ t('fuel.usual.invalid') }}</p>
    </template>
    <p v-else-if="saved" role="status">{{ t('fuel.usual.saved') }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.usual-save { grid-column: 1 / -1; display: grid; gap: var(--space-2); min-width: 0; }
.usual-save p { margin: 0; line-height: 1.5; }
.usual-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
button { min-height: 44px; margin: 0; padding: var(--space-2) var(--space-3); font: inherit; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text); cursor: pointer; }
button:disabled { cursor: not-allowed; opacity: .6; }
button:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
</style>
