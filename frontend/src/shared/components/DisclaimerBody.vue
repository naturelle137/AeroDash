<script setup lang="ts">
import { computed } from 'vue'

import { DISCLAIMER_GATE_TEXT } from '../disclaimer/disclaimer-gate-text'
import { useDisclaimerLanguage } from '../disclaimer/useDisclaimerLanguage'

const { language } = useDisclaimerLanguage()
const brand = 'AeroDash'
const DISCLAIMER_FILE = 'DISCLAIMER.md'
const text = computed(() => DISCLAIMER_GATE_TEXT[language.value])
</script>

<template>
  <div :lang="language" class="disclaimer-body">
    <p class="disclaimer-gate__lede">
      <strong>{{ text.lede }}</strong>
    </p>

    <p>
      {{ text.intro[0] }}<strong>{{ text.intro[1] }}</strong
      >{{ text.intro[2] }}
    </p>

    <ul class="disclaimer-gate__list">
      <li v-for="(item, index) in text.items" :key="index">
        <template v-if="item.strongFirst"
          ><strong v-if="item.strong">{{ item.strong }}</strong
          >{{ item.rest }}</template
        >
        <template v-else
          >{{ brand }} <strong>{{ item.strong }}</strong
          >{{ item.rest }}</template
        >
      </li>
    </ul>

    <p class="disclaimer-gate__legal">
      {{ text.fullText }}
      <a href="/DISCLAIMER.md" target="_blank" rel="noopener">{{ DISCLAIMER_FILE }}</a>
      ·
      <a href="/LICENSE.txt" target="_blank" rel="noopener">{{ text.licence }}</a>
    </p>
  </div>
</template>

<style scoped>
.disclaimer-body p {
  margin: 0 0 var(--space-3, 0.75rem);
}
.disclaimer-gate__lede {
  font-size: var(--text-base, 1rem);
  text-align: center;
}
.disclaimer-gate__list {
  margin: 0 0 var(--space-4, 1rem);
  padding-left: var(--space-5, 1.5rem);
}
.disclaimer-gate__list li {
  margin-bottom: var(--space-2, 0.5rem);
}
.disclaimer-gate__legal {
  margin-top: var(--space-4, 1rem);
  font-size: var(--text-xs, 0.8125rem);
  color: var(--color-text-secondary, #4b5563);
  text-align: center;
}
.disclaimer-gate__legal a {
  color: inherit;
  text-decoration: underline;
  display: inline-block;
  min-height: 44px;
  line-height: 44px;
}
</style>
