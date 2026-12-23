<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import AdvancedSection from '@/shared/components/AdvancedSection.vue'
import type { MessageKey } from '@/shared/i18n/catalogue'
import { useI18n } from '@/shared/i18n/translate'
import { useAnnotationStore } from './annotation.store'
import { ANNOTATION_ANCHORS, AUTHOR_MAX, TEXT_MAX, warningAnchor, type AnnotationAnchor } from './annotations'

const { t } = useI18n()
const props = withDefaults(defineProps<{ aircraftId: string; performance?: boolean; warnings?: string[]; fold?: boolean }>(), { performance: false, fold: false })
/** Result names in the chosen language; a warning anchor carries the warning text itself. */
function anchorLabel(anchor: AnnotationAnchor): string {
  if (anchor.startsWith('warning:')) return t('fpx.anno.warning', { text: decodeURIComponent(anchor.split(':').slice(2).join(':')) })
  return t(`fpx.anno.${anchor}` as MessageKey)
}
const uid = `annotation-${useId()}`
const store = useAnnotationStore()
const scope = computed(() => props.performance ? 'performance' : 'mb')
const notes = computed(() => store.forAircraft(props.aircraftId).filter(n => n.anchor.startsWith('warning:') ? n.anchor.startsWith(`warning:${scope.value}:`) : props.performance ? n.anchor.endsWith('Distance') : !n.anchor.endsWith('Distance')))
const anchors = computed(() => {
  const results: { id: AnnotationAnchor; label: string }[] = ANNOTATION_ANCHORS.filter(a => props.performance ? a.id.endsWith('Distance') : !a.id.endsWith('Distance')).map(a => ({ id: a.id, label: anchorLabel(a.id) }))
  const warningIds = new Set([...(props.warnings ?? []).map(w => warningAnchor(scope.value, w)), ...notes.value.map(n => n.anchor).filter(a => a.startsWith('warning:'))])
  return [...results, ...Array.from(warningIds, id => ({ id, label: anchorLabel(id) }))]
})
const editingId = ref<string | null>(null)
const anchor = ref<AnnotationAnchor>(props.performance ? 'takeoffDistance' : 'takeoff')
const author = ref('')
const text = ref('')
const error = ref<string | null>(null)

const formOpen = ref(false)
const addButton = ref<HTMLButtonElement>()
const noteField = ref<HTMLTextAreaElement>()
const resultField = ref<HTMLSelectElement>()

function reset(): void { formOpen.value = false; editingId.value = null; text.value = ''; error.value = null }
// The pressed button leaves the DOM, so keyboard focus has to be handed on.
async function open(): Promise<void> { formOpen.value = true; await nextTick(); resultField.value?.focus() }
async function close(): Promise<void> { reset(); await nextTick(); addButton.value?.focus() }
watch(() => props.aircraftId, reset)
async function edit(id: string): Promise<void> {
  const n = notes.value.find(a => a.id === id)
  if (!n) return
  editingId.value = id; anchor.value = n.anchor; author.value = n.author; text.value = n.text; error.value = null
  formOpen.value = true; await nextTick(); noteField.value?.focus()
}
function save(): void {
  error.value = editingId.value
    ? store.update(editingId.value, author.value, text.value)
    : store.add(props.aircraftId, anchor.value, author.value, text.value)
  if (!error.value) void close()
}
</script>

<template>
  <component :is="fold ? AdvancedSection : 'div'" v-bind="fold ? { summary: t('fpx.anno.fold', { count: notes.length }), startOpen: notes.length > 0 } : {}">
  <section class="annotation-panel" :aria-label="t('fpx.anno.heading')" data-testid="annotation-panel">
    <h3>{{ t('fpx.anno.heading') }}</h3>
    <ul v-if="notes.length" class="annotation-panel__list">
      <li v-for="n in notes" :key="n.id" data-testid="annotation-item">
        <strong>{{ t('fpx.anno.itemTitle', { anchor: anchorLabel(n.anchor) }) }}</strong> · {{ n.author }} {{ t('fpx.anno.selfDeclared') }} · {{ n.updatedAt.slice(0, 16).replace('T', ' ') }} UTC
        <p>{{ n.text }}</p>
        <button type="button" :aria-label="t('fpx.anno.editAria', { anchor: anchorLabel(n.anchor), author: n.author })" @click="edit(n.id)">{{ t('fpx.anno.edit') }}</button>
        <button type="button" :aria-label="t('fpx.anno.deleteAria', { anchor: anchorLabel(n.anchor), author: n.author })" @click="store.remove(n.id)">{{ t('fpx.anno.delete') }}</button>
      </li>
    </ul>
    <p v-else>{{ t('fpx.anno.none') }}</p>
    <p v-if="store.persistError" role="alert">{{ t('fpx.anno.persistError') }}</p>
    <button v-if="!formOpen" ref="addButton" type="button" @click="open">{{ t('fpx.anno.add') }}</button>
    <form v-else class="annotation-panel__form" @submit.prevent="save">
      <p class="annotation-panel__hint">{{ t('fpx.anno.formHint') }}</p>
      <div>
        <span class="annotation-panel__label"><label :for="`${uid}-result`">{{ t('fpx.anno.result') }}</label><InfoPopover term="annotationResult" /></span>
        <select :id="`${uid}-result`" ref="resultField" v-model="anchor" :disabled="!!editingId">
          <option v-for="a in anchors" :key="a.id" :value="a.id">{{ a.label }}</option>
        </select>
      </div>
      <div>
        <span class="annotation-panel__label"><label :for="`${uid}-author`">{{ t('fpx.anno.author') }}</label><InfoPopover term="annotationAuthor" /></span>
        <input :id="`${uid}-author`" v-model="author" type="text" :maxlength="AUTHOR_MAX" autocomplete="off">
      </div>
      <div>
        <span class="annotation-panel__label"><label :for="`${uid}-note`">{{ t('fpx.anno.note') }}</label><InfoPopover term="annotationNote" /></span>
        <textarea :id="`${uid}-note`" ref="noteField" v-model="text" :maxlength="TEXT_MAX" rows="3" />
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
      <button type="submit">{{ editingId ? t('fpx.anno.saveNote') : t('fpx.anno.addNote') }}</button>
      <button type="button" @click="close">{{ t('fpx.anno.cancel') }}</button>
    </form>
  </section>
  </component>
</template>

<style scoped>
.annotation-panel { margin-top: 1rem; padding: 0.75rem; border: 1px dashed currentColor; border-radius: 6px; }
.annotation-panel__hint { font-size: 0.85em; }
.annotation-panel__list { padding-left: 1rem; }
.annotation-panel__form { display: grid; gap: 0.5rem; }
.annotation-panel__form > div { display: grid; gap: 0.25rem; }
.annotation-panel__label { display: flex; align-items: center; flex-wrap: wrap; }
.annotation-panel__form input, .annotation-panel__form select, .annotation-panel__form textarea { min-height: 44px; min-width: 0; max-width: 100%; }
.annotation-panel button { min-height: 44px; min-width: 44px; }
</style>
