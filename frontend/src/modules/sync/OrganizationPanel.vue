<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAuthStore } from './auth.store'
import {
  addMember,
  changeMemberRole,
  createOrganization,
  listMembers,
  removeMember,
  ORG_ROLES,
  OrgAdminError,
  type OrgMember,
  type OrgRole,
} from './org-admin.service'
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { useWorkspaceStore } from './workspace.store'

const { t } = useI18n()
const auth = useAuthStore()
const workspaces = useWorkspaceStore()

const visible = computed(() => auth.enabled && auth.status === 'signed-in')
// The server decides every permission; the role only decides what is offered here.
const adminOrgs = computed(() => workspaces.organizations.filter((w) => w.role === 'admin'))

const newOrgName = ref('')
const selectedId = ref('')
const members = ref<OrgMember[] | null>(null)
const memberEmail = ref('')
const memberRole = ref<OrgRole>('member')
const confirmRemove = ref<string | null>(null)
const busy = ref(false)
/** Held as a catalogue key plus values, so a language switch re-words the shown message. */
const message = ref<{ kind: 'error' | 'success'; key: MessageKey; params?: Record<string, string> } | null>(null)
const roleLabel = (r: OrgRole): string => t(`sync.role.${r}`)
/** Answers of an earlier organization selection or request are dropped. */
let generation = 0

const selected = computed(() => adminOrgs.value.find((w) => w.id === selectedId.value) ?? null)

function report(err: unknown): void {
  message.value = { kind: 'error', key: err instanceof OrgAdminError ? (`sync.org.err.${err.code}` as MessageKey) : 'sync.org.msg.failed' }
}

async function loadMembers(): Promise<void> {
  const gen = ++generation
  const id = selectedId.value
  if (!id) {
    members.value = null
    return
  }
  try {
    const list = await listMembers(id)
    if (gen === generation) members.value = list
  } catch (err) {
    if (gen !== generation) return
    report(err)
  }
}

watch(
  adminOrgs,
  (orgs) => {
    if (!orgs.some((w) => w.id === selectedId.value)) {
      selectedId.value = orgs[0]?.id ?? ''
      members.value = null
      confirmRemove.value = null
    }
  },
  { immediate: true },
)
watch(
  selectedId,
  () => {
    members.value = null
    confirmRemove.value = null
    void loadMembers()
  },
  { immediate: true },
)

/** Runs one change; on failure the list stays as it was and the reason is shown. */
async function run(action: () => Promise<void>, success: { key: MessageKey; params?: Record<string, string> }, refreshAccess = false): Promise<boolean> {
  if (busy.value) return false
  busy.value = true
  message.value = null
  try {
    await action()
  } catch (err) {
    report(err)
    busy.value = false
    return false
  }
  message.value = { kind: 'success', ...success }
  busy.value = false
  if (refreshAccess) await workspaces.refresh()
  await loadMembers()
  return true
}

async function create(): Promise<void> {
  const name = newOrgName.value.trim()
  if (!name || busy.value) return
  busy.value = true
  message.value = null
  try {
    const ws = await createOrganization(name)
    newOrgName.value = ''
    await workspaces.refresh()
    selectedId.value = ws.id
    message.value = { kind: 'success', key: 'sync.org.msg.created', params: { name: ws.name } }
  } catch (err) {
    report(err)
  } finally {
    busy.value = false
  }
}

async function add(): Promise<void> {
  const email = memberEmail.value.trim()
  if (!selected.value || !email) return
  const ok = await run(() => addMember(selected.value!.id, email, memberRole.value), { key: 'sync.org.msg.added', params: { email, role: roleLabel(memberRole.value) } })
  if (ok) memberEmail.value = ''
}

async function setRole(member: OrgMember, event: Event): Promise<void> {
  const target = event.target as HTMLSelectElement
  const role = target.value as OrgRole
  if (!selected.value || role === member.role) return
  const own = member.userId === auth.account?.user.id
  const ok = await run(() => changeMemberRole(selected.value!.id, member.userId, role), { key: 'sync.org.msg.roleChanged', params: { name: label(member), role: roleLabel(role) } }, own)
  // A refused change must not leave the control showing a role the server did not accept.
  if (!ok) target.value = member.role
}

async function remove(member: OrgMember): Promise<void> {
  if (!selected.value) return
  confirmRemove.value = null
  const own = member.userId === auth.account?.user.id
  await run(() => removeMember(selected.value!.id, member.userId), { key: 'sync.org.msg.removed', params: { name: label(member) } }, own)
}

const label = (m: OrgMember): string => m.displayName ?? m.email ?? m.userId
</script>

<template>
  <section v-if="visible" class="org-panel" aria-labelledby="org-heading" data-testid="org-panel">
    <h2 id="org-heading">{{ t('sync.org.title') }}</h2>

    <div
      v-if="message"
      class="org-panel__message"
      :class="`org-panel__message--${message.kind}`"
      :role="message.kind === 'error' ? 'alert' : 'status'"
      data-testid="org-message"
    >
      <span><strong>{{ message.kind === 'error' ? t('sync.org.error') : t('sync.org.done') }}:</strong> {{ t(message.key, message.params) }}</span>
      <button type="button" class="org-panel__button" @click="message = null">{{ t('sync.org.dismiss') }}</button>
    </div>

    <form class="org-panel__row" data-testid="org-create" @submit.prevent="create">
      <label for="org-name">{{ t('sync.org.newName') }}</label>
      <div class="org-panel__field">
        <input id="org-name" v-model="newOrgName" type="text" maxlength="120" autocomplete="off" data-testid="org-name" />
        <button type="submit" class="org-panel__button" :disabled="busy || newOrgName.trim() === ''" data-testid="org-create-submit">
          {{ t('sync.org.create') }}
        </button>
      </div>
      <p class="org-panel__note">{{ t('sync.org.createNote') }}</p>
    </form>

    <div v-if="adminOrgs.length > 0" class="org-panel__members" data-testid="org-members">
      <div class="org-panel__row">
        <label for="org-select">{{ t('sync.org.manage') }}</label>
        <select id="org-select" v-model="selectedId" class="org-panel__select" data-testid="org-select" @change="message = null">
          <option v-for="ws in adminOrgs" :key="ws.id" :value="ws.id">{{ ws.name }}</option>
        </select>
      </div>

      <p v-if="members === null" role="status">{{ t('sync.org.loading') }}</p>
      <ul v-else class="org-panel__list" data-testid="org-member-list">
        <li v-for="m in members" :key="m.userId" class="org-panel__member" data-testid="org-member">
          <span class="org-panel__who">
            <strong>{{ m.displayName ?? m.email ?? m.userId }}</strong>
            <span v-if="m.displayName && m.email" class="org-panel__email">{{ m.email }}</span>
          </span>
          <label class="org-panel__role">
            <span class="org-panel__sr">{{ t('sync.org.roleOf', { name: label(m) }) }}</span>
            <select :value="m.role" :disabled="busy" data-testid="org-role" @change="setRole(m, $event)">
              <option v-for="r in ORG_ROLES" :key="r" :value="r">{{ roleLabel(r) }}</option>
            </select>
          </label>
          <span v-if="confirmRemove === m.userId" class="org-panel__confirm">
            <button type="button" class="org-panel__button" :disabled="busy" data-testid="org-remove-confirm" @click="remove(m)">
              {{ t('sync.org.confirmRemove', { name: label(m) }) }}
            </button>
            <button type="button" class="org-panel__button" @click="confirmRemove = null">{{ t('sync.org.cancel') }}</button>
          </span>
          <button v-else type="button" class="org-panel__button" :disabled="busy" data-testid="org-remove" @click="confirmRemove = m.userId">
            {{ t('sync.org.remove') }}<span class="org-panel__sr"> {{ label(m) }}</span>
          </button>
        </li>
      </ul>

      <form class="org-panel__row" data-testid="org-add" @submit.prevent="add">
        <label for="org-member-email">{{ t('sync.org.addByEmail') }}</label>
        <div class="org-panel__field">
          <input id="org-member-email" v-model="memberEmail" type="email" autocomplete="off" data-testid="org-member-email" />
          <label class="org-panel__role">
            <span class="org-panel__sr">{{ t('sync.org.roleOfNew') }}</span>
            <select v-model="memberRole" data-testid="org-member-role">
              <option v-for="r in ORG_ROLES" :key="r" :value="r">{{ roleLabel(r) }}</option>
            </select>
          </label>
          <button type="submit" class="org-panel__button" :disabled="busy || memberEmail.trim() === ''" data-testid="org-add-submit">{{ t('sync.org.addMember') }}</button>
        </div>
        <p class="org-panel__note">{{ t('sync.org.addNote') }}</p>
      </form>
    </div>
  </section>
</template>

<style scoped>
.org-panel {
  margin-top: var(--space-6);
}
.org-panel__row {
  display: grid;
  gap: var(--space-2);
  margin: var(--space-4) 0;
}
.org-panel__field {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.org-panel input[type='text'],
.org-panel input[type='email'] {
  flex: 1 1 14rem;
  min-width: 0;
  min-height: 44px;
}
.org-panel select {
  min-height: 44px;
  min-width: 0;
  max-width: 100%;
}
.org-panel__select {
  width: 100%;
}
.org-panel__button {
  min-height: 44px;
  min-width: 44px;
  padding: 0 var(--space-4);
}
.org-panel__list {
  list-style: none;
  margin: var(--space-4) 0;
  padding: 0;
  display: grid;
  gap: var(--space-3);
}
.org-panel__member {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  padding: var(--space-3);
  border: 1px solid currentColor;
}
.org-panel__who {
  display: grid;
  flex: 1 1 12rem;
  min-width: 0;
  overflow-wrap: anywhere;
}
.org-panel__email {
  font-size: var(--text-sm, 0.9375rem);
}
.org-panel__confirm {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.org-panel__message {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3);
  border: 2px solid currentColor;
  overflow-wrap: anywhere;
}
.org-panel__message--error {
  border-width: 3px;
}
.org-panel__note {
  font-size: var(--text-sm, 0.9375rem);
}
.org-panel__role {
  position: relative;
}
.org-panel__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
