<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FlightPlanData, FlightPlanRecord } from './flight-plan.service'
import { createPlan, deletePlan, FlightPlanError, listPlans, updatePlan } from './flight-plan.service'

export type OpenOutcome = { kind: 'opened' | 'changed' | 'blocked'; message: string }

const props = defineProps<{
  workspaceId: string
  workspaceName: string
  /** Label for the aircraft of a stored plan, or null when it is not in the organization fleet. */
  aircraftLabel: (aircraftId: string) => string | null
  /** Runs the save only after the pilot has acknowledged unverified entries. */
  gate: (run: () => void, label: string) => void
  /** Current entries as a validated payload, or the reason there is nothing to save. */
  build: () => Promise<{ aircraftId: string; data: FlightPlanData } | { error: string }>
  open: (record: FlightPlanRecord) => Promise<OpenOutcome>
}>()

const plans = ref<FlightPlanRecord[] | null>(null)
const listError = ref<string | null>(null)
const name = ref('')
const busy = ref(false)
/** The plan whose entries are on screen; saving can update it. */
const opened = ref<{ id: string; name: string } | null>(null)
const notice = ref<{ kind: 'info' | 'warning' | 'error'; text: string } | null>(null)
const confirmDelete = ref<string | null>(null)
/** Answers of an earlier workspace must not fill the list of the current one. */
let generation = 0

const utc = (iso: string): string => (Number.isNaN(Date.parse(iso)) ? 'unknown' : new Date(iso).toISOString().slice(0, 16).replace('T', ' ') + ' UTC')
const sorted = computed(() => [...(plans.value ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))

function describe(err: unknown): string {
  return err instanceof FlightPlanError ? err.message : 'The plan service is not reachable. Nothing was changed.'
}

async function refresh(): Promise<void> {
  const gen = ++generation
  listError.value = null
  try {
    const list = await listPlans(props.workspaceId)
    if (gen === generation) plans.value = list
  } catch (err) {
    if (gen !== generation) return
    listError.value = describe(err)
  }
}

watch(
  () => props.workspaceId,
  () => {
    plans.value = null
    opened.value = null
    notice.value = null
    confirmDelete.value = null
    void refresh()
  },
  { immediate: true },
)

async function save(mode: 'new' | 'update'): Promise<void> {
  const target = opened.value
  const label = (mode === 'update' && target ? target.name : name.value).trim()
  if (!label) {
    notice.value = { kind: 'error', text: 'Give the plan a name before saving.' }
    return
  }
  props.gate(() => void run(mode, label), 'Saving the flight plan')
}

async function run(mode: 'new' | 'update', label: string): Promise<void> {
  const target = opened.value
  busy.value = true
  notice.value = null
  try {
    const built = await props.build()
    if ('error' in built) {
      notice.value = { kind: 'error', text: built.error }
      return
    }
    const saved =
      mode === 'update' && target
        ? await updatePlan(props.workspaceId, target.id, built.aircraftId, label, built.data)
        : await createPlan(props.workspaceId, built.aircraftId, label, built.data)
    opened.value = { id: saved.id, name: saved.name }
    name.value = ''
    notice.value = { kind: 'info', text: `Saved “${saved.name}” in ${props.workspaceName}. Only the entries are stored; results are calculated again when you open it.` }
    await refresh()
  } catch (err) {
    notice.value = { kind: 'error', text: describe(err) }
  } finally {
    busy.value = false
  }
}

async function openPlan(record: FlightPlanRecord): Promise<void> {
  busy.value = true
  notice.value = null
  try {
    const out = await props.open(record)
    if (out.kind !== 'blocked') opened.value = { id: record.id, name: record.name }
    notice.value = { kind: out.kind === 'opened' ? 'info' : out.kind === 'changed' ? 'warning' : 'error', text: out.message }
  } finally {
    busy.value = false
  }
}

async function remove(record: FlightPlanRecord): Promise<void> {
  busy.value = true
  notice.value = null
  confirmDelete.value = null
  try {
    await deletePlan(props.workspaceId, record.id)
    if (opened.value?.id === record.id) opened.value = null
    notice.value = { kind: 'info', text: `Deleted “${record.name}”.` }
    await refresh()
  } catch (err) {
    notice.value = { kind: 'error', text: describe(err) }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="flight-plans" aria-labelledby="flight-plans-heading" data-testid="flight-plans">
    <h3 id="flight-plans-heading">My flight plans in {{ workspaceName }}</h3>
    <p class="flight-plans__note">
      Stored on the organization server; only you can see them. A plan holds the entries you typed and the loading weights, never a result, a passenger name or a cost.
      Opening a plan calculates everything again with the aircraft data on this device.
    </p>

    <div v-if="notice" class="flight-plans__notice" :class="`flight-plans__notice--${notice.kind}`" :role="notice.kind === 'error' ? 'alert' : 'status'" data-testid="plan-notice">
      {{ notice.text }}
    </div>

    <div class="flight-plans__save">
      <label for="flight-plan-name">Plan name</label>
      <input id="flight-plan-name" v-model="name" type="text" maxlength="200" autocomplete="off" data-testid="plan-name" />
      <div class="flight-plans__actions">
        <button type="button" data-testid="plan-save-new" :disabled="busy" @click="save('new')">Save as new plan</button>
        <button v-if="opened" type="button" data-testid="plan-update" :disabled="busy" @click="save('update')">Update “{{ opened.name }}”</button>
      </div>
    </div>

    <p v-if="listError" role="alert" class="flight-plans__notice flight-plans__notice--error" data-testid="plan-list-error">
      {{ listError }}
      <button type="button" @click="refresh()">Retry</button>
    </p>
    <p v-else-if="plans === null" role="status">Loading plans…</p>
    <p v-else-if="plans.length === 0" data-testid="plan-empty">You have no saved plans in this workspace.</p>
    <ul v-else class="flight-plans__list" data-testid="plan-list">
      <li v-for="plan in sorted" :key="plan.id" class="flight-plans__item" data-testid="plan-item">
        <div class="flight-plans__meta">
          <strong class="flight-plans__name">{{ plan.name }}</strong>
          <span>{{ aircraftLabel(plan.aircraftId) ?? 'Aircraft not in the fleet' }} · saved {{ utc(plan.updatedAt) }}</span>
        </div>
        <div class="flight-plans__actions">
          <button type="button" data-testid="plan-open" :disabled="busy" @click="openPlan(plan)">Open</button>
          <button v-if="confirmDelete !== plan.id" type="button" data-testid="plan-delete" :disabled="busy" @click="confirmDelete = plan.id">Delete</button>
          <template v-else>
            <button type="button" data-testid="plan-delete-confirm" :disabled="busy" @click="remove(plan)">Yes, delete</button>
            <button type="button" :disabled="busy" @click="confirmDelete = null">Keep</button>
          </template>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.flight-plans {
  margin-top: var(--space-4);
  min-width: 0;
}
.flight-plans button,
.flight-plans input {
  min-height: 44px;
  min-width: 44px;
}
.flight-plans input {
  width: 100%;
  max-width: 28rem;
  box-sizing: border-box;
  display: block;
}
.flight-plans__note {
  font-size: var(--text-sm, 0.9375rem);
}
.flight-plans__save {
  display: grid;
  gap: var(--space-2);
  margin: var(--space-3) 0;
}
.flight-plans__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.flight-plans__list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: var(--space-3);
}
.flight-plans__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3);
  border: 1px solid currentColor;
}
.flight-plans__meta {
  display: grid;
  min-width: 0;
  overflow-wrap: anywhere;
}
.flight-plans__notice {
  padding: var(--space-3);
  margin: var(--space-3) 0;
  border: 2px solid currentColor;
  overflow-wrap: anywhere;
}
.flight-plans__notice--error {
  border-width: 3px;
}
</style>
