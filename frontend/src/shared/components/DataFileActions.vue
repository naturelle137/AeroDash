<script setup lang="ts">
/** Save all data to one file, and restore or add data from one. The same on every page that offers it. */
import { ref, shallowRef } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { useWorded } from '@/shared/i18n/worded'
import { coreMessageText, errorText } from '@/shared/i18n/localized'
import { fleetErrorText } from '@/modules/aircraft/services/fleet-error-text'
import type { IncomingData, RestoreItem, RestorePlan } from '@/stores/data-file'
import { useSessionPersistenceStore } from '@/stores/session-persistence.store'
import { useFlightPrepDraftStore } from '@/stores/flightprep-draft.store'
import { keepRestoreNotice } from '@/stores/restore-journal'
import { LocalizedError } from '@/shared/i18n/localized'
import StorageStatus from '@/shared/components/StorageStatus.vue'
import { handOverFile } from '@/shared/utils/hand-over-file'
import { formatWhen } from '@/shared/i18n/date-text'
import { keepLastCopy } from '@/stores/last-copy'

// Loaded on use: every page that offers the two actions stays as light as before.
const writer = () => import('@/stores/personal-data-export')
const reader = () => import('@/stores/data-file')

/** `status` adds the line about storage and the last copy. */
defineProps<{ disabled?: boolean; status?: boolean }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const sessionStore = useSessionPersistenceStore()
const draftStore = useFlightPrepDraftStore()

const busy = ref(false)
const revision = ref(0)
const [error, sayError] = useWorded()
const savedAt = ref<string | null>(null)
const omissions = ref<string[]>([]) // English as written to the file; worded on display
const unchanged = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const incoming = shallowRef<IncomingData | null>(null)
const plan = shallowRef<RestorePlan | null>(null)
const choices = ref<Record<string, 'mine' | 'file'>>({})

/** Entries still waiting for their debounce belong to what is saved and compared. */
function flush(): void {
  sessionStore.flushPendingSave()
  draftStore.flushPendingSave()
}

function reset(): void {
  sayError(null)
  savedAt.value = null
  omissions.value = []
  unchanged.value = false
  incoming.value = null
  plan.value = null
  choices.value = {}
}

function fail(err: unknown): void {
  sayError(() => (err instanceof LocalizedError || !(err instanceof Error) ? errorText(err, 'data.err.write') : fleetErrorText(err)))
}

async function save(): Promise<void> {
  reset()
  busy.value = true
  try {
    flush()
    // Taken before the file is written: a change in between counts as not yet copied.
    const digest = await (await reader()).deviceDigest().catch(() => '')
    const copy = await (await writer()).exportPersonalData()
    const name = `aerodash-data-${copy.exportedAt.replace(/[:.]/g, '-')}.json`
    if (!(await handOverFile(name, JSON.stringify(copy, null, 2)))) return
    keepLastCopy({ at: copy.exportedAt, digest, complete: copy.complete })
    revision.value += 1
    savedAt.value = copy.exportedAt
    omissions.value = copy.omissions
    emit('saved')
  } catch (err) {
    sayError(() => errorText(err, 'pg.priv.exportFailedUnknown'))
  } finally {
    busy.value = false
  }
}

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  reset()
  busy.value = true
  try {
    const { MAX_DATA_FILE_BYTES, parseDataFile, planRestore } = await reader()
    if (file.size > MAX_DATA_FILE_BYTES) throw new LocalizedError('data.err.tooLarge')
    flush()
    const data = await parseDataFile(await file.text())
    plan.value = await planRestore(data)
    incoming.value = data
  } catch (err) {
    fail(err)
  } finally {
    input.value = ''
    busy.value = false
  }
}

async function choose(key: string, value: 'mine' | 'file'): Promise<void> {
  choices.value = { ...choices.value, [key]: value }
  if (!incoming.value) return
  // What fits depends on which aircraft version is kept.
  try {
    const next = await (await reader()).planRestore(incoming.value, choices.value)
    plan.value = { ...next, basis: plan.value!.basis }
  } catch (err) {
    fail(err)
  }
}

async function confirm(): Promise<void> {
  if (busy.value || !incoming.value || !plan.value) return
  busy.value = true
  sayError(null)
  try {
    flush()
    const { planRestore, applyRestore } = await reader()
    const next = await planRestore(incoming.value, choices.value)
    const changes = next.writes.fleet.length + Object.keys(next.writes.local).length
    await applyRestore(incoming.value, choices.value, plan.value.basis)
    if (!changes) {
      reset()
      unchanged.value = true
      return
    }
    sessionStore.cancelPendingSave()
    draftStore.cancelPendingSave()
    keepRestoreNotice()
    // Every store reads the restored data afresh.
    window.location.reload()
  } catch (err) {
    fail(err)
  } finally {
    busy.value = false
  }
}

const label = (item: RestoreItem) => t(`data.item.${item.kind}`, { name: item.name })
</script>

<template>
  <section class="data-file" :aria-label="t('data.title')" :aria-busy="busy" data-testid="data-file">
    <div class="data-file__heading">
      <h2 class="data-file__title">{{ t('data.title') }}</h2>
      <InfoPopover term="fleetBackupRestore" />
    </div>
    <StorageStatus v-if="status" :revision="revision" />
    <div class="data-file__actions">
      <button type="button" class="data-file__btn data-file__btn--primary" data-testid="export-all-btn" :disabled="busy || disabled" @click="save">{{ t('data.save') }}</button>
      <button type="button" class="data-file__btn" data-testid="data-restore-btn" :disabled="busy || disabled" @click="fileInput?.click()">{{ t('data.restore') }}</button>
      <input ref="fileInput" type="file" accept=".json,.txt" hidden data-testid="data-restore-file" :aria-label="t('data.fileLabel')" @change="onFile" />
    </div>
    <p class="data-file__note">{{ t('data.personal') }}</p>
    <p v-if="error" class="data-file__error" role="alert" data-testid="data-error">{{ error }}</p>
    <p v-if="savedAt" role="status" data-testid="data-saved">{{ t('pg.priv.exportNotice', { at: formatWhen(savedAt) }) }}</p>
    <p v-if="omissions.length" role="alert" data-testid="data-omitted">{{ t('pg.priv.exportOmitted', { details: omissions.map(coreMessageText).join('; ') }) }}</p>
    <p v-if="unchanged" role="status">{{ t('data.nothing') }}</p>

    <div v-if="plan" class="data-file__preview" data-testid="data-preview">
      <h3>{{ t('data.review') }}</h3>
      <p v-if="incoming?.omissions.length" class="data-file__misfit" data-testid="data-left-out">{{ t('data.leftOut', { details: incoming.omissions.map(coreMessageText).join('; ') }) }}</p>
      <ul>
        <li v-for="item in plan.items" :key="item.key" :data-testid="`data-item-${item.kind}`">
          <template v-if="item.orphan">{{ t('data.orphan') }}</template>
          <template v-else>
            <span class="data-file__name">{{ label(item) }}</span>
            <span class="data-file__state">{{ t(`data.state.${item.state}`) }}</span>
            <fieldset v-if="item.state === 'conflict'" class="data-file__choice">
              <legend class="data-file__hidden">{{ label(item) }}</legend>
              <label><input type="radio" :name="item.key" :checked="choices[item.key] !== 'file'" :disabled="busy" @change="choose(item.key, 'mine')" />{{ t('data.keep') }}</label>
              <label><input type="radio" :name="item.key" :checked="choices[item.key] === 'file'" :disabled="busy" @change="choose(item.key, 'file')" />{{ t('data.useFile') }}</label>
            </fieldset>
            <span v-if="item.misfit" class="data-file__misfit">{{ t('data.misfit') }}</span>
            <span v-if="item.returnDropped" class="data-file__misfit">{{ t('data.returnDropped') }}</span>
            <span v-if="item.loadsDropped" class="data-file__misfit">{{ t('data.loadsDropped') }}</span>
          </template>
        </li>
      </ul>
      <div class="data-file__actions">
        <button type="button" class="data-file__btn data-file__btn--primary" data-testid="data-confirm" :disabled="busy" @click="confirm">{{ t('data.confirm') }}</button>
        <button type="button" class="data-file__btn" :disabled="busy" @click="reset">{{ t('data.cancel') }}</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.data-file { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; overflow-wrap: anywhere; }
.data-file__heading { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.data-file__title { margin: 0; font-size: 1.125rem; font-weight: 600; }
.data-file p { margin: 0; }
.data-file__actions { display: flex; flex-wrap: wrap; gap: 0.75rem; }
.data-file__btn {
  min-height: 44px;
  margin: 0;
  padding: 0.5rem 1rem;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 6px;
  background: var(--color-surface, #ffffff);
  color: var(--color-text, #212121);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.data-file__btn--primary { background: var(--color-primary, #3b82f6); border-color: var(--color-primary, #3b82f6); color: var(--color-primary-text, #ffffff); }
.data-file__btn:disabled { opacity: 0.6; cursor: not-allowed; }
.data-file__note { font-size: 0.875rem; color: var(--color-text-secondary, #4b5563); }
.data-file__error, .data-file__misfit { color: var(--color-critical, #b91c1c); }
.data-file__preview ul { list-style: none; margin: 0 0 0.75rem; padding: 0; }
.data-file__preview li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.25rem 0.75rem; padding: 0.5rem 0; border-bottom: 1px solid var(--color-border, #e5e7eb); }
.data-file__name { font-weight: 600; }
.data-file__state { color: var(--color-text-secondary, #4b5563); }
.data-file__choice { display: flex; flex-wrap: wrap; gap: 0.5rem 1.5rem; width: 100%; margin: 0; padding: 0; border: 0; }
.data-file__choice label { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 44px; cursor: pointer; }
.data-file__hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
