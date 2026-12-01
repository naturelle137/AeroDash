import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AppLockScreen from '../AppLockScreen.vue'

// REQ-SYS-057
describe('AppLockScreen', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('states that the lock does not encrypt stored data', () => {
    const w = mount(AppLockScreen, { props: { open: true, erasing: false, eraseError: null }, attachTo: document.body })
    expect(document.body.textContent).toContain('It does not encrypt the data stored in this browser.')
    w.unmount()
  })
})
