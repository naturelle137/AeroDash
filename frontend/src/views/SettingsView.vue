<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore, type AuthStatus } from '@/modules/sync/auth.store'
import { useWorkspaceStore } from '@/modules/sync/workspace.store'
import { useSigningStore } from '@/modules/sync/signing.store'
import SyncPanel from '@/modules/sync/SyncPanel.vue'
import OrganizationPanel from '@/modules/sync/OrganizationPanel.vue'

const auth = useAuthStore()
const workspaces = useWorkspaceStore()
const signing = useSigningStore()

function signOut(): void {
  auth.signOut()
  workspaces.forgetOrganizationData()
  signing.forget()
}

const STATUS_TEXT: Record<AuthStatus, string> = {
  'signed-out': 'You are not signed in.',
  'signing-in': 'Signing in…',
  'signed-in': 'You are signed in.',
  expired: 'Your sign-in expired. Sign in again to continue.',
  error: 'Sign-in failed. Try again.',
}
const statusText = computed(() => STATUS_TEXT[auth.status])
const signedIn = computed(() => auth.status === 'signed-in')
</script>

<template>
  <section class="settings">
    <h1>Settings</h1>
    <section class="settings__account" aria-labelledby="account-heading" data-testid="account-section">
      <h2 id="account-heading">Account</h2>
      <p data-testid="account-status" role="status">{{ statusText }}</p>
      <dl v-if="signedIn && auth.account" class="settings__details">
        <dt>Signed in as</dt>
        <dd data-testid="account-name">
          {{ auth.account.user.displayName ?? auth.account.user.email ?? 'Pilot' }}
        </dd>
        <dt>Workspace</dt>
        <dd data-testid="account-workspace">{{ auth.account.workspace.name }}</dd>
      </dl>
      <button v-if="signedIn" type="button" class="settings__action" @click="signOut">Sign out</button>
      <button
        v-else
        type="button"
        class="settings__action"
        :disabled="auth.status === 'signing-in'"
        @click="auth.signIn()"
      >
        Sign in
      </button>
      <p class="settings__note">
        Signing out removes the offline copy of organization aircraft from this device. Signing in does not upload your local fleet; synchronisation is off until you switch it on below. AeroDash works the same offline and without an account.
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
