// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, ref } from 'vue'
import type { TrainingPlan } from '@/core/domain/training-review.schema'
import { useReviewStatus } from './use-review-status'
import { useTrainingStore } from './training.store'

const plan = (weight: number) => ({
  aircraft: { registration: 'D-TEST' },
  massBalance: { activeCategory: 'Normal', stations: [{ name: 'Pilot', unit: 'kg', weight, touched: true }] },
  entries: {
    fuel: { method: '', sequence: '', directTripFuel: '', consumption: '', trip: '', reserve: '' },
    performance: {
      temperature: '', pressureAltitude: { method: '', direct: '', qnh: '', qnhUnit: 'hPa', elevation: '', elevationUnit: 'ft' },
      corrections: { takeoff: { headwind: '', slope: '' }, landing: { headwind: '', slope: '' } },
      safetyFactors: { takeoff: { preset: 'poh-afm', custom: '' }, landing: { preset: 'poh-afm', custom: '' } },
      obstacle: { height: '', heightUnit: 'ft', distance: '', distanceUnit: 'm' },
    },
  },
  weatherDetails: { wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' }, qnh: { qnh: '', qnhUnit: 'hPa' }, sources: {}, verified: {} },
  windPanel: { runwayHeading: '', windDirection: '', windSpeed: '', unit: 'kt' },
  runway: null,
  profile: {},
}) as TrainingPlan

beforeEach(() => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v) } })
  vi.stubGlobal('__APP_VERSION__', '0.0.0-test')
  setActivePinia(createPinia())
})

describe('useReviewStatus', () => {
  it('withdraws approval synchronously on any edit and restores it for the exact plan', async () => {
    const store = useTrainingStore()
    const current = ref(plan(80))
    store.setProfile('instructor', 'Ida')
    await store.receive({ format: 'aerodash-training-submission', version: 1, submissionId: crypto.randomUUID(), student: 'Sam', submittedAt: new Date().toISOString(), plan: plan(80) })
    await effectScope().run(async () => {
      const review = useReviewStatus(() => current.value, () => 'D-TEST')
      expect(review.status.value).toBe('submitted')
      await store.decide('D-TEST', 'approved', '', [])
      await vi.waitFor(() => expect(review.status.value).toBe('approved'))
      expect(review.label.value).toContain('COUNTER-SIGNED by Ida for Sam')
      current.value = plan(81)
      expect(review.status.value).toBe('changed')
      expect(review.label.value).toContain('NOT APPROVED')
      current.value = plan(80)
      expect(review.status.value).toBe('approved')
    })
  })

  it('treats a stored decision edited by hand as invalid', async () => {
    const store = useTrainingStore()
    store.setProfile('instructor', 'Ida')
    await store.receive({ format: 'aerodash-training-submission', version: 1, submissionId: crypto.randomUUID(), student: 'Sam', submittedAt: new Date().toISOString(), plan: plan(80) })
    await store.decide('D-TEST', 'returned', 'no', [])
    store.data.reviews['D-TEST']!.decision!.body.decision = 'approved'
    await effectScope().run(async () => {
      const review = useReviewStatus(() => plan(80), () => 'D-TEST')
      await vi.waitFor(() => expect(review.status.value).toBe('invalid'))
    })
  })
})
