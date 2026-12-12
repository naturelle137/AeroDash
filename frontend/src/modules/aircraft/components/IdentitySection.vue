<template>
  <div class="identity-section">
    <AircraftModelSelector
      :manufacturer="local.manufacturer"
      :model="local.model"
      :icao-type-designator="local.icaoTypeDesignator"
      @update:manufacturer="(v) => patch({ manufacturer: v })"
      @update:model="(v) => patch({ model: v })"
      @update:icao-type-designator="(v) => patch({ icaoTypeDesignator: v })"
      @powertrain-hint="onPowertrainHint"
    />

    <!--
         Powertrain choice. Visible at the very top of the wizard so the rest
         of the flow can branch — combustion-only profiles see fuel tanks and
         burn sequences in the Load Stations step, electric profiles see a
         Battery Pack section instead. The choice persists even when the
         catalogue hint disagrees, since the pilot may be entering a custom
         airframe (Other manufacturer) for which no hint exists.

         When `lockPowertrain` is true (the edit-existing-aircraft flow) the
         radio group is replaced with a read-only badge. Flipping propulsion on
         a saved profile is not a real-world operation — it also leads to
         invalid cross-field state (electric profile with orphaned fuel tanks,
         or combustion profile missing a battery pack) that our Zod guards
         reject on save. Locking the control is the simplest way to keep the
         editor deterministic. Pilots who genuinely need a different powertrain
         should delete the profile and create a new one. -->
    <fieldset v-if="!lockPowertrain" class="powertrain-fieldset">
      <legend>Powertrain</legend>
      <p class="field-hint">
        Pick the energy source for this airframe. Combustion shows fuel tanks
        and burn sequences. Electric shows a battery pack instead — there is
        no fuel mass to enter and Mass &amp; Balance does not migrate in flight.
      </p>
      <div class="powertrain-options" role="radiogroup" aria-label="Powertrain">
        <label
          class="powertrain-option"
          :class="{ 'powertrain-option--active': local.powertrain === 'combustion' }"
        >
          <input
            type="radio"
            name="powertrain"
            value="combustion"
            :checked="local.powertrain === 'combustion'"
            @change="patch({ powertrain: 'combustion' })"
          />
          <span class="powertrain-option__title">Combustion</span>
          <span class="powertrain-option__sub">Piston / turbine — fuel tanks &amp; burn sequence</span>
        </label>
        <label
          class="powertrain-option"
          :class="{ 'powertrain-option--active': local.powertrain === 'electric' }"
        >
          <input
            type="radio"
            name="powertrain"
            value="electric"
            :checked="local.powertrain === 'electric'"
            @change="patch({ powertrain: 'electric' })"
          />
          <span class="powertrain-option__title">Electric</span>
          <span class="powertrain-option__sub">Battery pack — energy in kWh, mass fixed at BEM</span>
        </label>
      </div>
    </fieldset>

    <div v-else class="powertrain-readonly" aria-label="Powertrain (read-only)">
      <span class="powertrain-readonly__label">Powertrain</span>
      <span
        class="powertrain-readonly__value"
        :class="{ 'powertrain-readonly__value--electric': local.powertrain === 'electric' }"
      >
        {{ local.powertrain === 'electric' ? 'Electric' : 'Combustion' }}
      </span>
      <span class="field-hint">
        Propulsion type is set when the aircraft is first created. Delete the
        profile and recreate if the energy source actually changes.
      </span>
    </div>

    <div class="field-group">
      <label :for="`${sectionId}-registration`">Registration</label>
      <input
        :id="`${sectionId}-registration`"
        :value="local.registration"
        type="text"
        maxlength="7"
        placeholder="D-EBPN"
        autocapitalize="characters"
        autocorrect="off"
        autocomplete="off"
        spellcheck="false"
        @input="onRegistrationInput"
      />
      <span v-if="registrationError" class="field-error" role="alert">{{ registrationError }}</span>
    </div>

    <div class="field-group">
      <label :for="`${sectionId}-sourceUnit`">POH Mass Unit</label>
      <InfoPopover term="pohMassUnit" />
      <select
        :id="`${sectionId}-sourceUnit`"
        :value="declared?.massUnit ?? ''"
        @change="onUnitChange($event, 'massUnit')"
      >
        <option v-if="!declared" value="" disabled>Not declared — select from POH</option>
        <option value="kg">kg (kilograms)</option>
        <option value="lb">lb (pounds)</option>
      </select>
      <span v-if="unitProblem" class="field-error" role="alert">{{ unitProblem }}</span>
      <span class="field-hint">
        Mass unit used by this aircraft's POH/AFM. Per-station quantities and fuel volume units
        are configured in <strong>Load Stations</strong>.
      </span>
    </div>

    <div class="field-group">
      <label :for="`${sectionId}-armUnit`">POH Arm Unit</label>
      <InfoPopover term="pohArmUnit" />
      <select
        :id="`${sectionId}-armUnit`"
        :value="declared?.armUnit ?? ''"
        :disabled="!declared"
        @change="onUnitChange($event, 'armUnit')"
      >
        <option v-if="!declared" value="" disabled>Select the mass unit first</option>
        <option value="m">m (metres)</option>
        <option value="in">in (inches)</option>
        <option value="ft">ft (feet)</option>
      </select>
      <span class="field-hint">
        Length unit of POH/AFM arms and CG positions. Moments use the mass unit × this unit.
      </span>
    </div>

    <ActionChoiceDialog
      :open="pendingUnit !== null"
      title="Change the POH unit?"
      :message="unitChangeMessage"
      :actions="unitChangeActions"
      @choose="onUnitChoice"
      @dismiss="pendingUnit = null"
    />

    <div class="field-group">
      <label :for="`${sectionId}-refDatumDesc`">Reference Datum — Description</label>
      <InfoPopover term="referenceDatum" context="Description" />
      <input
        :id="`${sectionId}-refDatumDesc`"
        :value="local.referenceDatumDescription"
        type="text"
        placeholder="Leading edge of wing root"
        @input="
          patch({ referenceDatumDescription: ($event.target as HTMLInputElement).value })
        "
      />
    </div>

    <div class="field-group">
      <label :for="`${sectionId}-refDatumLoc`">Reference Datum — Location</label>
      <InfoPopover term="referenceDatum" context="Location" />
      <input
        :id="`${sectionId}-refDatumLoc`"
        :value="local.referenceDatumLocation"
        type="text"
        placeholder="Station 0"
        @input="patch({ referenceDatumLocation: ($event.target as HTMLInputElement).value })"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import AircraftModelSelector from './AircraftModelSelector.vue'
import ActionChoiceDialog, { type DialogAction } from '@/shared/components/ActionChoiceDialog.vue'
import { sourceUnitProblem } from '@/core/logic/unit-normalization'
import { composeSourceUnit, declaredSourceUnit, sourceUnitLabels } from '../services/source-unit-labels'
import type { PowertrainType } from '@/core/domain/aircraft.types'
import type { CataloguePowertrainHint } from '../data/aircraft-model-catalogue'


export interface IdentityFields {
  registration: string
  manufacturer: string
  model: string
  icaoTypeDesignator: string
  sourceUnit: string
  referenceDatumDescription: string
  referenceDatumLocation: string
  /**
   * Powertrain discriminator. Defaults to `'combustion'` on wizard seed and on
   * legacy profiles (see REQ-AD-020 and ADR-009). Pilots may override the
   * catalogue hint — the hint only pre-selects, it never locks.
   */
  powertrain: PowertrainType
  /** System-generated in a future cloud sync feature; never exposed as a user input. */
  shareCode: string | null
}

const props = withDefaults(
  defineProps<{
    modelValue: IdentityFields
    registrationError?: string
    sectionId: string
    /**
     * When true the powertrain radio group is replaced with a read-only
     * badge and catalogue-driven powertrain hints are ignored. Used by the
     * edit-existing-aircraft flow (see REQ-AD-022).
     */
    lockPowertrain?: boolean
    /** Numbers already entered in the source unit; changing it then needs confirmation. */
    hasUnitValues?: boolean
  }>(),
  { lockPowertrain: false, hasUnitValues: false },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: IdentityFields): void
}>()

// Local mirror of modelValue so multiple rapid patch() calls within one event
// handler (e.g. AircraftModelSelector emitting manufacturer + model + icao
// back-to-back, or the ICAO unique-match auto-fill path) all mutate one source
// of truth. Reading from props.modelValue directly causes later patches in the
// same synchronous batch to see stale state and clobber earlier changes —
// manifested on iOS Safari as "manufacturer tap doesn't stick" and "ICAO
// typing reverts the 4th character".
const local = ref<IdentityFields>({ ...props.modelValue })

watch(
  () => props.modelValue,
  (next) => {
    if (!isSameIdentity(next, local.value)) {
      local.value = { ...next }
    }
  },
  { deep: true },
)

function isSameIdentity(a: IdentityFields, b: IdentityFields): boolean {
  return (
    a.registration === b.registration &&
    a.manufacturer === b.manufacturer &&
    a.model === b.model &&
    a.icaoTypeDesignator === b.icaoTypeDesignator &&
    a.sourceUnit === b.sourceUnit &&
    a.referenceDatumDescription === b.referenceDatumDescription &&
    a.referenceDatumLocation === b.referenceDatumLocation &&
    a.powertrain === b.powertrain &&
    a.shareCode === b.shareCode
  )
}

function patch(changes: Partial<IdentityFields>): void {
  local.value = { ...local.value, ...changes }
  emit('update:modelValue', local.value)
}

const declared = computed(() => declaredSourceUnit(local.value.sourceUnit))
const unitProblem = computed(() => (local.value.sourceUnit.trim() ? sourceUnitProblem(local.value.sourceUnit) : null))
const pendingUnit = ref<string | null>(null)

// Keeping the current unit takes focus so a stray tap cannot reinterpret the numbers.
const unitChangeActions: DialogAction[] = [
  { id: 'change', label: 'Change unit, keep numbers', variant: 'danger' },
  { id: 'keep', label: 'Keep current unit', variant: 'secondary', default: true },
]

function describeUnit(sourceUnit: string): string {
  const units = declaredSourceUnit(sourceUnit) && sourceUnitLabels(sourceUnit)
  return units ? `mass ${units.mass}, arm ${units.arm}, moment ${units.moment}` : 'an undeclared unit'
}

const unitChangeMessage = computed(() =>
  pendingUnit.value === null
    ? ''
    : `Entered numbers are not converted. Envelope, weighing and load station values stay as typed and will be read as ${describeUnit(pendingUnit.value)} instead of ${describeUnit(local.value.sourceUnit)}. Weighing entries made as a moment are cleared. Check every value against the POH/AFM.`,
)

function onUnitChange(event: Event, dimension: 'massUnit' | 'armUnit'): void {
  const select = event.target as HTMLSelectElement
  const current = declared.value ?? { massUnit: 'kg', armUnit: 'm' }
  const next = { ...current, [dimension]: select.value }
  const sourceUnit = composeSourceUnit(next.massUnit, next.armUnit, local.value.sourceUnit)
  if (!props.hasUnitValues) {
    patch({ sourceUnit })
    return
  }
  // Show the stored unit until the pilot confirms.
  select.value = declared.value?.[dimension] ?? ''
  pendingUnit.value = sourceUnit
}

function onUnitChoice(id: string): void {
  if (id === 'change' && pendingUnit.value !== null) patch({ sourceUnit: pendingUnit.value })
  pendingUnit.value = null
}

function onRegistrationInput(event: Event): void {
  const input = event.target as HTMLInputElement
  const start = input.selectionStart
  const end = input.selectionEnd
  input.value = input.value.toUpperCase()
  if (start !== null && end !== null) input.setSelectionRange(start, end)
  patch({ registration: input.value })
}

/**
 * AircraftModelSelector surfaces a powertrain hint whenever the pilot picks a
 * catalogue entry that carries one (e.g. Pipistrel Velis Electro → `electric`).
 * We honour the hint by patching the powertrain on the fly — the pilot can
 * still flip the radio afterwards, so the hint is advisory, not a lock.
 * `undefined` means "no opinion" (Other manufacturer, free-text model, legacy
 * entries) and we intentionally leave the current choice untouched.
 */
function onPowertrainHint(hint: CataloguePowertrainHint | undefined): void {
  if (hint === undefined) return
  // In edit mode the powertrain is immutable, so ignore catalogue-derived
  // hints — accepting them would silently flip the saved aircraft's propulsion
  // and cascade into schema violations on save.
  if (props.lockPowertrain) return
  if (local.value.powertrain === hint) return
  patch({ powertrain: hint })
}
</script>

<style scoped>
.identity-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.field-group label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--color-text, #111827);
}

.field-group input,
.field-group select {
  min-height: 44px;
  box-sizing: border-box;
  scroll-margin-bottom: 9rem;
  padding: 0.5rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  font-size: 1rem;
  background: var(--color-surface, #ffffff);
  color: var(--color-text, #111827);
}

.field-hint {
  font-size: 0.75rem;
  color: var(--color-text-secondary, #6b7280);
}

.field-error {
  font-size: 0.8125rem;
  color: var(--color-critical, #dc2626);
}

.optional-tag {
  font-weight: 400;
  color: var(--color-text-secondary, #6b7280);
  font-size: 0.8125rem;
}

.powertrain-fieldset {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0.75rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  background: var(--color-surface, #ffffff);
}

.powertrain-fieldset legend {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--color-text, #111827);
  padding: 0 0.25rem;
}

.powertrain-options {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.powertrain-option {
  flex: 1 1 12rem;
  display: grid;
  grid-template-columns: auto 1fr;
  grid-template-rows: auto auto;
  align-items: center;
  gap: 0.25rem 0.5rem;
  min-height: 44px;
  box-sizing: border-box;
  padding: 0.625rem 0.75rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  cursor: pointer;
  background: var(--color-surface, #ffffff);
  transition:
    border-color 120ms ease,
    box-shadow 120ms ease;
}

.powertrain-option:hover {
  border-color: var(--color-primary, #2563eb);
}

.powertrain-option--active {
  border-color: var(--color-primary, #2563eb);
  box-shadow: 0 0 0 1px var(--color-primary, #2563eb);
}

.powertrain-option input[type='radio'] {
  grid-row: 1 / span 2;
  margin: 0;
}

.powertrain-option__title {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--color-text, #111827);
}

.powertrain-option__sub {
  grid-column: 2;
  font-size: 0.75rem;
  color: var(--color-text-secondary, #6b7280);
}

.powertrain-readonly {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.75rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  background: var(--color-surface-alt, #f9fafb);
}

.powertrain-readonly__label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--color-text, #111827);
}

.powertrain-readonly__value {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--color-text, #111827);
}

.powertrain-readonly__value--electric {
  color: var(--color-success, #16a34a);
}
</style>
