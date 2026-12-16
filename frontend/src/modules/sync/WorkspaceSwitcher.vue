<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from './auth.store'
import { ROLE_LABEL, useWorkspaceStore } from './workspace.store'

const auth = useAuthStore()
const workspaces = useWorkspaceStore()

const PERSONAL = ''
const visible = computed(() => auth.enabled && workspaces.organizations.length > 0)
const model = computed({
  get: () => workspaces.activeId ?? PERSONAL,
  set: (id: string) => workspaces.select(id === PERSONAL ? null : id),
})
</script>

<template>
  <div v-if="visible" class="workspace-switcher">
    <label for="workspace-select">Workspace</label>
    <select id="workspace-select" v-model="model" data-testid="workspace-switcher">
      <option :value="PERSONAL">Personal workspace (this device)</option>
      <option v-for="ws in workspaces.organizations" :key="ws.id" :value="ws.id">
        {{ ws.name }} ({{ ROLE_LABEL[ws.role] }})
      </option>
    </select>
  </div>
</template>

<style scoped>
.workspace-switcher {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}
.workspace-switcher select {
  min-height: 44px;
  max-width: 100%;
  min-width: 0;
  flex: 1 1 16rem;
}
</style>
