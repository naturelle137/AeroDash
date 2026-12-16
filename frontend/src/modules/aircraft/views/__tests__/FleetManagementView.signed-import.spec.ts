import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import FleetManagementView from '../FleetManagementView.vue'
import { _resetFleetDbHandleForTest } from '../../services/fleet.repository'
import { exportProfileToJson, exportSignedProfileToJson } from '../../services/profile.import'
import { useSigningStore } from '@/modules/sync/signing.store'
import { exportPublicKey, generateSigningKeyPair, keyIdOf } from '@/modules/sync/signed-exchange'
import { testPohAircraft } from '../../../../../tests/fixtures/poh-aircraft'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn<() => void>() }) }))

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  _resetFleetDbHandleForTest()
  localStorage.clear()
  setActivePinia(createPinia())
})

async function mountWithTrust() {
  const pair = await generateSigningKeyPair()
  const publicKey = await exportPublicKey(pair.publicKey)
  const wrapper = mount(FleetManagementView, { global: { stubs: ['FleetList', 'RouterLink'] } })
  const signing = useSigningStore()
  signing.trusted = [{ keyId: (await keyIdOf(publicKey))!, publicKey, signer: 'Pat Admin', organization: 'Club A' }]
  await flushPromises()
  return { wrapper, pair, publicKey }
}

async function pick(wrapper: ReturnType<typeof mount>, text: string) {
  const file = new File([text], 'D-TEST.aerodash.json', { type: 'application/json' })
  Object.defineProperty(file, 'text', { value: () => Promise.resolve(text) })
  const input = wrapper.find<HTMLInputElement>('#import-file-input')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  // WebCrypto answers on a worker thread, outside the microtask queue.
  await vi.waitFor(() => expect(wrapper.find('[role="alert"], .import-notice').exists()).toBe(true))
}

describe('signed import in the fleet view', () => {
  it('refuses an unsigned file while the trust anchor requires signatures', async () => {
    const { wrapper } = await mountWithTrust()
    expect(wrapper.find<HTMLInputElement>('[data-testid="require-signed"]').element.checked).toBe(true)
    await pick(wrapper, exportProfileToJson(testPohAircraft()))
    expect(wrapper.find('[role="alert"]').text()).toContain('not signed by a trusted organization signer')
  })

  it('imports an unsigned file after the pilot opts out, and says its origin is unauthenticated', async () => {
    const { wrapper } = await mountWithTrust()
    await wrapper.find('[data-testid="require-signed"]').setValue(false)
    await pick(wrapper, exportProfileToJson(testPohAircraft()))
    expect(wrapper.find('.import-notice').text()).toContain('Not signed')
  })

  it('shows the signer of a trusted file and imports it as draft', async () => {
    const { wrapper, pair, publicKey } = await mountWithTrust()
    await pick(wrapper, await exportSignedProfileToJson(testPohAircraft(), pair.privateKey, publicKey))
    expect(wrapper.find('.import-notice').text()).toContain('Signed by Pat Admin (Club A). Imported as Draft')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('refuses a signed file whose profile was edited', async () => {
    const { wrapper, pair, publicKey } = await mountWithTrust()
    const doc = JSON.parse(await exportSignedProfileToJson(testPohAircraft(), pair.privateKey, publicKey))
    doc.profile.model = 'Edited'
    await pick(wrapper, JSON.stringify(doc))
    expect(wrapper.find('[role="alert"]').text()).toContain('changed after signing')
  })

  it('offers no signature option without a trust anchor and keeps plain imports working', async () => {
    const wrapper = mount(FleetManagementView, { global: { stubs: ['FleetList', 'RouterLink'] } })
    await flushPromises()
    expect(wrapper.find('[data-testid="require-signed"]').exists()).toBe(false)
    await pick(wrapper, exportProfileToJson(testPohAircraft()))
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.find('.import-notice').text()).toContain('Not signed')
  })
})
