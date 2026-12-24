<script setup lang="ts">
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import { useI18n } from '@/shared/i18n/translate'
import type { MessageKey } from '@/shared/i18n/catalogue'

defineProps<{
  /** A completed two-aerodrome preparation can be turned into the flight back. */
  offered: boolean
  blocker: MessageKey | null
  /** Direction of the stored preparation that is not on screen. */
  holds: 'outbound' | 'return' | null
  status: MessageKey | null
  /** Route of the stored preparation that planning would replace, while the pilot is asked. */
  replaces: string | null
}>()
const emit = defineEmits<{ plan: []; replace: []; keep: []; switch: [] }>()
const { t } = useI18n()
</script>

<template>
  <div v-if="offered || holds || status" class="return-flight" data-testid="return-flight">
    <p v-if="offered && blocker" id="return-blocker">{{ t(blocker) }}</p>
    <div class="return-flight__actions">
      <button v-if="offered" type="button" data-testid="plan-return" :disabled="!!blocker" :aria-describedby="blocker ? 'return-blocker' : undefined" @click="emit('plan')">{{ t('mbp.return.plan') }}</button>
      <button v-if="holds" type="button" data-testid="switch-direction" @click="emit('switch')">{{ t(holds === 'outbound' ? 'mbp.return.showOutbound' : 'mbp.return.showReturn') }}</button>
    </div>
    <p role="status" data-testid="return-status">{{ status ? t(status) : '' }}</p>
    <ConfirmDialog
      :open="replaces !== null"
      :title="t('mbp.return.replaceTitle')"
      :message="t('mbp.return.replaceMessage', { route: replaces ?? '' })"
      :confirm-label="t('mbp.return.replaceConfirm')"
      @confirm="emit('replace')"
      @cancel="emit('keep')"
    />
  </div>
</template>

<style scoped>
.return-flight { margin-top: var(--space-4); }
.return-flight__actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
button { min-height: 44px; padding: var(--space-2) var(--space-4); }
p { line-height: 1.5; }
</style>
