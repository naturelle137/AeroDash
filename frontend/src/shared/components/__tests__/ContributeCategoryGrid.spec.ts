import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ContributeCategoryGrid from '../ContributeCategoryGrid.vue'

describe('ContributeCategoryGrid', () => {
  it('renders three category buttons with plain-language labels', () => {
    const w = mount(ContributeCategoryGrid)
    expect(w.find('[data-testid="category-defect"]').text()).toContain('Report a defect')
    expect(w.find('[data-testid="category-feature"]').text()).toContain('Request a feature')
    expect(w.find('[data-testid="category-security"]').text()).toContain('Report a security vulnerability')
  })

  it('shows a one-sentence description under each label (REQ-SYS-034)', () => {
    const w = mount(ContributeCategoryGrid)
    expect(w.find('[data-testid="category-defect"]').text()).toContain("Something doesn't work the way it should.")
    expect(w.find('[data-testid="category-feature"]').text()).toContain('Suggest something new or an improvement.')
    expect(w.find('[data-testid="category-security"]').text()).toContain("You've found a way the app could be abused.")
  })

  it('shows each channel help only after its uniquely named info control is activated', async () => {
    const w = mount(ContributeCategoryGrid)
    const buttons = w.findAll('.info-popover__button')
    const names = buttons.map((b) => b.attributes('aria-label'))
    expect(new Set(names).size).toBe(3)
    expect((w.find('[role="note"]').element as HTMLElement).style.display).toBe('none')
    await buttons[0]!.trigger('click')
    const note = w.findAll('[role="note"]')[0]!
    expect((note.element as HTMLElement).style.display).not.toBe('none')
    expect(note.text()).toMatch(/wrong number/i)
    expect(w.emitted('pick')).toBeUndefined()
  })

  it.each([
    ['defect'],
    ['feature'],
    ['security'],
  ])('emits "pick" with the category id when %s button is clicked', async (id) => {
    const w = mount(ContributeCategoryGrid)
    await w.find(`[data-testid="category-${id}"]`).trigger('click')
    expect(w.emitted('pick')).toEqual([[id]])
  })
})
