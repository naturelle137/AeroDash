/**
 * Shared modal keyboard contract (#1276): Tab / Shift+Tab wrap, initial focus,
 * Escape and focus return — one test group per dialog.
 *
 * @see frontend/src/shared/composables/useModalFocus.ts
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import ConfirmDialog from '@/shared/components/ConfirmDialog.vue'
import ActionChoiceDialog from '@/shared/components/ActionChoiceDialog.vue'
import AppLockScreen from '@/shared/components/AppLockScreen.vue'
import VerifyProfileDialog from '@/modules/aircraft/components/VerifyProfileDialog.vue'
import UnverifiedExportGate from '@/modules/export/UnverifiedExportGate.vue'

let opener: HTMLButtonElement

beforeEach(() => {
  setActivePinia(createPinia())
  opener = document.createElement('button')
  opener.textContent = 'opener'
  document.body.appendChild(opener)
  opener.focus()
})

afterEach(() => {
  document.body.innerHTML = ''
})

function press(key: string, shiftKey = false): KeyboardEvent {
  const ev = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
  ;(document.activeElement ?? document.body).dispatchEvent(ev)
  return ev
}

function focusables(root: Element): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>('button, input, a[href]'),
  ).filter((el) => !el.hasAttribute('disabled'))
}

async function settle(): Promise<void> {
  await nextTick()
  await nextTick()
}

interface Case {
  name: string
  root: string
  mountIt: () => VueWrapper
  initial: (root: Element) => Element
  /** Close by prop (focus return) */
  close: (w: VueWrapper) => Promise<void>
  escape: 'cancel' | 'inert'
  escapeEvent?: string
}

const cases: Case[] = [
  {
    name: 'ConfirmDialog',
    root: '.confirm-dialog',
    mountIt: () =>
      mount(ConfirmDialog, {
        attachTo: document.body,
        props: { open: false, title: 't', message: 'm' },
      }),
    initial: (r) => r.querySelector('.confirm-dialog__btn--cancel')!,
    close: async (w) => void (await w.setProps({ open: false })),
    escape: 'cancel',
    escapeEvent: 'cancel',
  },
  {
    name: 'ActionChoiceDialog',
    root: '.action-choice',
    mountIt: () =>
      mount(ActionChoiceDialog, {
        attachTo: document.body,
        props: {
          open: false,
          title: 't',
          message: 'm',
          actions: [
            { id: 'a', label: 'A', variant: 'danger' },
            { id: 'b', label: 'B', default: true },
          ],
        },
      }),
    initial: (r) => r.querySelectorAll('button')[1]!,
    close: async (w) => void (await w.setProps({ open: false })),
    escape: 'cancel',
    escapeEvent: 'dismiss',
  },
  {
    name: 'VerifyProfileDialog',
    root: '.verify-dialog',
    mountIt: () =>
      mount(VerifyProfileDialog, {
        attachTo: document.body,
        props: { open: false, registration: 'D-ABCD' },
      }),
    initial: (r) => r.querySelector('input')!,
    close: async (w) => void (await w.setProps({ open: false })),
    escape: 'cancel',
    escapeEvent: 'cancel',
  },
  {
    name: 'AppLockScreen',
    root: '.app-lock',
    mountIt: () =>
      mount(AppLockScreen, {
        attachTo: document.body,
        props: { open: false, erasing: false, eraseError: null },
      }),
    initial: (r) => r.querySelector('[data-testid="app-lock-input"]')!,
    close: async (w) => void (await w.setProps({ open: false })),
    escape: 'inert',
  },
]

describe.each(cases)('useModalFocus in $name', (c) => {
  async function open(): Promise<VueWrapper> {
    const w = c.mountIt()
    await w.setProps({ open: true })
    await settle()
    return w
  }

  it('moves initial focus to the intended control', async () => {
    await open()
    const root = document.querySelector(c.root)!
    expect(document.activeElement).toBe(c.initial(root))
  })

  it('wraps Tab from the last control to the first', async () => {
    await open()
    const items = focusables(document.querySelector(c.root)!)
    items[items.length - 1]!.focus()
    const ev = press('Tab')
    expect(ev.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(items[0])
  })

  it('wraps Shift+Tab from the first control to the last', async () => {
    await open()
    const items = focusables(document.querySelector(c.root)!)
    items[0]!.focus()
    const ev = press('Tab', true)
    expect(ev.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(items[items.length - 1])
  })

  it('pulls focus back in when it has escaped the dialog', async () => {
    await open()
    opener.focus()
    press('Tab')
    expect(document.querySelector(c.root)!.contains(document.activeElement)).toBe(true)
  })

  it('handles Escape', async () => {
    const w = await open()
    press('Escape')
    const emitted = Object.keys(w.emitted()).filter((k) => !k.startsWith('update'))
    expect(emitted).toEqual(c.escapeEvent ? [c.escapeEvent] : [])
    // Still open either way: closing is the parent's decision.
    expect(document.querySelector(c.root)).not.toBeNull()
  })

  it('returns focus to the opener on close', async () => {
    const w = await open()
    expect(document.activeElement).not.toBe(opener)
    await c.close(w)
    await settle()
    expect(document.activeElement).toBe(opener)
  })
})

describe('useModalFocus in UnverifiedExportGate', () => {
  const gate = {
    notification: { id: 'X-1', message: 'Unverified' },
    status: 'unverified',
    parameters: ['mtow'],
  } as never

  function mountGate() {
    return mount(UnverifiedExportGate, {
      attachTo: document.body,
      props: { gate, action: 'Print' },
    })
  }

  it('focuses Cancel, not Acknowledge', async () => {
    mountGate()
    await settle()
    expect(document.activeElement?.textContent).toBe('Cancel')
  })

  it('wraps Tab and Shift+Tab', async () => {
    mountGate()
    await settle()
    const items = focusables(document.querySelector('[data-testid="export-gate"]')!)
    items[items.length - 1]!.focus()
    press('Tab')
    expect(document.activeElement).toBe(items[0])
    press('Tab', true)
    expect(document.activeElement).toBe(items[items.length - 1])
  })

  it('Escape cancels and never acknowledges', async () => {
    const w = mountGate()
    await settle()
    press('Escape')
    expect(w.emitted('cancel')).toHaveLength(1)
    expect(w.emitted('acknowledge')).toBeUndefined()
  })

  it('shows German help', async () => {
    const language = vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE')
    const w = mountGate()
    await w.get('button[aria-label="Nicht verifizierte Daten info"]').trigger('click')
    expect(w.get('[role=note]').text()).toContain('die Einträge bleiben unverifiziert')
    language.mockRestore()
    w.unmount()
  })

  it('closes help before cancelling the dialog', async () => {
    const w = mountGate()
    await settle()
    const help = w.get('button[aria-label="Unverified data info"]')
    await help.trigger('click')
    ;(help.element as HTMLElement).focus()
    expect(w.get('[role=note]').isVisible()).toBe(true)
    press('Escape')
    await settle()
    expect(w.get('[role=note]').isVisible()).toBe(false)
    expect(w.emitted('cancel')).toBeUndefined()
    expect(w.emitted('acknowledge')).toBeUndefined()
    press('Escape')
    expect(w.emitted('cancel')).toHaveLength(1)
  })

  it('returns focus to the opener when removed', async () => {
    const w = mountGate()
    await settle()
    w.unmount()
    expect(document.activeElement).toBe(opener)
  })
})
