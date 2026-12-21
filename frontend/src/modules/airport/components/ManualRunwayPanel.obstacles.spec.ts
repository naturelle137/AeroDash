import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { MANUAL_RUNWAY_STORAGE_KEY } from '../services/manual-runway.repository'
import ManualRunwayPanel from './ManualRunwayPanel.vue'

// Synthetic runway and obstacles; not a real aerodrome.
const runwayFields = {
  '#manual-runway-icao': 'TEST', '#manual-runway-designator': '27', '#manual-runway-tora-unit': 'm', '#manual-runway-tora': '800',
  '#manual-runway-lda': '800', '#manual-runway-lda-unit': 'm', '#manual-runway-elevation': '100', '#manual-runway-elevation-unit': 'ft',
  '#manual-runway-surface-type': 'paved', '#manual-runway-surface-condition': 'dry',
}
async function fillRunway(view: VueWrapper) {
  for (const [selector, value] of Object.entries(runwayFields)) await view.get(selector).setValue(value)
}
async function addObstacle(view: VueWrapper, index: number, values: { description: string; height: string; reference: string; distance: string }) {
  await view.findAll('button').find(button => button.text() === 'Add obstacle')!.trigger('click')
  const row = view.findAll('[data-obstacle-editor]')[index]!
  await row.get('input[id$="-description"]').setValue(values.description)
  await row.get('input[id$="-height"]').setValue(values.height)
  await row.get('select[id$="-height-unit"]').setValue('ft')
  await row.get('select[id$="-reference"]').setValue(values.reference)
  await row.get('input[id$="-distance"]').setValue(values.distance)
  await row.get('select[id$="-distance-unit"]').setValue('m')
}
const stored = () => JSON.parse(localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY)!)

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()) })

describe('ManualRunwayPanel obstacles', () => {
  it('saves two obstacles once, restores them after reload, and edits and deletes them', async () => {
    const view = mount(ManualRunwayPanel)
    await fillRunway(view)
    await addObstacle(view, 0, { description: 'Tree line', height: '50', reference: 'aerodrome', distance: '600' })
    await addObstacle(view, 1, { description: 'Mast', height: '400', reference: 'amsl', distance: '1200' })
    await view.get('form').trigger('submit')
    expect(stored().schemaVersion).toBe(8)
    expect(stored().runway.obstacles.map((o: { description: string }) => o.description)).toEqual(['Tree line', 'Mast'])
    expect(stored().runway.obstacles[1].height).toEqual({ value: 400, unit: 'ft', reference: 'amsl' })
    view.unmount()

    setActivePinia(createPinia())
    const reloaded = mount(ManualRunwayPanel)
    const rows = reloaded.findAll('[data-obstacle-editor]')
    expect(rows).toHaveLength(2)
    expect((rows[0]!.get('input[id$="-description"]').element as HTMLInputElement).value).toBe('Tree line')
    await rows[0]!.get('input[id$="-height"]').setValue('60')
    await reloaded.findAll('button').find(button => button.text() === 'Delete obstacle 2')!.trigger('click')
    await reloaded.get('form').trigger('submit')
    expect(stored().runway.obstacles).toHaveLength(1)
    expect(stored().runway.obstacles[0].height.value).toBe(60)
    await reloaded.findAll('button').find(button => button.text() === 'Delete obstacle 1')!.trigger('click')
    await reloaded.get('form').trigger('submit')
    expect(stored().runway.obstacles).toBeUndefined()
    reloaded.unmount()
  })

  it.each(['', 'abc', 'Infinity', '-3', '0'])('rejects height "%s" at the field and does not save', async (height) => {
    const view = mount(ManualRunwayPanel)
    await fillRunway(view)
    await addObstacle(view, 0, { description: 'Tree line', height, reference: 'aerodrome', distance: '600' })
    await view.get('form').trigger('submit')
    expect(localStorage.getItem(MANUAL_RUNWAY_STORAGE_KEY)).toBeNull()
    expect(view.get('input[id$="-height"]').attributes('aria-invalid')).toBe('true')
    expect(view.find('.obstacles .field-error').exists()).toBe(true)
    view.unmount()
  })
})
