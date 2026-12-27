<script setup lang="ts">
import { useI18n } from '@/shared/i18n/translate'
import DisclaimerBody from '@/shared/components/DisclaimerBody.vue'
import DisclaimerLanguageSwitch from '@/shared/components/DisclaimerLanguageSwitch.vue'
import HelpLinks from '@/shared/components/HelpLinks.vue'
import { useAppVersionStore } from '@/stores/app-version.store'

const { t } = useI18n()
const version = useAppVersionStore()
const releaseDate = __RELEASE_DATE__
</script>

<template>
  <section class="about">
    <h1>{{ t('pg.about.title') }}</h1>
    <dl>
      <dt>{{ t('pg.about.version') }}</dt>
      <dd>{{ `v${version.currentVersion}` }}</dd>
      <dt>{{ t('pg.about.releaseDate') }}</dt>
      <dd>{{ releaseDate ?? t('pg.about.unknown') }}</dd>
    </dl>
    <h2>{{ t('pg.about.disclaimer') }}</h2>
    <div class="about__disclaimer" data-testid="about-disclaimer">
      <DisclaimerLanguageSwitch />
      <DisclaimerBody />
    </div>
    <h2>{{ t('pg.about.help') }}</h2>
    <HelpLinks />
  </section>
</template>

<style scoped>
.about {
  padding: var(--space-6);
}

.about__disclaimer {
  max-width: 40rem;
  font-size: var(--text-sm, 0.9375rem);
  line-height: 1.6;
}
dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--space-3) var(--space-6);
}
dt {
  font-weight: 600;
}
dd {
  margin: 0;
}
</style>
