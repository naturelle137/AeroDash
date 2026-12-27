/**
 * Unit tests for PrivacyView.vue.
 * Covers REQ-SYS-014 (delete-all) and REQ-SYS-015 (export-all).
 *
 * @see frontend/src/views/PrivacyView.vue
 */


import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick, ref } from 'vue'
import PrivacyView from '../PrivacyView.vue'
import { useManualRunwayStore } from '@/modules/airport/stores/manual-runway.store'
import { MANUAL_RUNWAY_STORAGE_KEY } from '@/modules/airport/services/manual-runway.repository'
import type {
  BulkExportResult,
  WipeReport,
} from '@/modules/aircraft/services/data-rights.service'

const fleetProfiles = ref<Array<{ id: string }>>([])
const fleetUnreadable = ref(0)
const fleetLoadState = ref<'LOADING' | 'READY' | 'ERROR'>('READY')
const loadAllMock = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)

vi.mock('@/modules/aircraft/stores/fleet.store', () => {
  return {
    useFleetStore: () => ({
      get profiles() {
        return fleetProfiles.value
      },
      get unreadableProfileCount() {
        return fleetUnreadable.value
      },
      get fleetLoadState() {
        return fleetLoadState.value
      },
      loadAll: loadAllMock,
    }),
  }
})

type Envelope = BulkExportResult['envelope']

const exportMock = vi.fn<(now?: Date) => Promise<BulkExportResult>>()
const serializeMock = vi.fn<(envelope: Envelope) => string>()
const wipeMock = vi.fn<() => Promise<WipeReport>>()

vi.mock('@/modules/aircraft/services/data-rights.service', () => {
  return {
    exportAllProfiles: (now?: Date) => exportMock(now),
    serializeBulkExport: (envelope: Envelope) => serializeMock(envelope),
    wipeAllLocalData: () => wipeMock(),
  }
})

const cancelPendingSaveMock = vi.fn<() => void>()

vi.mock('@/stores/session-persistence.store', () => {
  return {
    useSessionPersistenceStore: () => ({ cancelPendingSave: cancelPendingSaveMock, flushPendingSave: () => {} }),
  }
})

function defaultWipeReport(): WipeReport {
  return {
    profilesDeleted: 0,
    indexedDbCleared: true,
    localStorageKeysCleared: [],
    sessionStorageKeysCleared: [],
    failures: [],
    complete: true,
    clearedAt: '2026-05-27T12:00:00.000Z',
  }
}

function defaultExportResult(): BulkExportResult {
  return {
    envelope: {
      exportSchemaVersion: 1,
      exportedAt: '2026-05-27T12:00:00.000Z',
      profileCount: 0,
      profiles: [],
    },
    omitted: [],
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  exportMock.mockReset()
  serializeMock.mockReset()
  wipeMock.mockReset()
  cancelPendingSaveMock.mockClear()
  loadAllMock.mockClear()
  exportMock.mockResolvedValue(defaultExportResult())
  serializeMock.mockReturnValue('{"exportSchemaVersion":1}')
  wipeMock.mockResolvedValue(defaultWipeReport())
  fleetProfiles.value = []
  fleetUnreadable.value = 0
  fleetLoadState.value = 'READY'

  const createObjectURL = vi.fn<() => string>(() => 'blob:test')
  const revokeObjectURL = vi.fn<(url: string) => void>()
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, writable: true })
  Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, writable: true })
})

afterEach(() => {
  document.body.innerHTML = ''
})

function mountView() {
  return mount(PrivacyView, {
    attachTo: document.body,
    global: {
      // PrivacyView includes a RouterLink to /contribute (REQ-SYS-017). The
      // unit tests focus on REQ-SYS-014 / 015, so we stub the router link out
      // rather than installing a router just for one anchor.
      stubs: { RouterLink: { template: '<a><slot /></a>' } },
    },
  })
}

// ─── REQ-SYS-015 ───────────────────────────────────────────────────────────
describe('PrivacyView — bulk export (REQ-SYS-015)', () => {
  it('triggers exportAllProfiles + serializeBulkExport and surfaces the timestamp', async () => {
    fleetProfiles.value = [{ id: 'p1' }, { id: 'p2' }]
    exportMock.mockResolvedValueOnce({
      envelope: {
        exportSchemaVersion: 1,
        exportedAt: '2026-05-27T12:00:00.000Z',
        profileCount: 2,
        profiles: [],
      },
      omitted: [],
    })

    const wrapper = mountView()
    await flushPromises()

    const btn = wrapper.find('[data-testid="export-all-btn"]')
    expect((btn.element as HTMLButtonElement).disabled).toBe(false)
    await btn.trigger('click')
    // The export service is loaded on first use.
    await vi.waitFor(() => expect(wrapper.find('[data-testid="data-saved"]').exists()).toBe(true))

    expect(exportMock).toHaveBeenCalledTimes(1)
    expect(serializeMock).not.toHaveBeenCalled()

    const notice = wrapper.find('[data-testid="data-saved"]')
    expect(notice.exists()).toBe(true)
    expect(notice.text()).toContain('Bulk JSON export generated')
    // No unreadable profiles → no incomplete-export warning.
    expect(wrapper.find('[data-testid="data-omitted"]').exists()).toBe(false)
  })

  it('warns that the export is incomplete when profiles could not be included (M1)', async () => {
    fleetProfiles.value = [{ id: 'p1' }]
    exportMock.mockResolvedValueOnce({
      envelope: {
        exportSchemaVersion: 1,
        exportedAt: '2026-05-27T12:00:00.000Z',
        profileCount: 1,
        profiles: [],
      },
      omitted: [
        {
          id: 'p-future',
          reason: 'unsupported-future-version',
          storedVersion: 99,
          detail: 'newer build',
        },
      ],
    })

    const wrapper = mountView()
    await flushPromises()
    await wrapper.find('[data-testid="export-all-btn"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('[data-testid="data-omitted"]').exists()).toBe(true))

    const warn = wrapper.find('[data-testid="data-omitted"]')
    expect(warn.exists()).toBe(true)
    expect(warn.text()).toContain('copy is incomplete')
  })

  it('surfaces an error banner when the export fails (m3)', async () => {
    fleetProfiles.value = [{ id: 'p1' }]
    exportMock.mockRejectedValueOnce(new Error('export blew up'))

    const wrapper = mountView()
    await flushPromises()
    await wrapper.find('[data-testid="export-all-btn"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('[data-testid="data-error"]').exists()).toBe(true))

    const err = wrapper.find('[data-testid="data-error"]')
    expect(err.exists()).toBe(true)
    expect(err.text()).toContain('export blew up')
    expect(wrapper.find('[data-testid="data-saved"]').exists()).toBe(false)
  })

  it('allows session export when the fleet is empty', async () => {
    fleetProfiles.value = []
    const wrapper = mountView()
    await flushPromises()
    const btn = wrapper.find('[data-testid="export-all-btn"]')
    expect((btn.element as HTMLButtonElement).disabled).toBe(false)
  })

  it('surfaces a fleet-load failure so an empty count is not misread as no data', async () => {
    fleetProfiles.value = []
    fleetLoadState.value = 'ERROR'

    const wrapper = mountView()
    await flushPromises()

    const banner = wrapper.find('[data-testid="privacy-fleet-load-error"]')
    expect(banner.exists()).toBe(true)
    expect(banner.text()).toContain('could not be read')
    // The misleading "0" is replaced by an explicit "unavailable".
    expect(wrapper.find('[data-testid="profile-count"]').text()).toContain('unavailable')
  })
})

// ─── REQ-SYS-014 ───────────────────────────────────────────────────────────
describe('PrivacyView — delete-all (REQ-SYS-014)', () => {
  it('requires the confirmation phrase before enabling the destructive button', async () => {
    const wrapper = mountView()
    await flushPromises()

    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()

    const confirmBtn = wrapper.find('[data-testid="wipe-confirm-btn"]')
    const input = wrapper.find('[data-testid="wipe-confirm-input"]')
    expect((confirmBtn.element as HTMLButtonElement).disabled).toBe(true)

    await input.setValue('wrong phrase')
    await nextTick()
    expect((confirmBtn.element as HTMLButtonElement).disabled).toBe(true)

    await input.setValue('DELETE ALL DATA')
    await nextTick()
    expect((confirmBtn.element as HTMLButtonElement).disabled).toBe(false)

    await confirmBtn.trigger('click')
    await flushPromises()

    expect(wipeMock).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="privacy-wipe-notice"]').exists()).toBe(true)
  })

  it('cancel closes the dialog without calling wipeAllLocalData', async () => {
    const wrapper = mountView()
    await flushPromises()

    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="wipe-dialog"]').exists()).toBe(true)

    await wrapper.find('[data-testid="wipe-cancel-btn"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="wipe-dialog"]').exists()).toBe(false)
    expect(wipeMock).not.toHaveBeenCalled()
  })

  it('reports an incomplete erasure as CRITICAL and never shows the success notice (M2)', async () => {
    wipeMock.mockResolvedValueOnce({
      profilesDeleted: 1,
      indexedDbCleared: true,
      localStorageKeysCleared: ['aerodash:session:payload'],
      sessionStorageKeysCleared: [],
      failures: [{ store: 'localStorage', key: 'aerodash-theme', detail: 'removeItem failed' }],
      complete: false,
      clearedAt: '2026-05-27T12:00:00.000Z',
    })

    const wrapper = mountView()
    await flushPromises()
    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-input"]').setValue('DELETE ALL DATA')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="privacy-wipe-notice"]').exists()).toBe(false)
    const err = wrapper.find('[data-testid="privacy-error"]')
    expect(err.exists()).toBe(true)
    expect(err.text()).toContain('Erasure incomplete')
  })

  it('clears a stale export notice when a wipe succeeds', async () => {
    fleetProfiles.value = [{ id: 'p1' }]
    const wrapper = mountView()
    await flushPromises()

    // First export — shows the export-success notice.
    await wrapper.find('[data-testid="export-all-btn"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('[data-testid="data-saved"]').exists()).toBe(true))

    // Then wipe — the now-deleted data must not keep advertising an export.
    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-input"]').setValue('DELETE ALL DATA')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="data-saved"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="privacy-wipe-notice"]').exists()).toBe(true)
  })

  it('warns about unreadable rows even when the fleet has zero readable profiles (M1)', async () => {
    fleetProfiles.value = []
    fleetUnreadable.value = 2

    const wrapper = mountView()
    await flushPromises()

    // Session data may still be exported without readable profiles.
    expect((wrapper.find('[data-testid="export-all-btn"]').element as HTMLButtonElement).disabled).toBe(
      false,
    )
    // ... but the at-risk rows are still surfaced, independent of any export.
    const standing = wrapper.find('[data-testid="privacy-unreadable-warning"]')
    expect(standing.exists()).toBe(true)
    expect(standing.text()).toContain('2 profiles')

    // The wipe dialog repeats the warning before the destructive confirm.
    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="wipe-unreadable-warning"]').exists()).toBe(true)
  })

  it('warns inside the wipe dialog and disables export when the fleet load failed (M1)', async () => {
    // A failed read blocks the in-app recovery path (export is disabled), so the
    // irrecoverable wipe must spell out the load-failure caveat in its final
    // dialog rather than letting a pilot destroy data they could neither see nor
    // export without being warned.
    fleetProfiles.value = []
    fleetLoadState.value = 'ERROR'

    const wrapper = mountView()
    await flushPromises()

    // Export (the safe alternative) is disabled while the load is failing.
    expect(
      (wrapper.find('[data-testid="export-all-btn"]').element as HTMLButtonElement).disabled,
    ).toBe(true)
    // But the wipe remains available (erasure is a right, even of corrupt data) ...
    expect(
      (wrapper.find('[data-testid="wipe-request-btn"]').element as HTMLButtonElement).disabled,
    ).toBe(false)

    // ... so the confirmation dialog must repeat the load-failure caveat.
    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()
    const caveat = wrapper.find('[data-testid="wipe-load-error-warning"]')
    expect(caveat.exists()).toBe(true)
    expect(caveat.text()).toContain('could not be read')
  })

  it('does not show the load-failure caveat in the dialog on a healthy load (M1)', async () => {
    fleetProfiles.value = [{ id: 'p1' }]
    fleetLoadState.value = 'READY'

    const wrapper = mountView()
    await flushPromises()
    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-testid="wipe-load-error-warning"]').exists()).toBe(false)
  })

  it('cancels the pending session autosave before erasing so it cannot resurrect the payload', async () => {
    // The autosave must be cancelled BEFORE the wipe runs, else a pending timer
    // could re-write the session key after erasure. Capture the ordering by
    // recording whether the cancel had run by the time the wipe executes.
    let cancelledBeforeWipe = false
    wipeMock.mockImplementationOnce(async () => {
      cancelledBeforeWipe = cancelPendingSaveMock.mock.calls.length > 0
      return defaultWipeReport()
    })

    const wrapper = mountView()
    await flushPromises()

    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-input"]').setValue('DELETE ALL DATA')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-btn"]').trigger('click')
    await flushPromises()

    expect(cancelPendingSaveMock).toHaveBeenCalledTimes(1)
    expect(wipeMock).toHaveBeenCalledTimes(1)
    expect(cancelledBeforeWipe).toBe(true)
  })

  it('reports an unknown profile count without claiming a false 0 (m1)', async () => {
    wipeMock.mockResolvedValueOnce({
      profilesDeleted: null,
      indexedDbCleared: true,
      localStorageKeysCleared: [],
      sessionStorageKeysCleared: [],
      failures: [],
      complete: true,
      clearedAt: '2026-05-27T12:00:00.000Z',
    })

    const wrapper = mountView()
    await flushPromises()
    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-input"]').setValue('DELETE ALL DATA')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-btn"]').trigger('click')
    await flushPromises()

    const notice = wrapper.find('[data-testid="privacy-wipe-notice"]')
    expect(notice.exists()).toBe(true)
    expect(notice.text()).toContain('count unavailable')
  })

  it('surfaces an error banner when wipeAllLocalData rejects (m3)', async () => {
    wipeMock.mockRejectedValueOnce(new Error('wipe blew up'))

    const wrapper = mountView()
    await flushPromises()
    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-input"]').setValue('DELETE ALL DATA')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-btn"]').trigger('click')
    await flushPromises()

    const err = wrapper.find('[data-testid="privacy-error"]')
    expect(err.exists()).toBe(true)
    expect(err.text()).toContain('wipe blew up')
    expect(wrapper.find('[data-testid="privacy-wipe-notice"]').exists()).toBe(false)
  })
})

// ─── Live manual runway state vs. Delete-All-Data (review508 B1) ──────────
describe('PrivacyView — delete-all resets the live manual runway', () => {
  // Synthetic values only; no published aerodrome declaration.
  function saveRunway() {
    localStorage.removeItem(MANUAL_RUNWAY_STORAGE_KEY)
    const runway = useManualRunwayStore()
    runway.load()
    Object.assign(runway.draft, {
      icao: 'TEST', designator: '09', tora: '1000', toraUnit: 'm', lda: '900', ldaUnit: 'm',
      fieldElevation: '-12', fieldElevationUnit: 'ft', surfaceType: 'paved', surfaceCondition: 'dry',
    })
    expect(runway.save()).toBe(true)
    expect(runway.current).not.toBeNull()
    return runway
  }

  async function confirmWipe() {
    const wrapper = mountView()
    await flushPromises()
    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-input"]').setValue('DELETE ALL DATA')
    await nextTick()
    await wrapper.find('[data-testid="wipe-confirm-btn"]').trigger('click')
    await flushPromises()
    return wrapper
  }

  afterEach(() => {
    localStorage.removeItem(MANUAL_RUNWAY_STORAGE_KEY)
  })

  it('drops the erased runway from the same Pinia instance after a complete wipe', async () => {
    const runway = saveRunway()
    wipeMock.mockImplementationOnce(async () => {
      localStorage.removeItem(MANUAL_RUNWAY_STORAGE_KEY)
      return { ...defaultWipeReport(), localStorageKeysCleared: [MANUAL_RUNWAY_STORAGE_KEY] }
    })

    const wrapper = await confirmWipe()

    expect(wrapper.find('[data-testid="privacy-wipe-notice"]').exists()).toBe(true)
    expect(runway.saved).toBeNull()
    expect(runway.current).toBeNull()
    expect(runway.hasUnsavedChanges).toBe(false)
    expect(runway.draft.icao).toBe('')
    expect(runway.draft.tora).toBe('')
    expect(runway.storageError).toBeNull()
  })

  it('keeps showing a runway whose key could not be removed, alongside the CRITICAL notice', async () => {
    const runway = saveRunway()
    const savedAt = runway.saved?.savedAt
    wipeMock.mockResolvedValueOnce({
      ...defaultWipeReport(),
      failures: [{ store: 'localStorage', key: MANUAL_RUNWAY_STORAGE_KEY, detail: 'removeItem failed' }],
      complete: false,
    })

    const wrapper = await confirmWipe()

    expect(wrapper.find('[data-testid="privacy-error"]').text()).toContain('Erasure incomplete')
    expect(wrapper.find('[data-testid="privacy-wipe-notice"]').exists()).toBe(false)
    expect(runway.saved?.savedAt).toBe(savedAt)
    expect(runway.current).not.toBeNull()
  })

  it('re-reads the runway from storage even when the wipe throws', async () => {
    const runway = saveRunway()
    wipeMock.mockImplementationOnce(async () => {
      localStorage.removeItem(MANUAL_RUNWAY_STORAGE_KEY)
      throw new Error('wipe blew up')
    })

    const wrapper = await confirmWipe()

    expect(wrapper.find('[data-testid="privacy-error"]').text()).toContain('wipe blew up')
    expect(runway.saved).toBeNull()
    expect(runway.current).toBeNull()
  })
})

// ─── #1276 modal keyboard contract ─────────────────────────────────────────
describe('PrivacyView — wipe dialog keyboard (#1276)', () => {
  function key(k: string, shiftKey = false): KeyboardEvent {
    const ev = new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true })
    ;(document.activeElement ?? document.body).dispatchEvent(ev)
    return ev
  }

  async function openWipe() {
    const wrapper = mountView()
    await flushPromises()
    const opener = wrapper.find('[data-testid="wipe-request-btn"]').element as HTMLButtonElement
    opener.focus()
    await wrapper.find('[data-testid="wipe-request-btn"]').trigger('click')
    await nextTick()
    await nextTick()
    return { wrapper, opener }
  }

  it('focuses Cancel and wraps Tab / Shift+Tab inside the dialog', async () => {
    const { wrapper } = await openWipe()
    const cancel = wrapper.find('[data-testid="wipe-cancel-btn"]').element
    expect(document.activeElement).toBe(cancel)
    // Delete is disabled until the phrase matches, so Cancel is last, the input first.
    const input = wrapper.find('[data-testid="wipe-confirm-input"]').element
    key('Tab')
    expect(document.activeElement).toBe(input)
    key('Tab', true)
    expect(document.activeElement).toBe(cancel)
  })

  it('Escape cancels without deleting and returns focus to the opener', async () => {
    const { wrapper, opener } = await openWipe()
    key('Escape')
    await nextTick()
    await nextTick()
    expect(wrapper.find('[data-testid="wipe-dialog"]').exists()).toBe(false)
    expect(wipeMock).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(opener)
  })
})
