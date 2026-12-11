import { readFileSync } from 'node:fs'
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import InputHelp from './InputHelp.vue'

it('provides a named disclosure and its explanation', () => {
  const help = mount(InputHelp, { props: { label: 'QNH' }, slots: { default: 'Pressure setting in hPa or inHg.' } })
  expect(help.get('summary').attributes('aria-label')).toBe('QNH help')
  expect(help.get('details').attributes('open')).toBeUndefined()
  expect(help.text()).toContain('Pressure setting in hPa or inHg.')
})

it('draws the info icon instead of typing a font glyph', () => {
  const help = mount(InputHelp, { props: { label: 'QNH' } })
  expect(help.get('summary svg').attributes('aria-hidden')).toBe('true')
  expect(help.get('summary').text()).toBe('')
  expect(help.html()).not.toContain('ⓘ')
})

it('sits inline when closed and spans the full width when open', () => {
  const css = readFileSync('src/modules/performance/components/InputHelp.vue', 'utf8')
  expect(css).toMatch(/\.input-help \{[^}]*display: inline-block/)
  expect(css).toMatch(/\.input-help\[open\] \{[^}]*flex-basis: 100%/)
  expect(css).toMatch(/summary \{[^}]*min-height: 44px/)
})
