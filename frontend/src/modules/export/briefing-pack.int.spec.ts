/// <reference types="node" />
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { testPohAircraft } from '../../../tests/fixtures/poh-aircraft'
import { mapFleetProfileToContext } from '@/modules/mass-balance/services/fleet-profile.mapper'
import { useMassBalanceStore } from '@/modules/mass-balance/stores/mass-balance.store'
import MbPrintPreview from './MbPrintPreview.vue'
import type { MbPrintSource } from './mb-print'

function source(): MbPrintSource {
  setActivePinia(createPinia())
  const profile = testPohAircraft()
  profile.status = 'draft'
  const store = useMassBalanceStore()
  store.loadProfile(mapFleetProfileToContext(profile))
  return reactive({ state: store.uiState, ready: true, profile, aircraft: store.aircraft,
    category: store.activeCategoryDef, result: store.lastResult, chartEnvelope: store.activeEnvelopeSI, stations: store.availableStations,
    notifications: store.notifications })
}
async function openPack(input: MbPrintSource): Promise<Element> {
  const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
  await wrapper.get('button').trigger('click')
  return document.querySelector('[role="dialog"]')!
}
const critical = { id: 'CRIT-MB-002', severity: 'CRITICAL', message: 'MTOM Exceeded', context: 'MassBalance.TotalMass', persistent: false, dismissible: true } as const
function exceed(input: MbPrintSource): void {
  input.state = 'ERROR_CRITICAL'
  input.result!.violations.push({ type: 'MTOM_EXCEEDED' })
  input.notifications.push({ ...critical })
}
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks() })

describe('Briefing Pack integration gate', () => {
  it('prints the chart with severity colour, hatching, labelled axes with units and the endpoint legend', async () => {
    const input = source()
    exceed(input)
    const preview = await openPack(input)
    const chart = preview.querySelector('figure.briefing-chart svg')!
    const polygon = chart.querySelector('[data-testid="cg-envelope-polygon"]')!
    expect(polygon.getAttribute('fill')).toBe('url(#print-cg-crosshatch)')
    expect(polygon.getAttribute('stroke')).toBe('var(--chart-critical)')
    expect(chart.classList.contains('cg-chart--print')).toBe(true)
    expect(chart.querySelector('pattern#print-cg-crosshatch')).not.toBeNull()
    expect(chart.querySelector('.cg-point-marker--cross')).not.toBeNull()
    expect([...chart.querySelectorAll('.axis-label')].map(e => e.textContent!.trim())).toEqual(['CG Arm (m)', 'Mass (kg)'])
    expect(chart.getAttribute('aria-label')).toContain('CRITICAL')
    expect(preview.querySelector('td.briefing-critical')).not.toBeNull()
    const legend = preview.querySelector('figcaption')!.textContent!
    expect(legend).toContain('TOM: takeoff')
    expect(legend).toContain('ZFM: zero fuel')
    expect(legend).toContain('TE: tanks empty (all usable fuel burned)')
    expect(legend).toContain('Mass in kg; CG arm in m')
    expect(preview.querySelector('figure.briefing-chart .info-popover')).toBeNull()
  })

  it('shows the M&B notification section only while notifications exist', async () => {
    const quiet = source()
    quiet.notifications.splice(0)
    expect((await openPack(quiet)).querySelector('[aria-label="Current M&B notifications"]')).toBeNull()
    document.body.innerHTML = ''
    const noisy = source()
    exceed(noisy)
    const section = (await openPack(noisy)).querySelector('[aria-label="Current M&B notifications"]')!
    expect(section.textContent).toContain('MTOM Exceeded')
  })

  it('omits the profile/source-status and category-limits chapters', async () => {
    const input = source()
    exceed(input)
    const preview = await openPack(input)
    const headings = [...preview.querySelectorAll('h1, h2, h3')].map(h => h.textContent!.trim())
    expect(headings).toContain('M&B results')
    expect(headings.filter(h => /profile|source status|category limits/i.test(h))).toEqual([])
    expect(preview.textContent).not.toMatch(/Profile and source status|Applicable category limits/)
  })

  it('disables the grey Briefing Pack action until an eligible pack exists', async () => {
    const input = source()
    input.ready = false
    const wrapper = mount(MbPrintPreview, { props: { source: input }, attachTo: document.body })
    const action = wrapper.get('.briefing-action button')
    expect(action.attributes('disabled')).toBeDefined()
    expect(action.classes()).toContain('cta-btn')
    expect(readFileSync(resolve(process.cwd(), 'src/assets/cta.css'), 'utf8')).toMatch(/\.cta-btn:disabled\s*{[^}]*background:\s*var\(--color-surface-muted/)
    await action.trigger('click')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    input.ready = true
    await nextTick()
    expect(action.attributes('disabled')).toBeUndefined()
    await action.trigger('click')
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })
})
