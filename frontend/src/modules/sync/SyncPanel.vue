<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useNotificationsStore } from '@/stores/notifications.store'
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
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

const STATUS: Record<string, MessageKey> = {
  idle: 'sync.panel.status.idle',
  syncing: 'sync.panel.status.syncing',
  offline: 'sync.panel.status.offline',
  error: 'sync.panel.status.error',
}
const statusText = computed(() => t(STATUS[sync.status]!))
const lastSynced = computed(() => (sync.lastSyncedAt ? new Date(sync.lastSyncedAt).toUTCString() : t('sync.panel.notYet')))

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
    <h2 id="sync-heading">{{ t('sync.panel.title') }}</h2>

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
      <span>{{ t('sync.panel.enable') }}</span>
    </label>

    <template v-if="prefs.enabled">
      <p role="status" data-testid="sync-status">{{ t('sync.panel.lastSynced', { status: statusText, when: lastSynced }) }}</p>
      <button type="button" class="sync-panel__button" data-testid="sync-now" :disabled="sync.status === 'syncing'" @click="sync.syncNow()">
        {{ t('sync.panel.now') }}
      </button>

      <fieldset class="sync-panel__fieldset">
        <legend>{{ t('sync.panel.alsoSend') }}</legend>
        <label class="sync-panel__option">
          <input type="checkbox" data-testid="sync-passengers" :checked="prefs.includePassengers" @change="sync.setIncludePassengers(($event.target as HTMLInputElement).checked)" />
          <span>{{ t('sync.panel.passengers') }}</span>
        </label>
        <label class="sync-panel__option">
          <input type="checkbox" data-testid="sync-costs" :checked="prefs.includeCosts" @change="sync.setIncludeCosts(($event.target as HTMLInputElement).checked)" />
          <span>{{ t('sync.panel.costs') }}</span>
        </label>
        <p class="sync-panel__note">{{ t('sync.panel.optionNote') }}</p>
      </fieldset>

      <div v-if="sync.heldCount > 0" class="sync-panel__held" data-testid="sync-held">
        <p>{{ t('sync.panel.held', { count: sync.heldCount }) }}</p>
        <button type="button" class="sync-panel__button" data-testid="sync-upload-existing" @click="sync.uploadExisting()">
          {{ t('sync.panel.upload', { count: sync.heldCount }) }}
        </button>
      </div>
    </template>

    <p class="sync-panel__note">
      {{ t('sync.panel.orgNote') }}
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
