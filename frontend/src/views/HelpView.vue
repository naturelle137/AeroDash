<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from '@/shared/i18n/translate'
import GuideText from '@/shared/components/GuideText.vue'
import { parseMarkdown, type Block } from '@/shared/utils/markdown'

const route = useRoute()
const { t, locale } = useI18n()
// An explicit ?lang= wins (the in-guide language links); otherwise the app language decides.
const german = computed(() => {
  const requested = route.query.lang
  return requested === 'de' || requested === 'en' ? requested === 'de' : locale.value === 'de'
})
const file = computed(() => (german.value ? '/user-guide-DE.md' : '/user-guide.md'))
const blocks = ref<Block[]>([])
const failed = ref(false)

async function scrollToSection(): Promise<void> {
  await nextTick()
  if (route.hash) document.getElementById(route.hash.slice(1))?.scrollIntoView()
}

watch(
  file,
  async (url) => {
    blocks.value = []
    failed.value = false
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const text = await response.text()
      // The language may have changed while this request was pending.
      if (url !== file.value) return
      blocks.value = parseMarkdown(text)
      await scrollToSection()
    } catch {
      if (url === file.value) failed.value = true
    }
  },
  { immediate: true },
)
watch(() => route.hash, scrollToSection)
</script>

<template>
  <article class="help" :lang="german ? 'de' : 'en'">
    <p v-if="failed" role="alert">
      {{ t(german ? 'home.help.failedDe' : 'home.help.failedEn') }}
    </p>
    <template v-for="(block, index) in blocks" :key="index">
      <component :is="`h${block.level}`" v-if="block.kind === 'heading'" :id="block.id">
        <GuideText :parts="block.inline" />
      </component>
      <p v-else-if="block.kind === 'paragraph'"><GuideText :parts="block.inline" /></p>
      <table v-else>
        <thead>
          <tr><th v-for="title in block.head" :key="title" scope="col">{{ title }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="(row, r) in block.rows" :key="r">
            <td v-for="(cell, c) in row" :key="c" :data-label="block.head[c]"><GuideText :parts="cell" /></td>
          </tr>
        </tbody>
      </table>
    </template>
  </article>
</template>

<style scoped>
.help {
  max-width: 900px;
  margin: 0 auto;
  padding: var(--space-6);
  line-height: 1.6;
  overflow-wrap: break-word;
}
h1,
h2 {
  line-height: 1.25;
  scroll-margin-top: calc(var(--nav-header-height) + var(--space-4));
}
.help :deep(a) {
  color: var(--color-primary);
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-sm);
}
th,
td {
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  text-align: left;
  vertical-align: top;
}
/* Codes stay on one line; four columns do not fit a phone, so rows stack. */
td:first-child :deep(code) {
  white-space: nowrap;
}
@media (max-width: 767px) {
  thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  tr,
  td {
    display: block;
  }
  tr {
    margin-bottom: var(--space-4);
    border: 1px solid var(--color-border);
  }
  td {
    border: 0;
  }
  td:not(:first-child)::before {
    content: attr(data-label);
    display: block;
    font-weight: 600;
  }
}
</style>
