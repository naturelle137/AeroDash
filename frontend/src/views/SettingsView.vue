<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/shared/i18n/translate'
import { useAuthStore, type AuthStatus } from '@/modules/sync/auth.store'
import { useWorkspaceStore } from '@/modules/sync/workspace.store'
import { useSigningStore } from '@/modules/sync/signing.store'
import SyncPanel from '@/modules/sync/SyncPanel.vue'
import OrganizationPanel from '@/modules/sync/OrganizationPanel.vue'

const { t } = useI18n()
const auth = useAuthStore()
const workspaces = useWorkspaceStore()
const signing = useSigningStore()

function signOut(): void {
  auth.signOut()
  workspaces.forgetOrganizationData()
  signing.forget()
}

const statusText = computed(() => t(`pg.settings.status.${auth.status satisfies AuthStatus}` as const))
const signedIn = computed(() => auth.status === 'signed-in')
</script>

<template>
  <section class="settings">
    <h1>{{ t('pg.settings.title') }}</h1>
    <section class="settings__account" aria-labelledby="account-heading" data-testid="account-section">
      <h2 id="account-heading">{{ t('pg.settings.account') }}</h2>
      <p data-testid="account-status" role="status">{{ statusText }}</p>
      <dl v-if="signedIn && auth.account" class="settings__details">
        <dt>{{ t('pg.settings.signedInAs') }}</dt>
        <dd data-testid="account-name">
          {{ auth.account.user.displayName ?? auth.account.user.email ?? t('pg.settings.pilot') }}
        </dd>
        <dt>{{ t('pg.settings.workspace') }}</dt>
        <dd data-testid="account-workspace">{{ auth.account.workspace.name }}</dd>
      </dl>
      <button v-if="signedIn" type="button" class="settings__action" @click="signOut">{{ t('pg.settings.signOut') }}</button>
      <button
        v-else
        type="button"
        class="settings__action"
        :disabled="auth.status === 'signing-in'"
        @click="auth.signIn()"
      >
        {{ t('pg.settings.signIn') }}
      </button>
      <p class="settings__note">
        {{ t('pg.settings.note') }}
      </p>
    </section>
    <SyncPanel />
    <OrganizationPanel />
  </section>
</template>

<style scoped>
.settings {
  padding: var(--space-6);
  max-width: 40rem;
}
.settings__details {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--space-2) var(--space-4);
  margin: var(--space-4) 0;
}
.settings__details dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.settings__action {
  min-height: 44px;
  min-width: 44px;
  padding: 0 var(--space-4);
}
.settings__note {
  margin-top: var(--space-4);
  font-size: var(--text-sm, 0.9375rem);
}
</style>
