<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useI18n } from '@/shared/i18n/translate'
import { notificationText } from '@/shared/i18n/notification-text'
import { useAuthStore } from './auth.store'
import { useSyncPrivacyStore } from './sync-privacy.store'
import { useSyncStore } from './sync.store'

const { t } = useI18n()
const auth = useAuthStore()
const sync = useSyncStore()
const privacy = useSyncPrivacyStore()
const notifications = useNotificationsStore()

onMounted(() => void sync.refreshHeld())

const prefs = computed(() => (sync.personalId ? privacy.prefsFor(sync.personalId) : null))
const notices = computed(() => notifications.forModules(['sync']))

const STATUS: Record<string, string> = {
  idle: 'Up to date.',
  syncing: 'Synchronising…',
  offline: 'Offline. Changes are kept on this device and sync when the connection returns.',
  error: 'The last synchronisation failed. It is retried automatically.',
}
const statusText = computed(() => STATUS[sync.status])
const lastSynced = computed(() => (sync.lastSyncedAt ? new Date(sync.lastSyncedAt).toUTCString() : 'not yet'))

function toggleSync(event: Event): void {
  if ((event.target as HTMLInputElement).checked) void sync.enable()
  else sync.disable()
}
function dismiss(id: string): void {
  notifications.replace('sync', notices.value.filter((n) => n.id !== id))
}
</script>

<template>
  <section v-if="auth.status === 'signed-in' && prefs" class="sync-panel" aria-labelledby="sync-heading" data-testid="sync-panel">
    <h2 id="sync-heading">Synchronisation</h2>

    <div v-if="notices.length > 0" class="sync-panel__notices" data-testid="sync-notices">
      <div
        v-for="note in notices"
        :key="note.id"
        class="sync-panel__notice"
        :class="`sync-panel__notice--${note.severity.toLowerCase()}`"
        :role="note.severity === 'ERROR' ? 'alert' : 'status'"
      >
        <span><strong>{{ note.severity === 'ERROR' ? t('notif.severity.error') : t('notif.severity.conflict') }}:</strong> {{ notificationText(note) }}</span>
        <button type="button" class="sync-panel__button" @click="dismiss(note.id)">{{ t('notif.dismiss') }}</button>
      </div>
    </div>

    <label class="sync-panel__option">
      <input type="checkbox" data-testid="sync-enabled" :checked="prefs.enabled" @change="toggleSync" />
      <span>Synchronise my personal fleet across my devices</span>
    </label>

    <template v-if="prefs.enabled">
      <p role="status" data-testid="sync-status">{{ statusText }} Last synchronised: {{ lastSynced }}.</p>
      <button type="button" class="sync-panel__button" data-testid="sync-now" :disabled="sync.status === 'syncing'" @click="sync.syncNow()">
        Synchronise now
      </button>

      <fieldset class="sync-panel__fieldset">
        <legend>Also send</legend>
        <label class="sync-panel__option">
          <input type="checkbox" data-testid="sync-passengers" :checked="prefs.includePassengers" @change="sync.setIncludePassengers(($event.target as HTMLInputElement).checked)" />
          <span>Passenger names and standard weights</span>
        </label>
        <label class="sync-panel__option">
          <input type="checkbox" data-testid="sync-costs" :checked="prefs.includeCosts" @change="sync.setIncludeCosts(($event.target as HTMLInputElement).checked)" />
          <span>Operating costs</span>
        </label>
        <p class="sync-panel__note">Off by default. Turning an option off removes the values from the server at the next synchronisation; they stay on this device.</p>
      </fieldset>

      <div v-if="sync.heldCount > 0" class="sync-panel__held" data-testid="sync-held">
        <p>{{ sync.heldCount }} aircraft already on this device have not been uploaded.</p>
        <button type="button" class="sync-panel__button" data-testid="sync-upload-existing" @click="sync.uploadExisting()">
          Upload {{ sync.heldCount }} existing aircraft
        </button>
      </div>
    </template>

    <p class="sync-panel__note">
      Organization aircraft are read-only and are fetched when you select the organization. Switching synchronisation on does not upload anything that is already on this device.
    </p>
  </section>
</template>

<style scoped>
.sync-panel {
  margin-top: var(--space-6);
}
.sync-panel__option {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 44px;
}
.sync-panel__option input {
  width: 24px;
  height: 24px;
  flex: none;
}
.sync-panel__fieldset {
  margin: var(--space-4) 0;
  min-width: 0;
}
.sync-panel__button {
  min-height: 44px;
  min-width: 44px;
  padding: 0 var(--space-4);
}
.sync-panel__notices {
  display: grid;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}
.sync-panel__notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3);
  border: 2px solid currentColor;
  overflow-wrap: anywhere;
}
.sync-panel__notice--error {
  border-width: 3px;
}
.sync-panel__note {
  margin-top: var(--space-4);
  font-size: var(--text-sm, 0.9375rem);
}
</style>
