import { createRouter, createWebHistory } from 'vue-router'
import MassBalanceView from '@/modules/mass-balance/views/MassBalanceView.vue'
import { useAuthStore } from '@/modules/sync/auth.store'
import FleetManagementView from '@/modules/aircraft/views/FleetManagementView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  // Vue Router preserves the previous page's scroll offset by default — landing
  // on Mass & Balance from a scrolled wizard would silently drop the pilot
  // mid-page, hiding the freshly-selected aircraft. Reset to the top on every
  // route push, respecting browser back/forward navigation history.
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    return { top: 0, left: 0 }
  },
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
    },
    {
      path: '/mass-balance',
      name: 'mass-balance',
      component: MassBalanceView,
    },
    {
      path: '/weather',
      name: 'weather',
      component: () => import('@/modules/weather/TafView.vue'),
    },
    {
      path: '/performance',
      name: 'performance',
      component: () => import('@/modules/performance/views/PerformanceView.vue'),
    },
    {
      path: '/airport',
      name: 'airport',
      component: () => import('@/modules/airport/views/AirportView.vue'),
    },
    {
      path: '/fleet',
      name: 'fleet',
      component: FleetManagementView,
    },
    {
      path: '/fleet/new',
      name: 'fleet-new',
      component: () => import('@/modules/aircraft/views/AircraftProfileWizardView.vue'),
    },
    {
      path: '/fleet/:id/edit',
      name: 'fleet-edit',
      component: () => import('@/modules/aircraft/views/AircraftProfileEditorView.vue'),
    },
    {
      path: '/help',
      name: 'help',
      component: () => import('@/views/HelpView.vue'),
    },
    {
      path: '/about',
      name: 'about',
      component: () => import('@/views/AboutView.vue'),
    },
    {
      path: '/privacy',
      name: 'privacy',
      component: () => import('@/views/PrivacyView.vue'),
    },
    {
      path: '/settings',
      name: 'settings',
      component: () => import('@/views/SettingsView.vue'),
      beforeEnter: () => (useAuthStore().enabled ? true : { name: 'home' }),
    },
    {
      path: '/auth/callback',
      name: 'auth-callback',
      component: () => import('@/modules/sync/AuthCallbackView.vue'),
    },
    {
      path: '/contribute',
      name: 'contribute',
      component: () => import('@/views/ContributeView.vue'),
    },
  ],
})

export default router
