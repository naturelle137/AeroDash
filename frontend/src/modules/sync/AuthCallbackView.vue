<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from './auth.store'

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
    <p>Signing in…</p>
  </section>
</template>

<style scoped>
.auth-callback {
  padding: var(--space-6);
}
</style>
