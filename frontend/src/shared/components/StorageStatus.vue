<script setup lang="ts">
/** One line: may the browser delete the data, and how old is the last copy. */
import { onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import { formatWhen } from '@/shared/i18n/date-text'
import { useStorageState } from '@/shared/composables/useStorageState'
import { useFleetStore } from '@/modules/aircraft/stores/fleet.store'
import { loadLastCopy, type LastCopy } from '@/stores/last-copy'

/** Raised by the parent after it saved a copy. */
const props = defineProps<{ revision: number }>()

const { t } = useI18n()
const fleetStore = useFleetStore()
const { kept, refresh: refreshKept } = useStorageState()
const copy = shallowRef<LastCopy | null>(loadLastCopy())
const changed = ref(false)
let run = 0

async function compare(): Promise<void> {
  const mine = ++run
  const last = loadLastCopy()
  let differs = false
  if (last) {
    try {
      differs = (await (await import('@/stores/data-file')).deviceDigest()) !== last.digest
    } catch {
      // Data that cannot be read cannot be shown to be in the copy.
      differs = true
    }
  }
  if (mine !== run) return
  copy.value = last
  changed.value = differs
}

/** Another tab may have changed the data or saved a copy. */
const onReturn = () => { void compare(); void refreshKept() }
onMounted(() => {
  onReturn()
  window.addEventListener('focus', onReturn)
  window.addEventListener('storage', onReturn)
})
onBeforeUnmount(() => {
  window.removeEventListener('focus', onReturn)
  window.removeEventListener('storage', onReturn)
})
watch([() => props.revision, () => fleetStore.profiles], () => void compare(), { deep: true })
</script>

<template>
  <p class="storage-status" data-testid="storage-status">
    <template v-if="kept !== null"><span :class="{ 'storage-status__warn': !kept }">{{ t(kept ? 'data.storage.kept' : 'data.storage.notKept') }}</span> · </template>
    <span>{{ copy ? t(copy.complete ? 'data.copy.at' : 'data.copy.incomplete', { at: formatWhen(copy.at) }) : t('data.copy.never') }}</span>
    <template v-if="changed"> · <span class="storage-status__warn">{{ t('data.copy.changed') }}</span></template>
  </p>
</template>

<style scoped>
.storage-status { margin: 0; font-size: 0.875rem; overflow-wrap: anywhere; }
.storage-status__warn { font-weight: 600; }
</style>
