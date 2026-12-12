import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it } from 'vitest'
import HomeView from '../HomeView.vue'

async function mountHome() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<i/>' } }] })
  await router.push('/')
  return mount(HomeView, { global: { plugins: [router] } })
}
const cards = (view: Awaited<ReturnType<typeof mountHome>>) =>
  view.findAll('.modules-grid a .module-card__title').map((title) => title.text())

it('lists Fuel & Endurance before Performance in the Flight Preparation section', async () => {
  const view = await mountHome()
  expect(view.get('#active-heading').text()).toBe('Flight Preparation')
  const labels = cards(view)
  expect(labels.indexOf('Fuel & Endurance')).toBeGreaterThanOrEqual(0)
  expect(labels.indexOf('Fuel & Endurance')).toBeLessThan(labels.indexOf('Performance'))
})

it('links Performance to its standalone route with the same icon treatment as Mass & Balance', async () => {
  const view = await mountHome()
  const performance = view.get('.modules-grid a[href="/performance"]')
  const massBalance = view.get('.modules-grid a[href="/mass-balance"]')
  expect(performance.attributes('href')).toBe('/performance')
  const icon = (card: typeof performance) => card.get('.module-card__icon svg')
  expect(icon(performance).attributes('width')).toBe(icon(massBalance).attributes('width'))
  expect(icon(performance).attributes('height')).toBe(icon(massBalance).attributes('height'))
  expect(performance.classes()).toEqual(massBalance.classes())
})

it('links both user guides from the help area', async () => {
  const view = await mountHome()
  expect(view.findAll('[data-testid="home-help"] a').map((a) => a.attributes('href'))).toEqual([
    '/help',
    '/help#section-11',
    '/help?lang=de',
    '/help?lang=de#section-11',
  ])
})
