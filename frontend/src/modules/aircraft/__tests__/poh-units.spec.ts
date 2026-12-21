/**
 * Declaring the POH mass and arm unit in the Fleet wizard and editor.
 * All aircraft numbers are synthetic.
 */

import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'
import { mapFleetProfileToContext } from '@/modules/mass-balance/services/fleet-profile.mapper'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import IdentitySection, { type IdentityFields } from '../components/IdentitySection.vue'
import EnvelopeSection from '../components/EnvelopeSection.vue'
import LoadPointsSection from '../components/LoadPointsSection.vue'
import WeighingReportsSection from '../components/WeighingReportsSection.vue'
import { _resetFleetDbHandleForTest } from '../services/fleet.repository'
import { exportProfileToJson, importProfileFromJson } from '../services/profile.import'
import { composeSourceUnit, declaredSourceUnit, hasSourceUnitValues } from '../services/source-unit-labels'
import { useFleetStore } from '../stores/fleet.store'
import AircraftProfileEditorView from '../views/AircraftProfileEditorView.vue'
import AircraftProfileWizardView from '../views/AircraftProfileWizardView.vue'

const categories: AircraftProfile['certificationCategories'] = [{
  category: 'Normal', mtom: 2000, maxZeroFuelMass: null, graphType: 'arm',
  envelope: [
    { armOrMoment: 30, mass: 1000 }, { armOrMoment: 30, mass: 2000 },
    { armOrMoment: 50, mass: 2000 }, { armOrMoment: 50, mass: 1000 },
  ],
}]
const weighing: AircraftProfile['weighingReports'] = [
  { bem: 1200, emptyCg: 38, weighingDate: '2025-01-01', validFrom: '2025-01-01' },
]
const stations: AircraftProfile['loadPoints'] = [{
  name: 'Seats', kind: 'occupant', arm: 44, armLookup: [], operationalLimit: null,
  defaultQuantity: 300, unit: 'lb', allowableCategories: null, fuelTank: null,
}]
const profileData = {
  registration: 'D-SYNT', manufacturer: 'Synthetic', model: 'Fixture', icaoTypeDesignator: 'ZZZZ',
  sourceUnit: 'lb-in', referenceDatumDescription: 'Synthetic datum', referenceDatumLocation: 'Station 0',
  shareCode: null, certificationCategories: categories, weighingReports: weighing, loadPoints: stations,
  passengerProfiles: [], powertrain: 'combustion' as const,
}

const wrappers: VueWrapper[] = []

beforeEach(() => {
  Object.defineProperty(globalThis, 'indexedDB', { value: new IDBFactory(), writable: true, configurable: true })
  _resetFleetDbHandleForTest()
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => {
  wrappers.splice(0).forEach((w) => w.unmount())
  document.body.innerHTML = ''
})

const body = () => new DOMWrapper(document.body)
const select = (w: VueWrapper, id: string) => w.get<HTMLSelectElement>(`select[id$="-${id}"]`)
async function choose(label: string) {
  await body().findAll('.action-choice__btn').find((b) => b.text() === label)!.trigger('click')
}

function identity(sourceUnit: string, hasUnitValues = false) {
  const modelValue: IdentityFields = {
    registration: '', manufacturer: '', model: '', icaoTypeDesignator: '', sourceUnit,
    referenceDatumDescription: '', referenceDatumLocation: '', powertrain: 'combustion', shareCode: null,
  }
  const w = mount(IdentitySection, { props: { modelValue, sectionId: 't', hasUnitValues }, attachTo: document.body })
  wrappers.push(w)
  const emitted = () => (w.emitted<[IdentityFields]>('update:modelValue') ?? []).map(([v]) => v.sourceUnit)
  return { w, emitted }
}

describe('POH unit declaration', () => {
  it.each([
    ['kg', 'kg', 'm'], ['lb', 'lb', 'm'], ['kg-m', 'kg', 'm'], ['lb-in', 'lb', 'in'], ['lb-ft', 'lb', 'ft'],
  ])('shows the stored unit %s without rewriting it', (stored, mass, arm) => {
    const { w, emitted } = identity(stored)
    expect(select(w, 'sourceUnit').element.value).toBe(mass)
    expect(select(w, 'armUnit').element.value).toBe(arm)
    expect(emitted()).toEqual([])
  })

  it.each(['kg', 'lb'] as const)('composes %s with every arm unit', (mass) => {
    expect(composeSourceUnit(mass, 'm', mass)).toBe(mass)
    expect(composeSourceUnit(mass, 'm', 'kg-m')).toBe(`${mass}-m`)
    expect(composeSourceUnit(mass, 'in', mass)).toBe(`${mass}-in`)
    expect(composeSourceUnit(mass, 'ft', 'kg-m')).toBe(`${mass}-ft`)
  })

  it.each(['', 'lbs', 'stone', 'kg-furlong'])('does not present undeclared unit %j as kg or m', async (stored) => {
    expect(declaredSourceUnit(stored)).toBeNull()
    const { w, emitted } = identity(stored)
    expect(select(w, 'sourceUnit').element.value).toBe('')
    expect(select(w, 'armUnit').element.disabled).toBe(true)
    await select(w, 'sourceUnit').setValue('lb')
    expect(emitted()).toEqual(['lb'])
  })

  it('changes immediately while no values are entered', async () => {
    const { w, emitted } = identity('kg')
    await select(w, 'sourceUnit').setValue('lb')
    await select(w, 'armUnit').setValue('in')
    expect(emitted()).toEqual(['lb', 'lb-in'])
    expect(body().find('.action-choice').exists()).toBe(false)
  })

  it.each([
    ['armUnit', 'ft', 'kg-ft', 'm'], ['sourceUnit', 'lb', 'lb', 'kg'],
  ])('needs confirmation to change %s once values exist', async (id, next, composed, previous) => {
    const { w, emitted } = identity('kg', true)
    await select(w, id).setValue(next)
    expect(select(w, id).element.value).toBe(previous)
    expect(body().get('.action-choice').text()).toContain('Entered numbers are not converted')
    await choose('Keep current unit')
    expect(emitted()).toEqual([])

    await select(w, id).setValue(next)
    await choose('Change unit, keep numbers')
    expect(emitted()).toEqual([composed])
    expect(select(w, id).element.value).toBe(next)
  })

  it('treats a blank wizard seed as empty and any entered number or station as a value', () => {
    const blank = {
      certificationCategories: [{ ...categories[0]!, mtom: Number.NaN, envelope: [{ armOrMoment: Number.NaN, mass: Number.NaN }] }],
      weighingReports: [{ ...weighing[0]!, bem: Number.NaN, emptyCg: Number.NaN }],
      loadPoints: [],
    }
    expect(hasSourceUnitValues(blank)).toBe(false)
    expect(hasSourceUnitValues({ ...blank, loadPoints: stations })).toBe(true)
    expect(hasSourceUnitValues({ ...blank, weighingReports: [{ ...weighing[0]!, bem: Number.NaN }] })).toBe(true)
    expect(hasSourceUnitValues({ ...blank, certificationCategories: [{ ...blank.certificationCategories[0]!, envelope: [{ armOrMoment: 40, mass: Number.NaN }] }] })).toBe(true)
  })
})

async function mountAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/fleet', name: 'fleet', component: { template: '<div />' } },
      { path: '/fleet/new', name: 'fleet-new', component: AircraftProfileWizardView },
      { path: '/fleet/:id/edit', name: 'fleet-edit', component: AircraftProfileEditorView },
    ],
  })
  router.push(path)
  await router.isReady()
  const w = mount({ components: { RouterView }, template: '<router-view />' }, { global: { plugins: [router] }, attachTo: document.body })
  wrappers.push(w)
  await flushPromises()
  return { w, router }
}

function result(profile: AircraftProfile) {
  setActivePinia(createPinia())
  const store = useMassBalanceStore()
  store.loadProfile(mapFleetProfileToContext(profile))
  return store.lastResult!
}

describe('POH units end to end', () => {
  it('saves lb-in from the wizard with the same M&B result as the imported lb-in profile', async () => {
    const fleet = useFleetStore()
    const { w } = await mountAt('/fleet/new')
    const next = async () => {
      await w.findAll('button').find((b) => b.text().includes('Continue'))!.trigger('click')
      await flushPromises()
    }
    await select(w, 'sourceUnit').setValue('lb')
    await select(w, 'armUnit').setValue('in')
    const section = w.findComponent(IdentitySection)
    section.vm.$emit('update:modelValue', {
      ...section.props('modelValue'), sourceUnit: 'lb-in',
      registration: 'D-SYNT', manufacturer: 'Synthetic', model: 'Fixture', icaoTypeDesignator: 'ZZZZ',
    })
    await flushPromises()
    await next()
    expect(w.text()).toContain('(in)')
    w.findComponent(EnvelopeSection).vm.$emit('update:modelValue', categories)
    await flushPromises()
    await next()
    w.findComponent(WeighingReportsSection).vm.$emit('update:modelValue', weighing)
    await flushPromises()
    await next()
    w.findComponent(LoadPointsSection).vm.$emit('update:modelValue', stations)
    await flushPromises()
    await next()
    await next()
    await next()
    expect(w.get('.review-dl').text()).toMatch(/POH Mass Unit\s*lb\s*POH Arm Unit\s*in/)
    await w.findAll('button').find((b) => b.text().includes('Save as Draft'))!.trigger('click')
    await vi.waitFor(() => expect(fleet.profiles).toHaveLength(1))

    const saved = fleet.profiles[0]!
    expect(saved.sourceUnit).toBe('lb-in')
    expect(saved.weighingReports[0]!.emptyCg).toBe(38)

    const imported = importProfileFromJson(exportProfileToJson({ ...saved, ...profileData }))
    expect(imported.sourceUnit).toBe('lb-in')
    const declared = result(saved)
    expect(declared).toEqual(result(imported))
    // Independent hand calculation: (1200·38 + 300·44) / 1500 = 39.2 in.
    expect(declared.takeoffCenterOfGravityPoint.mass).toBeCloseTo(1500 * 0.45359237, 6)
    expect(declared.takeoffCenterOfGravityPoint.arm).toBeCloseTo(39.2 * 0.0254, 6)
  })

  it('keeps a confirmed editor unit change through save, reload, export and import', async () => {
    const created = await useFleetStore().createProfile({ ...profileData, sourceUnit: 'lb' })
    const first = await mountAt(`/fleet/${created.id}/edit`)
    await vi.waitFor(() => expect(first.w.find('select[id$="-armUnit"]').exists()).toBe(true))
    await select(first.w, 'armUnit').setValue('in')
    await choose('Change unit, keep numbers')
    expect(first.w.text()).toContain('(in)')
    await first.w.findAll('button').find((b) => b.text() === 'Save Draft')!.trigger('click')
    await vi.waitFor(() => expect(first.router.currentRoute.value.name).toBe('fleet'))

    setActivePinia(createPinia())
    const reloaded = await mountAt(`/fleet/${created.id}/edit`)
    await vi.waitFor(() => expect(reloaded.w.find('select[id$="-armUnit"]').exists()).toBe(true))
    expect(select(reloaded.w, 'sourceUnit').element.value).toBe('lb')
    expect(select(reloaded.w, 'armUnit').element.value).toBe('in')
    const stored = useFleetStore().profiles[0]!
    expect(stored.sourceUnit).toBe('lb-in')
    expect(stored.weighingReports).toEqual(weighing)
    expect(stored.loadPoints[0]!.arm).toBe(44)
    expect(stored.certificationCategories[0]!.envelope.map((p) => p.armOrMoment).sort()).toEqual([30, 30, 50, 50])
    expect(importProfileFromJson(exportProfileToJson(stored)).sourceUnit).toBe('lb-in')
  })
})
