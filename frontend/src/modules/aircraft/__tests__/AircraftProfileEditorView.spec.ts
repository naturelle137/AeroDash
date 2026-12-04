/**
 * Unit tests for AircraftProfileEditorView.vue
 * Covers: profile hydration, dirty-tracking, save dispatch to updateProfile (Draft)
 * vs editVerifiedProfile (Verified), and cancel navigation.
 *
 * @see frontend/src/modules/aircraft/views/AircraftProfileEditorView.vue
 */


import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, defineStore } from 'pinia'
import { ref, nextTick } from 'vue'
import { createRouter, createMemoryHistory, RouterView, type Router } from 'vue-router'
import AircraftProfileEditorView from '../views/AircraftProfileEditorView.vue'
import type { AircraftProfile } from '@/core/adapters/aircraft.schema'

function makeProfile(overrides: Partial<AircraftProfile> = {}): AircraftProfile {
  return {
    id: '00000000-0000-4000-a000-000000000001',
    ownerId: 'user-test',
    registration: 'D-EBPN',
    manufacturer: 'Tecnam',
    model: 'P2008 JC',
    icaoTypeDesignator: 'P208',
    sourceUnit: 'kg',
    referenceDatumDescription: 'Leading edge',
    referenceDatumLocation: 'Station 0',
    shareCode: null,
    status: 'draft',
    schemaVersion: 1,
    powertrain: 'combustion',
    passengerProfiles: [],
    weighingReports: [{ bem: 432, emptyCg: 1.882, weighingDate: '2025-01-01', validFrom: '2025-01-01' }],
    loadPoints: [],
    certificationCategories: [
      {
        category: 'Normal',
        mtom: 650,
        maxZeroFuelMass: null,
        graphType: 'arm',
        envelope: [
          { armOrMoment: 1.841, mass: 432 },
          { armOrMoment: 1.841, mass: 650 },
          { armOrMoment: 1.978, mass: 650 },
          { armOrMoment: 1.978, mass: 432 },
        ],
      },
    ],
    ...overrides,
  }
}

/** A unit change on a profile with values only applies after the pilot confirms it. */
async function confirmMassUnit(select: { setValue: (value: string) => Promise<unknown> }, unit: string) {
  await select.setValue(unit)
  const confirm = [...document.body.querySelectorAll<HTMLElement>('.action-choice__btn')]
    .find((b) => b.textContent?.trim() === 'Change unit, keep numbers')!
  confirm.click()
  await flushPromises()
}

interface FleetStubOverrides {
  profiles?: AircraftProfile[]
  updateProfile?: ReturnType<typeof vi.fn>
  editVerifiedProfile?: ReturnType<typeof vi.fn>
  loadAll?: ReturnType<typeof vi.fn>
}

function makeFleetStore(overrides: FleetStubOverrides) {
  return defineStore('fleet', () => {
    const list = overrides.profiles ?? []
    const profiles = ref<AircraftProfile[]>(list)
    const fleetLoadState = ref<'LOADING' | 'READY' | 'ERROR'>('READY')
    const fleetLoadError = ref<string | null>(null)
    const notifications = ref<unknown[]>([])
    const first = list[0] ?? makeProfile()
    const updateProfile =
      overrides.updateProfile ?? vi.fn<() => Promise<AircraftProfile>>().mockResolvedValue(first)
    const editVerifiedProfile =
      overrides.editVerifiedProfile ??
      vi.fn<() => Promise<AircraftProfile>>().mockResolvedValue(first)
    const loadAll = overrides.loadAll ?? vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    return {
      profiles,
      fleetLoadState,
      fleetLoadError,
      notifications,
      updateProfile,
      editVerifiedProfile,
      loadAll,
    }
  })
}

async function mountEditor(options: {
  profile: AircraftProfile
  fleetOverrides?: FleetStubOverrides
}): Promise<{
  wrapper: ReturnType<typeof mount>
  router: Router
  store: ReturnType<ReturnType<typeof makeFleetStore>>
}> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const useStore = makeFleetStore({
    profiles: [options.profile],
    ...options.fleetOverrides,
  })
  const store = useStore()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/fleet/:id/edit',
        name: 'fleet-edit',
        component: AircraftProfileEditorView,
      },
      { path: '/fleet', name: 'fleet', component: { template: '<div />' } },
    ],
  })
  // A prior history entry lets tests exercise browser back.
  await router.push({ name: 'fleet' })
  await router.push({ name: 'fleet-edit', params: { id: options.profile.id } })
  await router.isReady()
  // Rendered through RouterView so onBeforeRouteLeave guards are registered.
  const wrapper = mount(RouterView, {
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  await nextTick()
  return { wrapper, router, store }
}

describe('AircraftProfileEditorView — hydration', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('loads the profile by route id and shows its registration', async () => {
    const profile = makeProfile({ registration: 'G-ABCD' })
    const { wrapper } = await mountEditor({ profile })
    expect(wrapper.text()).toContain('G-ABCD')
  })

  it('shows verified notice only when source profile is verified', async () => {
    const verified = makeProfile({ status: 'verified' })
    const { wrapper } = await mountEditor({ profile: verified })
    expect(wrapper.text()).toMatch(/convert it back to a/i)
    expect(wrapper.text()).toContain('Save (converts to Draft)')
  })

  it('shows draft save label when source is draft', async () => {
    const draft = makeProfile({ status: 'draft' })
    const { wrapper } = await mountEditor({ profile: draft })
    expect(wrapper.text()).toContain('Save Draft')
  })
})

describe('AircraftProfileEditorView — save dispatch', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('validates and saves passenger edits through the verified draft path', async () => {
    const verified = makeProfile({ status: 'verified', passengerProfiles: [{ name: 'Old', standardWeight: 80, unit: 'kg' }] })
    const editVerifiedProfile = vi.fn<(id: string, changes: Partial<AircraftProfile>) => Promise<AircraftProfile>>().mockResolvedValue(verified)
    const { wrapper } = await mountEditor({ profile: verified, fleetOverrides: { editVerifiedProfile } })
    const section = wrapper.findAll('button').find((button) => button.text().includes('Passenger Profiles'))!
    await section.trigger('click')
    await wrapper.find(`[id="${verified.id}-passengers-name-0"]`).setValue('  ')
    expect(wrapper.find('.btn-primary').attributes('disabled')).toBeDefined()
    await wrapper.find(`[id="${verified.id}-passengers-name-0"]`).setValue('Adult')
    await wrapper.find(`[id="${verified.id}-passengers-weight-0"]`).setValue('180')
    await wrapper.find(`[id="${verified.id}-passengers-unit-0"]`).setValue('lbs')
    expect(verified.passengerProfiles[0]).toEqual({ name: 'Old', standardWeight: 80, unit: 'kg' })
    await wrapper.find('.btn-primary').trigger('click')
    await flushPromises()
    expect(editVerifiedProfile).toHaveBeenCalledWith(verified.id, expect.objectContaining({ passengerProfiles: [{ name: 'Adult', standardWeight: 180, unit: 'lbs' }] }))
  })

  it('saves imported checklists after reordering, dropping blank items and rejecting blank titles', async () => {
    const draft = makeProfile({ checklistScaffold: [{ title: 'Pre-flight', items: ['Fuel', 'Oil'] }] })
    const updateProfile = vi.fn<(id: string, changes: Partial<AircraftProfile>) => Promise<AircraftProfile>>().mockResolvedValue(draft)
    const { wrapper } = await mountEditor({ profile: draft, fleetOverrides: { updateProfile } })
    await wrapper.findAll('button').find((b) => b.text().includes('Checklists'))!.trigger('click')
    expect((wrapper.find(`[id="${draft.id}-checklists-title-0"]`).element as HTMLInputElement).value).toBe('Pre-flight')
    await wrapper.find('[aria-label="Move checklist 1 item 2 up"]').trigger('click')
    await wrapper.findAll('button').find((b) => b.text() === 'Add item to checklist 1')!.trigger('click')
    await wrapper.findAll('button').find((b) => b.text() === 'Add checklist')!.trigger('click')
    expect(wrapper.find('.btn-primary').attributes('disabled')).toBeDefined()
    await wrapper.find(`[id="${draft.id}-checklists-title-1"]`).setValue('Landing')
    await wrapper.find('.btn-primary').trigger('click')
    await flushPromises()
    expect(updateProfile).toHaveBeenCalledWith(draft.id, expect.objectContaining({
      checklistScaffold: [{ title: 'Pre-flight', items: ['Oil', 'Fuel'] }, { title: 'Landing', items: [] }],
    }))
  })

  it('calls updateProfile when saving a Draft', async () => {
    const draft = makeProfile({ status: 'draft' })
    const updateProfile = vi.fn<(id: string, changes: Partial<AircraftProfile>) => Promise<AircraftProfile>>()
      .mockResolvedValue(draft)
    const editVerifiedProfile = vi.fn<(id: string, changes: Partial<AircraftProfile>) => Promise<AircraftProfile>>()
    const { wrapper } = await mountEditor({
      profile: draft,
      fleetOverrides: { updateProfile, editVerifiedProfile },
    })
    // Change source-unit to mark dirty
    const source = wrapper.find(`[id="${draft.id}-identity-sourceUnit"]`)
    await confirmMassUnit(source, 'lb')
    await wrapper.find('.btn-primary').trigger('click')
    await flushPromises()
    expect(updateProfile).toHaveBeenCalledTimes(1)
    expect(editVerifiedProfile).not.toHaveBeenCalled()
    const args = updateProfile.mock.calls[0]!
    expect(args[0]).toBe(draft.id)
    expect(args[1]).toMatchObject({ sourceUnit: 'lb' })
    expect(args[1]).not.toHaveProperty('id')
    expect(args[1]).not.toHaveProperty('status')
  })

  it('calls editVerifiedProfile when saving a Verified profile', async () => {
    const verified = makeProfile({ status: 'verified' })
    const updateProfile = vi.fn<(id: string, changes: Partial<AircraftProfile>) => Promise<AircraftProfile>>()
    const editVerifiedProfile = vi.fn<(id: string, changes: Partial<AircraftProfile>) => Promise<AircraftProfile>>()
      .mockResolvedValue(verified)
    const { wrapper } = await mountEditor({
      profile: verified,
      fleetOverrides: { updateProfile, editVerifiedProfile },
    })
    const source = wrapper.find(`[id="${verified.id}-identity-sourceUnit"]`)
    await confirmMassUnit(source, 'lb')
    await wrapper.find('.btn-primary').trigger('click')
    await flushPromises()
    expect(editVerifiedProfile).toHaveBeenCalledTimes(1)
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it('keeps save button disabled when there are no changes (no draft-bump on open)', async () => {
    const draft = makeProfile({ status: 'draft' })
    const { wrapper } = await mountEditor({ profile: draft })
    const save = wrapper.find('.btn-primary')
    expect(save.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('No changes')
  })

  it('enables save and shows unsaved-changes indicator when a field is edited', async () => {
    const draft = makeProfile({ status: 'draft' })
    const { wrapper } = await mountEditor({ profile: draft })
    const source = wrapper.find(`[id="${draft.id}-identity-sourceUnit"]`)
    await confirmMassUnit(source, 'lb')
    const save = wrapper.find('.btn-primary')
    expect(save.attributes('disabled')).toBeUndefined()
    expect(wrapper.text()).toContain('Unsaved changes')
  })
})

describe('AircraftProfileEditorView — navigation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('navigates back to fleet list when Cancel is clicked with no changes', async () => {
    const draft = makeProfile({ status: 'draft' })
    const { wrapper, router } = await mountEditor({ profile: draft })
    const pushSpy = vi.spyOn(router, 'push')
    await wrapper.find('.btn-secondary').trigger('click')
    expect(pushSpy).toHaveBeenCalledWith({ name: 'fleet' })
  })
})

describe('AircraftProfileEditorView — powertrain immutability & battery pack', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('locks the powertrain control (no radio buttons) when editing a combustion profile', async () => {
    const draft = makeProfile({ status: 'draft', powertrain: 'combustion' })
    const { wrapper } = await mountEditor({ profile: draft })

    expect(wrapper.findAll('input[type="radio"][name="powertrain"]')).toHaveLength(0)
    expect(wrapper.find('.powertrain-readonly').exists()).toBe(true)
    expect(wrapper.find('.powertrain-readonly').text()).toContain('Combustion')
  })

  it('locks the powertrain control when editing an electric profile and renders the Battery Pack section', async () => {
    const electric = makeProfile({
      status: 'draft',
      powertrain: 'electric',
      batteryPack: { usableEnergyKwh: 24.8, reserveFloorKwh: 4 },
    })
    const { wrapper } = await mountEditor({ profile: electric })

    expect(wrapper.findAll('input[type="radio"][name="powertrain"]')).toHaveLength(0)
    expect(wrapper.find('.powertrain-readonly').text()).toContain('Electric')
    // Battery Pack accordion title is surfaced once the profile is electric.
    expect(wrapper.text()).toContain('Battery Pack')
    // BatteryPackSection's usable-energy label + the seeded value.
    expect(wrapper.text()).toContain('Usable Energy')
  })

  it('does NOT render the Battery Pack section for a combustion profile', async () => {
    const draft = makeProfile({ status: 'draft', powertrain: 'combustion' })
    const { wrapper } = await mountEditor({ profile: draft })

    expect(wrapper.text()).not.toContain('Battery Pack')
    expect(wrapper.text()).not.toContain('Usable Energy')
  })

  it('disables the Save button when an electric profile has a reserve floor ≥ usable energy', async () => {
    const electric = makeProfile({
      status: 'draft',
      powertrain: 'electric',
      batteryPack: { usableEnergyKwh: 24.8, reserveFloorKwh: 4 },
    })
    const { wrapper } = await mountEditor({ profile: electric })

    // Force reserve floor above usable energy via the component's input.
    const reserveInput = wrapper.find(`input[id="${electric.id}-battery-reserve-floor"]`)
    expect(reserveInput.exists()).toBe(true)
    await reserveInput.setValue('40')
    await flushPromises()
    await nextTick()

    const save = wrapper.find('.btn-primary')
    expect(save.attributes('disabled')).toBeDefined()
  })
})

describe('AircraftProfileEditorView — wind limits', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('renders the Wind Limits section with a "Not set" summary for a profile without limits', async () => {
    const draft = makeProfile({ status: 'draft' })
    const { wrapper } = await mountEditor({ profile: draft })
    expect(wrapper.text()).toContain('Wind Limits')
    expect(wrapper.text()).toContain('Not set')
  })

  it('persists an added crosswind limit through the save payload', async () => {
    const draft = makeProfile({ status: 'draft' })
    const updateProfile = vi
      .fn<(id: string, changes: Partial<AircraftProfile>) => Promise<AircraftProfile>>()
      .mockResolvedValue(draft)
    const { wrapper } = await mountEditor({
      profile: draft,
      fleetOverrides: { updateProfile },
    })

    // AccordionSection uses v-show, so the section controls are in the DOM even
    // while the accordion is collapsed by default. `.btn-add-row` is shared with
    // the Load Stations section, so disambiguate by the button label.
    const addWindLimit = wrapper
      .findAll('.btn-add-row')
      .find((b) => b.text().includes('Add Wind Limit'))
    expect(addWindLimit).toBeDefined()
    await addWindLimit!.trigger('click')
    await nextTick()
    await wrapper.find(`input[id="${draft.id}-windlimits-value-0"]`).setValue('15')
    await nextTick()

    await wrapper.find('.btn-primary').trigger('click')
    await flushPromises()

    expect(updateProfile).toHaveBeenCalledTimes(1)
    const changes = updateProfile.mock.calls[0]![1]
    expect(changes.windLimits).toEqual([
      { component: 'MaxCrosswind', value: 15, unit: 'kt', classification: 'Demonstrated' },
    ])
  })
})

describe('AircraftProfileEditorView — incomplete lookup source preservation', () => {
  it.each([false, true])('preserves lookup quantities during unrelated save or unit correction (%s)', async (correctUnit) => {
    const tank = {
      name: 'Legacy tank', arm: null,
      armLookup: [{ massOrVolume: 0, moment: 0 }, { massOrVolume: 50, moment: 150 }],
      operationalLimit: null, defaultQuantity: 0, unit: '', allowableCategories: null,
      fuelTank: { unusableFuel: 10, permissibleFuelTypes: ['AvGas 100LL' as const], burnSequences: [] },
    }
    const profile = makeProfile({ loadPoints: [tank] })
    const updateProfile = vi.fn<() => Promise<AircraftProfile>>().mockResolvedValue(profile)
    const { wrapper } = await mountEditor({ profile, fleetOverrides: { updateProfile } })
    await wrapper.get('input[id$="refDatumDesc"]').setValue('Changed synthetic datum')
    if (correctUnit) await wrapper.get('select[id$="unit-0"]').setValue('kg')
    const save = wrapper.findAll('button').find((button) => button.text() === 'Save Draft')!
    await save.trigger('click')
    await flushPromises()
    expect(updateProfile).toHaveBeenCalledWith(profile.id, expect.objectContaining({ loadPoints: [{ ...tank, unit: correctUnit ? 'kg' : '' }] }))
    expect(profile.loadPoints).toEqual([tank])
  })
})

describe('AircraftProfileEditorView — powertrain-gated fuel controls', () => {
  const tank = {
    name: 'Stored tank', arm: 1, armLookup: [], operationalLimit: null,
    defaultQuantity: 0, unit: 'kg', allowableCategories: null,
    fuelTank: { unusableFuel: 1, permissibleFuelTypes: ['AvGas 100LL' as const], burnSequences: [] },
  }

  it('hides fuel-tank controls for an electric profile and saves stored tank data unchanged', async () => {
    const profile = makeProfile({
      powertrain: 'electric',
      batteryPack: { usableEnergyKwh: 24.8, reserveFloorKwh: 4 },
      loadPoints: [tank],
    })
    const updateProfile = vi.fn<() => Promise<AircraftProfile>>().mockResolvedValue(profile)
    const { wrapper } = await mountEditor({ profile, fleetOverrides: { updateProfile } })
    expect(wrapper.find('.btn-add-fuel').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('This station is a fuel tank')
    expect(wrapper.text()).not.toContain('Permissible Fuel Types')
    expect(wrapper.text()).not.toContain('Burn Sequences')
    await wrapper.get('input[id$="refDatumDesc"]').setValue('Changed synthetic datum')
    await wrapper.findAll('button').find((b) => b.text() === 'Save Draft')!.trigger('click')
    await flushPromises()
    expect(updateProfile).toHaveBeenCalledWith(
      profile.id,
      expect.objectContaining({ loadPoints: [tank] }),
    )
    const saved = (updateProfile.mock.calls[0] as unknown as [string, Partial<AircraftProfile>])[1]
    expect(saved.loadPoints).toEqual(profile.loadPoints)
  })

  it('does not raise the default amount of a stored electric tank below its unusable fuel', async () => {
    const raised = { ...tank, defaultQuantity: 0, fuelTank: { ...tank.fuelTank, unusableFuel: 5 } }
    const profile = makeProfile({
      powertrain: 'electric',
      batteryPack: { usableEnergyKwh: 24.8, reserveFloorKwh: 4 },
      loadPoints: [raised],
    })
    const updateProfile = vi.fn<() => Promise<AircraftProfile>>().mockResolvedValue(profile)
    const { wrapper } = await mountEditor({ profile, fleetOverrides: { updateProfile } })
    await wrapper.get('input[id$="refDatumDesc"]').setValue('Changed synthetic datum')
    await wrapper.findAll('button').find((b) => b.text() === 'Save Draft')!.trigger('click')
    await flushPromises()
    const saved = (updateProfile.mock.calls[0] as unknown as [string, Partial<AircraftProfile>])[1]
    expect(saved.loadPoints).toEqual([raised])
  })

  it('shows fuel-tank controls for a combustion profile', async () => {
    const profile = makeProfile({ powertrain: 'combustion', loadPoints: [tank] })
    const { wrapper } = await mountEditor({ profile })
    expect(wrapper.find('.btn-add-fuel').exists()).toBe(true)
    expect(wrapper.text()).toContain('This station is a fuel tank')
    expect(wrapper.text()).toContain('Burn Sequences')
  })
})

describe('AircraftProfileEditorView — operating cost', () => {
  async function openCost(profile: AircraftProfile, fleetOverrides: FleetStubOverrides = {}) {
    const mounted = await mountEditor({ profile, fleetOverrides })
    const section = mounted.wrapper.findAll('button').find((b) => b.text().includes('Operating Cost'))!
    await section.trigger('click')
    return mounted
  }

  it('shows an imported value and saves edits with the fuel qualifier', async () => {
    const draft = makeProfile({ costPerHour: 120, fuelCostIncluded: false })
    const updateProfile = vi.fn<(id: string, c: Partial<AircraftProfile>) => Promise<AircraftProfile>>().mockResolvedValue(draft)
    const { wrapper } = await openCost(draft, { updateProfile })
    const input = wrapper.find(`[id="${draft.id}-operating-cost-cost"]`)
    expect((input.element as HTMLInputElement).value).toBe('120')
    await input.setValue('150.5')
    await wrapper.find('input[type="checkbox"]').setValue(true)
    await wrapper.find('.btn-primary').trigger('click')
    await flushPromises()
    expect(updateProfile.mock.calls[0]![1]).toMatchObject({ costPerHour: 150.5, fuelCostIncluded: true })
  })

  it('clearing removes both fields instead of storing 0', async () => {
    const draft = makeProfile({ costPerHour: 120, fuelCostIncluded: true })
    const updateProfile = vi.fn<(id: string, c: Partial<AircraftProfile>) => Promise<AircraftProfile>>().mockResolvedValue(draft)
    const { wrapper } = await openCost(draft, { updateProfile })
    await wrapper.find(`[id="${draft.id}-operating-cost-cost"]`).setValue('')
    await wrapper.find('.btn-primary').trigger('click')
    await flushPromises()
    const changes = updateProfile.mock.calls[0]![1]
    expect('costPerHour' in changes && changes.costPerHour === undefined).toBe(true)
    expect('fuelCostIncluded' in changes && changes.fuelCostIncluded === undefined).toBe(true)
  })

  it('rejects invalid input inline and blocks save', async () => {
    const draft = makeProfile({ costPerHour: 120 })
    const updateProfile = vi.fn<() => Promise<AircraftProfile>>()
    const { wrapper } = await openCost(draft, { updateProfile })
    await wrapper.find(`[id="${draft.id}-operating-cost-cost"]`).setValue('-3')
    expect(wrapper.find('[role="alert"]').text()).toContain('negative')
    expect(wrapper.find('.btn-primary').attributes('disabled')).toBeDefined()
    await wrapper.find(`[id="${draft.id}-operating-cost-cost"]`).setValue('abc')
    expect(wrapper.find('.btn-primary').attributes('disabled')).toBeDefined()
    expect(updateProfile).not.toHaveBeenCalled()
  })
})

describe('AircraftProfileEditorView — leave guard', () => {
  async function dirtyEditor() {
    const draft = makeProfile({ status: 'draft' })
    const updateProfile = vi.fn<() => Promise<AircraftProfile>>().mockResolvedValue(draft)
    const ctx = await mountEditor({ profile: draft, fleetOverrides: { updateProfile } })
    await confirmMassUnit(ctx.wrapper.find(`[id="${draft.id}-identity-sourceUnit"]`), 'lb')
    return { ...ctx, draft, updateProfile }
  }
  const dialog = () => document.body.querySelector('[role="dialog"]')
  const choose = async (label: string) => {
    const b = [...document.body.querySelectorAll('.action-choice__btn')].find((x) => x.textContent === label) as HTMLElement
    b.click()
    await flushPromises()
  }

  it('leaves a clean editor without a dialog', async () => {
    const { wrapper, router } = await mountEditor({ profile: makeProfile() })
    await wrapper.find('.btn-secondary').trigger('click')
    await flushPromises()
    expect(dialog()).toBeNull()
    expect(router.currentRoute.value.name).toBe('fleet')
  })

  it.each(['cancel', 'navigation', 'back'])('asks before leaving a dirty editor via %s and keeps editing', async (how) => {
    const { wrapper, router } = await dirtyEditor()
    if (how === 'cancel') await wrapper.find('.btn-secondary').trigger('click')
    else if (how === 'navigation') void router.push({ name: 'fleet' })
    else router.back()
    await flushPromises()
    expect(dialog()).not.toBeNull()
    expect(document.activeElement?.textContent).toBe('Keep editing')
    await choose('Keep editing')
    expect(dialog()).toBeNull()
    expect(router.currentRoute.value.name).toBe('fleet-edit')
    expect(wrapper.text()).toContain('Unsaved changes')
    wrapper.unmount()
  })

  it('Escape keeps editing', async () => {
    const { wrapper, router } = await dirtyEditor()
    await wrapper.find('.btn-secondary').trigger('click')
    await flushPromises()
    dialog()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(dialog()).toBeNull()
    expect(router.currentRoute.value.name).toBe('fleet-edit')
    wrapper.unmount()
  })

  it('discard leaves without saving', async () => {
    const { wrapper, router, store, updateProfile } = await dirtyEditor()
    await wrapper.find('.btn-secondary').trigger('click')
    await flushPromises()
    await choose('Discard changes')
    expect(router.currentRoute.value.name).toBe('fleet')
    expect(updateProfile).not.toHaveBeenCalled()
    expect(store.profiles[0]!.sourceUnit).toBe('kg')
  })

  it('a successful save leaves without a dialog', async () => {
    const { wrapper, router, updateProfile } = await dirtyEditor()
    await wrapper.find('.btn-primary').trigger('click')
    await flushPromises()
    expect(updateProfile).toHaveBeenCalledTimes(1)
    expect(dialog()).toBeNull()
    expect(router.currentRoute.value.name).toBe('fleet')
  })
})
