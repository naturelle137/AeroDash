import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import { INFO_TERMS } from '@/shared/i18n/info-terms'
import TrainingReview from './TrainingReview.vue'
import { useTrainingStore } from './training.store'
import type { Review } from './use-review-status'

// REQ-UI-012
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

const TERMS = ['trainingRole', 'trainingName', 'trainingDecisionFile', 'trainingKeyCompare', 'annotationResult', 'annotationAuthor', 'annotationNote'] as const

describe('training and instructor note help texts', () => {
  it.each(TERMS)('%s has distinct English and German text', (id) => {
    expect(INFO_TERMS[id].de.explanation).not.toBe(INFO_TERMS[id].en.explanation)
    expect(INFO_TERMS[id].en.label).not.toBe(INFO_TERMS[id].de.label)
    for (const lang of ['en', 'de'] as const) expect(INFO_TERMS[id][lang].explanation).not.toMatch(/\b(approved|certified|zertifiziert|freigegeben)\b/i)
  })
  it('states that the key must be compared in person and that nothing is authenticated', () => {
    expect(INFO_TERMS.trainingKeyCompare.en.explanation).toMatch(/in person/)
    expect(INFO_TERMS.trainingKeyCompare.en.explanation).toMatch(/not an authenticated identity/)
    expect(INFO_TERMS.trainingKeyCompare.de.explanation).toMatch(/vor Ort/)
  })
  it('states that the decision file stays on the device', () => {
    expect(INFO_TERMS.trainingDecisionFile.en.explanation).toMatch(/offline and nothing is uploaded/)
    expect(INFO_TERMS.trainingDecisionFile.de.explanation).toMatch(/offline.*nichts hochgeladen/)
  })
})

function review(untrusted: boolean): Review {
  const decision = { body: { instructor: 'CRI Meyer', comment: '' } }
  return {
    status: ref(untrusted ? 'untrusted' : 'none'),
    record: ref(untrusted ? { decision } : null),
    planText: ref(''),
    fingerprint: ref('AAAA'),
  } as unknown as Review
}
const mountPanel = (untrusted = false) => mount(TrainingReview, {
  props: { plan: null, blocker: null, warnings: [], review: review(untrusted), applyPlan: async () => null, gateSave: () => {} },
})
const infoLabels = (view: ReturnType<typeof mount>) => view.findAll('button.info-popover__button').map(b => b.attributes('aria-label'))

describe('TrainingReview help', () => {
  it('labels stay exact and the role has an info toggle', () => {
    const view = mountPanel()
    expect(view.get('label[for="training-role"]').text()).toBe('My training role')
    expect(infoLabels(view)).toEqual(['Training role info'])
  })
  it('student sees name, decision file and key comparison help that opens', async () => {
    useTrainingStore().setProfile('student', 'Sam')
    const view = mountPanel(true)
    await view.vm.$nextTick()
    expect(view.get('label[for="training-name"]').text()).toBe('My name')
    expect(view.get('label[for="training-decision-file"]').text()).toBe('Open instructor decision')
    expect(infoLabels(view)).toEqual(['Training role info', 'Training name info', 'Instructor decision file info', 'Key comparison in person info'])
    const toggle = view.findAll('button.info-popover__button')[3]!
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(view.get('[role="note"]:not([style*="none"])').text()).toContain('in person')
  })
  it('shows no comparison help without a pending key', () => {
    useTrainingStore().setProfile('student', 'Sam')
    expect(infoLabels(mountPanel(false))).not.toContain('Key comparison in person info')
  })
})
