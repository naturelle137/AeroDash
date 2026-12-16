<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { evaluateVerificationFreshness } from '@/core/logic/profile-verification'
import { ROLE_LABEL, useWorkspaceStore } from '@/modules/sync/workspace.store'
import { useUtcClock } from '@/shared/composables/useUtcClock'
import { useActiveAircraftStore } from '../stores/active-aircraft.store'
import ActionChoiceDialog, { type DialogAction } from '@/shared/components/ActionChoiceDialog.vue'
import ProfileStatusBadge from './ProfileStatusBadge.vue'

const workspaces = useWorkspaceStore()
const activeStore = useActiveAircraftStore()
const now = useUtcClock()
const router = useRouter()

const role = computed(() => workspaces.active?.role ?? 'member')
const accessText = computed(() =>
  workspaces.canEditFleet
    ? `${ROLE_LABEL[role.value]}: you can add, edit and delete organization aircraft. Changes reach every member.`
    : `${ROLE_LABEL[role.value]}: organization aircraft are read-only for you.`,
)
const sourceText = computed(() =>
  workspaces.source === 'cached'
    ? 'Offline copy from your last sync. It may be out of date.'
    : workspaces.source === 'live'
      ? 'Up to date.'
      : '',
)

const pendingDelete = ref<AircraftProfile | null>(null)
const deleteError = ref('')
const deleting = ref(false)
const deleteActions: DialogAction[] = [
  { id: 'delete', label: 'Delete for everyone', variant: 'danger' },
  { id: 'cancel', label: 'Keep aircraft', variant: 'secondary', default: true },
]

async function onDeleteChoice(id: string): Promise<void> {
  const target = pendingDelete.value
  if (id !== 'delete' || !target) return onDeleteDismiss()
  deleting.value = true
  try {
    await workspaces.deleteOrgAircraft(target.id)
    pendingDelete.value = null
    deleteError.value = ''
  } catch (err) {
    pendingDelete.value = null
    deleteError.value = err instanceof Error ? err.message : 'Delete failed.'
  } finally {
    deleting.value = false
  }
}

function onDeleteDismiss(): void {
  pendingDelete.value = null
}

function expired(profile: AircraftProfile): boolean {
  return evaluateVerificationFreshness(profile, now.value).requiresReverification
}
</script>

<template>
  <div class="org-fleet" data-testid="org-fleet">
    <p class="org-fleet__access" data-testid="org-access-indicator">
      <span v-if="!workspaces.canEditFleet" aria-hidden="true">🔒</span>
      <strong>{{ workspaces.active?.name }}</strong> · {{ accessText }}
    </p>
    <p v-if="sourceText" class="org-fleet__source" role="status">{{ sourceText }}</p>
    <p v-if="workspaces.rejected > 0" class="org-fleet__warning" role="alert">
      {{ workspaces.rejected }} organization aircraft failed validation and are hidden.
    </p>
    <p v-if="deleteError" class="org-fleet__warning" role="alert" data-testid="org-delete-error">{{ deleteError }}</p>
    <div v-if="workspaces.canEditFleet" class="org-fleet__add">
      <button type="button" class="org-fleet__btn" data-testid="org-add" @click="router.push({ name: 'fleet-new' })">
        + Add organization aircraft
      </button>
    </div>
    <p v-if="workspaces.orgProfiles.length === 0" class="org-fleet__empty">
      This organization has no aircraft{{ workspaces.source === 'none' ? ' on this device' : '' }}.
    </p>
    <ul v-else class="org-fleet__list">
      <li
        v-for="profile in workspaces.orgProfiles"
        :key="profile.id"
        class="org-fleet__item"
        :class="{ 'org-fleet__item--active': activeStore.activeProfile?.id === profile.id }"
      >
        <div class="org-fleet__identity">
          <span class="org-fleet__registration">{{ profile.registration }}</span>
          <span class="org-fleet__model">{{ profile.manufacturer }} {{ profile.model }}</span>
          <ProfileStatusBadge :status="profile.status" :expired="expired(profile)" />
        </div>
        <div class="org-fleet__actions">
          <button
            type="button"
            class="org-fleet__btn"
            :disabled="activeStore.activeProfile?.id === profile.id"
            :aria-pressed="activeStore.activeProfile?.id === profile.id ? 'true' : 'false'"
            @click="activeStore.setActiveProfile(profile)"
          >
            {{ activeStore.activeProfile?.id === profile.id ? 'Active' : `Select ${profile.registration}` }}
          </button>
          <button
            type="button"
            class="org-fleet__btn"
            :disabled="!workspaces.canEditFleet"
            :aria-label="workspaces.canEditFleet ? `Edit ${profile.registration}` : `Edit ${profile.registration} (not available for organization aircraft)`"
            data-testid="org-edit"
            @click="router.push({ name: 'fleet-edit', params: { id: profile.id } })"
          >
            Edit
          </button>
          <button
            type="button"
            class="org-fleet__btn"
            :disabled="!workspaces.canEditFleet"
            :aria-label="workspaces.canEditFleet ? `Delete ${profile.registration}` : `Delete ${profile.registration} (not available for organization aircraft)`"
            data-testid="org-delete"
            @click="deleteError = ''; pendingDelete = profile"
          >
            Delete
          </button>
        </div>
      </li>
    </ul>
    <ActionChoiceDialog
      :open="pendingDelete !== null && !deleting"
      :title="`Delete ${pendingDelete?.registration ?? ''}?`"
      :message="`${pendingDelete?.registration ?? 'This aircraft'} is removed for every member of ${workspaces.active?.name ?? 'the organization'}. Members who already synced lose it at their next sync. This cannot be undone.`"
      :actions="deleteActions"
      @choose="onDeleteChoice"
      @dismiss="onDeleteDismiss"
    />
  </div>
</template>

<style scoped>
.org-fleet__access {
  margin: 0 0 var(--space-2);
  overflow-wrap: anywhere;
}
.org-fleet__source,
.org-fleet__empty {
  margin: 0 0 var(--space-2);
  color: var(--color-text-secondary, #6b7280);
}
.org-fleet__warning {
  color: var(--color-critical, #991b1b);
}
.org-fleet__add {
  margin: 0 0 var(--space-3);
}
.org-fleet__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.org-fleet__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border, #e5e7eb);
  border-radius: 10px;
  background: var(--color-surface, #fff);
}
.org-fleet__item--active {
  border-color: var(--color-primary, #3b82f6);
}
.org-fleet__identity {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  min-width: 0;
  flex: 1 1 14rem;
}
.org-fleet__registration {
  font-weight: 700;
}
.org-fleet__model {
  color: var(--color-text-secondary, #6b7280);
  overflow-wrap: anywhere;
}
.org-fleet__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.org-fleet__btn {
  min-height: 44px;
  min-width: 44px;
  padding: 0 var(--space-3);
}
</style>
