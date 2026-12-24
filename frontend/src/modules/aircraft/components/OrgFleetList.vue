<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { evaluateVerificationFreshness } from '@/core/logic/profile-verification'
import { useWorkspaceStore } from '@/modules/sync/workspace.store'
import { useI18n } from '@/shared/i18n/translate'
import { useUtcClock } from '@/shared/composables/useUtcClock'
import { useActiveAircraftStore } from '../stores/active-aircraft.store'
import ActionChoiceDialog, { type DialogAction } from '@/shared/components/ActionChoiceDialog.vue'
import ProfileStatusBadge from './ProfileStatusBadge.vue'
import { useWorded } from '@/shared/i18n/worded'
import { errorText } from '@/shared/i18n/localized'

const { t } = useI18n()
const workspaces = useWorkspaceStore()
const activeStore = useActiveAircraftStore()
const now = useUtcClock()
const router = useRouter()

const role = computed(() => workspaces.active?.role ?? 'member')
function roleLabel(): string {
  return t(`fleet.org.role.${role.value}`)
}
const accessText = computed(() =>
  workspaces.canEditFleet
    ? t('fleet.org.accessEdit', { role: roleLabel() })
    : t('fleet.org.accessReadOnly', { role: roleLabel() }),
)
const sourceText = computed(() =>
  workspaces.source === 'cached'
    ? t('fleet.org.sourceCached')
    : workspaces.source === 'live'
      ? t('fleet.org.sourceLive')
      : '',
)

const pendingDelete = ref<AircraftProfile | null>(null)
const [deleteError, sayDeleteError] = useWorded()
const deleting = ref(false)
const deleteActions = computed<DialogAction[]>(() => [
  { id: 'delete', label: t('fleet.org.deleteEveryone'), variant: 'danger' },
  { id: 'cancel', label: t('fleet.org.keep'), variant: 'secondary', default: true },
])

async function onDeleteChoice(id: string): Promise<void> {
  const target = pendingDelete.value
  if (id !== 'delete' || !target) return onDeleteDismiss()
  deleting.value = true
  try {
    await workspaces.deleteOrgAircraft(target.id)
    pendingDelete.value = null
    sayDeleteError(null)
  } catch (err) {
    pendingDelete.value = null
    sayDeleteError(() => errorText(err, 'fleet.org.deleteFailed'))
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
      {{ t('fleet.org.rejected', { count: workspaces.rejected }) }}
    </p>
    <p v-if="deleteError" class="org-fleet__warning" role="alert" data-testid="org-delete-error">{{ deleteError }}</p>
    <div v-if="workspaces.canEditFleet" class="org-fleet__add">
      <button type="button" class="org-fleet__btn" data-testid="org-add" @click="router.push({ name: 'fleet-new' })">
        {{ t('fleet.org.add') }}
      </button>
    </div>
    <p v-if="workspaces.orgProfiles.length === 0" class="org-fleet__empty">
      {{ workspaces.source === 'none' ? t('fleet.org.emptyDevice') : t('fleet.org.empty') }}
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
            {{ activeStore.activeProfile?.id === profile.id ? t('fleet.org.active') : t('fleet.org.select', { reg: profile.registration }) }}
          </button>
          <button
            type="button"
            class="org-fleet__btn"
            :disabled="!workspaces.canEditFleet"
            :aria-label="workspaces.canEditFleet ? t('fleet.org.editAria', { reg: profile.registration }) : t('fleet.org.editAriaNo', { reg: profile.registration })"
            data-testid="org-edit"
            @click="router.push({ name: 'fleet-edit', params: { id: profile.id } })"
          >
            {{ t('fleet.org.edit') }}
          </button>
          <button
            type="button"
            class="org-fleet__btn"
            :disabled="!workspaces.canEditFleet"
            :aria-label="workspaces.canEditFleet ? t('fleet.org.deleteAria', { reg: profile.registration }) : t('fleet.org.deleteAriaNo', { reg: profile.registration })"
            data-testid="org-delete"
            @click="sayDeleteError(null); pendingDelete = profile"
          >
            {{ t('fleet.org.delete') }}
          </button>
        </div>
      </li>
    </ul>
    <ActionChoiceDialog
      :open="pendingDelete !== null && !deleting"
      :title="t('fleet.org.deleteTitle', { reg: pendingDelete?.registration ?? '' })"
      :message="t('fleet.org.deleteMessage', { subject: pendingDelete?.registration ?? t('fleet.org.thisAircraft'), org: workspaces.active?.name ?? t('fleet.org.theOrg') })"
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
