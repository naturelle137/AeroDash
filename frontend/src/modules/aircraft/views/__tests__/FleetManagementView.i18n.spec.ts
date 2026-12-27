import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import FleetManagementView from '../FleetManagementView.vue'
import ProfileStatusBadge from '../../components/ProfileStatusBadge.vue'
import VerifyProfileDialog from '../../components/VerifyProfileDialog.vue'
import PassengerProfilesSection from '../../components/PassengerProfilesSection.vue'
import { fleetRepository } from '../../services/fleet.repository'
import { fleetErrorText } from '../../services/fleet-error-text'
import { NoActiveWeighingReportError } from '../../stores/fleet.store'
import { useLocale } from '@/shared/i18n/locale'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn<() => void>() }) }))

describe('fleet management in German', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useLocale().setLocale('de')
  })
  afterEach(() => useLocale().setLocale('en'))

  it('shows the headline and sections in German without English leftovers', async () => {
    vi.spyOn(fleetRepository, 'findAllWithDiagnostics').mockResolvedValueOnce({ profiles: [], diagnostics: [] })
    const wrapper = mount(FleetManagementView, { global: { stubs: ['FleetList', 'RouterLink'] } })
    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('Flottenverwaltung')
    expect(wrapper.text()).toContain('Daten wiederherstellen oder ergänzen')
    expect(wrapper.text()).toContain('Neues Flugzeug hinzufügen')
    expect(wrapper.text()).not.toContain('Aircraft Fleet Management')
    expect(wrapper.text()).not.toContain('Restore or add data')
  })

  it('words the status badge and its accessible name in German', () => {
    const badge = mount(ProfileStatusBadge, { props: { status: 'draft' } })
    expect(badge.text()).toBe('Entwurf')
    expect(badge.attributes('aria-label')).toBe('Profilstatus: Entwurf')
  })

  it('words the verification dialog in German', () => {
    const dialog = mount(VerifyProfileDialog, { props: { open: true, registration: 'D-EABC' }, attachTo: document.body })
    expect(document.body.textContent).toContain('D-EABC verifizieren')
    expect(document.body.textContent).toContain('Kürzel des Prüfers')
    expect(document.body.textContent).not.toContain('Verifier initials')
    dialog.unmount()
  })

  it('words the passenger profile section in German', () => {
    const section = mount(PassengerProfilesSection, {
      props: { sectionId: 's', modelValue: [{ name: '', standardWeight: 0, unit: 'kg' }] },
      global: { stubs: ['InfoPopover'] },
    })
    expect(section.text()).toContain('Passagierprofil 1')
    expect(section.text()).toContain('Passagierprofil hinzufügen')
    expect(section.text()).not.toContain('Add passenger profile')
  })

  it('maps store errors to German at the display layer', () => {
    expect(fleetErrorText(new NoActiveWeighingReportError('the profile has no weighing report')))
      .toBe('Heute (UTC) ist kein Wägebericht gültig: das Profil hat keinen Wägebericht')
  })
})
