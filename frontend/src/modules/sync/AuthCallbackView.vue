<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from '@/shared/i18n/translate'
import { useAuthStore } from './auth.store'

const { t } = useI18n()
const auth = useAuthStore()
const router = useRouter()

onMounted(async () => {
  if (!auth.enabled) return router.replace('/')
  await auth.handleCallback(window.location.href)
  await router.replace('/settings')
})
</script>

<template>
  <section class="auth-callback" role="status">
    <p>{{ t('sync.callback.signingIn') }}</p>
  </section>
</template>

<style scoped>
.auth-callback {
  padding: var(--space-6);
}
</style>
