import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import { STORAGE_KEY, parseStored, validateDraft } from './annotations'
import { useAnnotationStore } from './annotation.store'
import AnnotationPanel from './AnnotationPanel.vue'

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

const openForm = (wrapper: VueWrapper) => wrapper.findAll('button').find(b => b.text() === 'Add instructor note')!.trigger('click')

describe('annotation validation and storage', () => {
  it('requires author and text within limits', () => {
    expect(validateDraft('', 'x')).toEqual({ key: 'svc.note.authorRequired' })
    expect(validateDraft('A', '  ')).toEqual({ key: 'svc.note.textRequired' })
    expect(validateDraft('A', 'x'.repeat(501))).toEqual({ key: 'svc.note.textTooLong', params: { max: 500 } })
    expect(validateDraft('A', 'ok')).toBeNull()
  })
  it('drops malformed stored entries and survives corrupt JSON', () => {
    expect(parseStored('{not json')).toEqual([])
    expect(parseStored(JSON.stringify([{ id: 1 }, null, 'x']))).toEqual([])
  })
  it('adds, edits, deletes and persists per aircraft', () => {
    const store = useAnnotationStore()
    expect(store.add('ac1', 'takeoff', ' CRI ', ' Watch the aft CG ')).toBeNull()
    expect(store.add('ac2', 'zeroFuel', 'CRI', 'Other')).toBeNull()
    expect(store.add('ac1', 'takeoff', '', 'x')).not.toBeNull()
    const [note] = store.forAircraft('ac1')
    expect(note).toMatchObject({ author: 'CRI', text: 'Watch the aft CG' })
    expect(store.update(note!.id, 'CRI', 'Edited')).toBeNull()
    expect(parseStored(localStorage.getItem(STORAGE_KEY))).toHaveLength(2)
    setActivePinia(createPinia())
    expect(useAnnotationStore().forAircraft('ac1')[0]!.text).toBe('Edited')
    useAnnotationStore().remove(note!.id)
    expect(useAnnotationStore().forAircraft('ac1')).toEqual([])
    expect(useAnnotationStore().forAircraft('ac2')).toHaveLength(1)
  })
})

describe('AnnotationPanel', () => {
  it('keeps the form and explanation behind "Add instructor note" until pressed, and closes on cancel and save', async () => {
    const wrapper = mount(AnnotationPanel, { props: { aircraftId: 'ac1' }, attachTo: document.body })
    expect(wrapper.text()).toContain('No instructor notes for this aircraft.')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('self-declared')
    await openForm(wrapper)
    expect(document.activeElement).toBe(wrapper.get('select').element)
    expect(wrapper.get('form').text()).toContain('self-declared and unverified')
    await wrapper.findAll('button').find(b => b.text() === 'Cancel')!.trigger('click')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(document.activeElement?.textContent).toBe('Add instructor note')
    await openForm(wrapper)
    await wrapper.get('input').setValue('CRI')
    await wrapper.get('textarea').setValue('Check CG')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.get('[data-testid="annotation-item"]').text()).toContain('Check CG')
    wrapper.unmount()
  })
  it('closes an open form when the aircraft changes', async () => {
    const wrapper = mount(AnnotationPanel, { props: { aircraftId: 'ac1' } })
    await openForm(wrapper)
    await wrapper.setProps({ aircraftId: 'ac2' })
    expect(wrapper.find('form').exists()).toBe(false)
  })
  it('shows a storage failure after the form has closed', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    const wrapper = mount(AnnotationPanel, { props: { aircraftId: 'ac1' } })
    await openForm(wrapper)
    await wrapper.get('input').setValue('CRI')
    await wrapper.get('textarea').setValue('Check CG')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toContain('could not be saved')
    setItem.mockRestore()
  })
  it('shows attributed notes as distinct from system warnings and supports add, edit, delete', async () => {
    const wrapper = mount(AnnotationPanel, { props: { aircraftId: 'ac1' } })
    await openForm(wrapper)
    await wrapper.get('input').setValue('CRI Meyer')
    await wrapper.get('textarea').setValue('Aft CG migration')
    await wrapper.get('form').trigger('submit')
    const item = wrapper.get('[data-testid="annotation-item"]')
    expect(item.text()).toContain('Instructor note on Takeoff')
    expect(item.text()).toContain('CRI Meyer (self-declared)')
    await openForm(wrapper)
    expect(wrapper.text()).toContain('never clears or changes a system warning')
    await item.findAll('button')[0]!.trigger('click')
    await wrapper.get('textarea').setValue('Edited text')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[data-testid="annotation-item"]').text()).toContain('Edited text')
    await wrapper.get('[data-testid="annotation-item"]').findAll('button')[1]!.trigger('click')
    expect(wrapper.findAll('[data-testid="annotation-item"]')).toHaveLength(0)
  })
  it('rejects an empty note with a visible error', async () => {
    const wrapper = mount(AnnotationPanel, { props: { aircraftId: 'ac1' } })
    await openForm(wrapper)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toMatch(/author/i)
  })
})

  it('isolates performance anchors and aircraft across reload and editing', async () => {
    const store = useAnnotationStore()
    store.add('ac1', 'takeoff', 'CRI', 'CG note')
    store.add('ac1', 'takeoffDistance', 'CRI', 'Takeoff note')
    store.add('ac1', 'landingDistance', 'CRI', 'Landing note')
    store.add('ac2', 'landingDistance', 'Other', 'Other aircraft')
    setActivePinia(createPinia())
    const wrapper = mount(AnnotationPanel, { props: { aircraftId: 'ac1', performance: true } })
    expect(wrapper.text()).toContain('Takeoff note')
    expect(wrapper.text()).toContain('Landing note')
    expect(wrapper.text()).not.toContain('CG note')
    expect(wrapper.text()).not.toContain('Other aircraft')
    await wrapper.get('[data-testid="annotation-item"] button').trigger('click')
    await wrapper.get('textarea').setValue('Updated distance')
    await wrapper.get('form').trigger('submit')
    expect(parseStored(localStorage.getItem(STORAGE_KEY)).find(n => n.anchor === 'takeoffDistance')?.text).toBe('Updated distance')
    await wrapper.get('[data-testid="annotation-item"] button[aria-label^="Delete"]').trigger('click')
    expect(wrapper.text()).not.toContain('Updated distance')
  })

it('retains distinct warning snapshots per aircraft and allows editing after the warning disappears', async () => {
  const wrapper = mount(AnnotationPanel, { props: { aircraftId: 'ac1', warnings: ['CRIT-1 · MTOM Exceeded', 'WARN-2 · CG limit'] } })
  await openForm(wrapper)
  const options = wrapper.get('select').findAll('option')
  await wrapper.get('select').setValue(options.find(o => o.text().includes('MTOM Exceeded'))!.element.value)
  await wrapper.get('input').setValue('Instructor')
  await wrapper.get('textarea').setValue('Review loading')
  await wrapper.get('form').trigger('submit')
  expect(wrapper.text()).toContain('Warning: CRIT-1 · MTOM Exceeded')
  await wrapper.setProps({ warnings: ['WARN-2 · CG limit'] })
  await wrapper.get('[data-testid="annotation-item"] button').trigger('click')
  await wrapper.get('textarea').setValue('Recheck loading')
  await wrapper.get('form').trigger('submit')
  setActivePinia(createPinia())
  expect(useAnnotationStore().forAircraft('ac1')[0]?.text).toBe('Recheck loading')
  expect(useAnnotationStore().forAircraft('ac2')).toEqual([])
  expect(parseStored(localStorage.getItem(STORAGE_KEY))).toHaveLength(1)
})

describe('AnnotationPanel fold', () => {
  it('folds into a collapsed "Instructor notes (0)" fold and opens when notes exist', async () => {
    const empty = mount(AnnotationPanel, { props: { aircraftId: 'ac1', fold: true } })
    expect(empty.find('summary').text()).toBe('Instructor notes (0)')
    expect(empty.find('details').element.open).toBe(false)
    useAnnotationStore().add('ac1', 'takeoff', 'CRI', 'Watch the aft CG')
    const filled = mount(AnnotationPanel, { props: { aircraftId: 'ac1', fold: true } })
    expect(filled.find('summary').text()).toBe('Instructor notes (1)')
    expect(filled.find('details').element.open).toBe(true)
    expect(filled.find('[data-testid="annotation-item"]').text()).toContain('Watch the aft CG')
  })
})

// REQ-UI-012
describe('AnnotationPanel help', () => {
  it('gives Result, Author and Note an exact label and an info toggle', async () => {
    const wrapper = mount(AnnotationPanel, { props: { aircraftId: 'ac1' } })
    await openForm(wrapper)
    expect(wrapper.findAll('form label').map(l => l.text())).toEqual(['Result', 'Author', 'Note'])
    expect(wrapper.findAll('button.info-popover__button').map(b => b.attributes('aria-label'))).toEqual(['Note result info', 'Note author info', 'Note text info'])
    for (const label of wrapper.findAll('form label')) {
      const control = wrapper.get(`#${label.attributes('for')}`)
      expect(['SELECT', 'INPUT', 'TEXTAREA']).toContain(control.element.tagName)
    }
    const toggle = wrapper.findAll('button.info-popover__button')[1]!
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
  })
})
