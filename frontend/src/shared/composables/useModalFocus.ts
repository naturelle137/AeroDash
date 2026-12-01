import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'

const FOCUSABLE =
  'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'

export interface ModalFocusOptions {
  /** Control that receives focus on open; defaults to the first focusable one. */
  initialFocus?: () => HTMLElement | null | undefined
  /**
   * Escape handler. When given, Escape is consumed and this runs (use a no-op
   * to make Escape inert). When omitted, Escape is left to the dialog itself.
   */
  onEscape?: () => void
}

function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
  )
}

/**
 * Shared modal keyboard contract: initial focus, Tab / Shift+Tab wrapping
 * inside the dialog, and focus return to the opener on close. Active while
 * `dialogEl` is mounted (pass the ref of the rendered dialog element).
 * Capture-phase listener, so it does not depend on `inert` support.
 */
export function useModalFocus(dialogEl: Ref<HTMLElement | null>, options: ModalFocusOptions = {}): void {
  let lastFocused: HTMLElement | null = null
  let listening = false

  function onKeydown(event: KeyboardEvent): void {
    const root = dialogEl.value
    if (!root) return
    if (event.key === 'Escape' && options.onEscape) {
      event.preventDefault()
      event.stopPropagation()
      options.onEscape()
      return
    }
    if (event.key !== 'Tab') return
    const items = focusableIn(root)
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) {
      event.preventDefault()
      return
    }
    const active = document.activeElement as HTMLElement | null
    if (!active || !root.contains(active)) {
      event.preventDefault()
      ;(event.shiftKey ? last : first).focus()
    } else if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  function stop(): void {
    if (listening) document.removeEventListener('keydown', onKeydown, true)
    listening = false
    if (lastFocused?.isConnected) lastFocused.focus?.()
    lastFocused = null
  }

  watch(
    dialogEl,
    async (el) => {
      if (el) {
        const active = document.activeElement as HTMLElement | null
        lastFocused = active && active !== document.body && !el.contains(active) ? active : null
        if (!listening) document.addEventListener('keydown', onKeydown, true)
        listening = true
        await nextTick()
        const target = options.initialFocus?.() ?? focusableIn(el)[0]
        target?.focus()
      } else {
        stop()
      }
    },
    { flush: 'post', immediate: true },
  )

  onBeforeUnmount(stop)
}
