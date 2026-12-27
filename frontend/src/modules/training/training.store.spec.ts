// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { IDBFactory } from 'fake-indexeddb'
import { loadSigningKey } from './key-store'
import type { TrainingPlan } from '@/core/domain/training-review.schema'
import { parseDecisionFile, parseSubmissionFile } from '@/core/logic/training-review'
import { keyFingerprint, verifyDecision } from './signing'
import { TRAINING_STORAGE_KEY, useTrainingStore } from './training.store'
import { useLocale } from '@/shared/i18n/locale'

const plan: TrainingPlan = {
  aircraft: { registration: 'D-TEST' },
  massBalance: { activeCategory: 'Normal', stations: [{ name: 'Pilot', unit: 'kg', weight: 80, touched: true }] },
  entries: {
    fuel: { method: '', sequence: '', directTripFuel: '', consumption: '', trip: '', reserve: '' },
    performance: {
      temperature: '15',
      pressureAltitude: { method: '', direct: '', qnh: '', qnhUnit: 'hPa', elevation: '', elevationUnit: 'ft' },
      corrections: { takeoff: { headwind: '', slope: '' }, landing: { headwind: '', slope: '' } },
      safetyFactors: { takeoff: { preset: 'poh-afm', custom: '' }, landing: { preset: 'poh-afm', custom: '' } },
      obstacle: { height: '', heightUnit: 'ft', distance: '', distanceUnit: 'm' },
    },
  },
  weatherDetails: { wind: { windDirection: '', windSpeed: '', unit: 'kt', gustSpeed: '' }, qnh: { qnh: '', qnhUnit: 'hPa' }, sources: {}, verified: {} },
  windPanel: { runwayHeading: '', windDirection: '', windSpeed: '', unit: 'kt' },
  runway: null,
  manual: {
    configuration: '',
    corrections: {
      takeoff: { windFactor: '', windAddend: '', windSource: '', surfaceFactor: '', surfaceAddend: '', surfaceSource: '', slopeFactor: '', slopeAddend: '', slopeSource: '', groundOrder: 'surface-first', windOrder: 'after-ground' },
      landing: { windFactor: '', windAddend: '', windSource: '', surfaceFactor: '', surfaceAddend: '', surfaceSource: '', slopeFactor: '', slopeAddend: '', slopeSource: '', groundOrder: 'surface-first', windOrder: 'after-ground' },
    },
  },
  profile: { registration: 'D-TEST' },
}

const storage = new Map<string, string>()
/** Each "device" is its own storage and store instance. */
const devices = { student: new Map<string, string>(), instructor: new Map<string, string>() }
let databases: Record<keyof typeof devices, IDBFactory>
function use(device: keyof typeof devices) {
  vi.stubGlobal('indexedDB', databases[device])
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => devices[device].get(key) ?? null,
    setItem: (key: string, value: string) => { devices[device].set(key, value) },
    removeItem: (key: string) => { devices[device].delete(key) },
  })
  setActivePinia(createPinia())
  return useTrainingStore()
}

beforeEach(() => {
  useLocale().setLocale('en')
  storage.clear()
  devices.student.clear()
  devices.instructor.clear()
  databases = { student: new IDBFactory(), instructor: new IDBFactory() }
  vi.stubGlobal('__APP_VERSION__', '0.0.0-test')
})

async function roundTrip(decision: 'approved' | 'returned') {
  let student = use('student')
  student.setProfile('student', 'Sam Student')
  const submission = await student.submit(plan)

  const instructor = use('instructor')
  instructor.setProfile('instructor', 'Ida Instructor')
  const received = parseSubmissionFile(JSON.stringify(submission))
  if (!received.ok) throw new Error(received.error)
  await instructor.receive(received.file)
  const signed = await instructor.decide('D-TEST', decision, 'Check reserve', ['WARN · synthetic'])

  const parsed = parseDecisionFile(JSON.stringify(signed))
  if (!parsed.ok) throw new Error(parsed.error)
  student = use('student')
  return { student, instructor, file: parsed.file }
}

describe('training review handover', () => {
  it('records a verifiable counter-signature with who and when on both devices', async () => {
    const { student, instructor, file } = await roundTrip('approved')
    await student.receiveDecision(file)

    expect(await verifyDecision(file)).toBe(true)
    expect(student.data.reviews['D-TEST']?.decision?.body).toMatchObject({ instructor: 'Ida Instructor', student: 'Sam Student', decision: 'approved', warnings: ['WARN · synthetic'] })
    expect(student.data.audit.map((e) => e.event)).toEqual(['submitted', 'approved'])
    expect(instructor.data.audit.map((e) => e.event)).toEqual(['received', 'approved'])
    expect(student.data.audit[1]).toMatchObject({ instructor: 'Ida Instructor', at: file.body.decidedAt, keyFingerprint: await keyFingerprint(file.publicKey) })
    // Neither record holds a private key, and the student's device holds none at all.
    for (const device of Object.values(devices)) expect(device.get(TRAINING_STORAGE_KEY)).not.toContain('"d":')
    use('student')
    expect(await loadSigningKey()).toBeNull()
  })

  it('keeps the private key as a key that cannot be read out, and reuses it', async () => {
    const { file } = await roundTrip('approved')
    use('instructor')
    const stored = (await loadSigningKey())!
    expect(stored.privateKey.extractable).toBe(false)
    await expect(crypto.subtle.exportKey('jwk', stored.privateKey)).rejects.toThrow(/extractable/i)
    expect(stored.publicKey).toEqual(file.publicKey)
  })

  it('never decides a submission made on the same device, also after a role change', async () => {
    const solo = use('student')
    solo.setProfile('student', 'Sam')
    const submission = await solo.submit(plan)
    solo.setProfile('instructor', 'Ida')
    for (const decision of ['approved', 'returned'] as const) {
      await expect(solo.decide('D-TEST', decision, 'x', [])).rejects.toThrow('submitted this plan from this device')
    }
    // Opening the saved file again, or a copy with another id, changes nothing.
    for (const file of [submission, { ...submission, submissionId: crypto.randomUUID() }]) {
      await solo.receive(file)
      await expect(solo.decide('D-TEST', 'approved', '', [])).rejects.toThrow('submitted this plan from this device')
    }
    expect(solo.data.reviews['D-TEST']?.decision).toBeUndefined()
  })

  it.each([
    ['the decision', { decision: 'approved' as const }],
    ['the instructor name', { instructor: 'Someone Else' }],
    ['the time', { decidedAt: '2000-01-01T00:00:00.000Z' }],
  ])('rejects a file with an altered %s', async (_name, change) => {
    const { student, file } = await roundTrip('returned')
    await expect(student.receiveDecision({ ...file, body: { ...file.body, ...change, comment: 'x' } })).rejects.toThrow('signature is not valid')
    expect(student.data.reviews['D-TEST']?.decision).toBeUndefined()
  })

  it('rejects a decision for another submission or plan', async () => {
    const { file } = await roundTrip('approved')
    const student = use('student')
    await student.submit({ ...plan, massBalance: { ...plan.massBalance, stations: [{ name: 'Pilot', unit: 'kg', weight: 95, touched: true }] } })
    await expect(student.receiveDecision(file)).rejects.toThrow('does not belong')
  })

  it('refuses to trust a key made on the same device', async () => {
    const { file } = await roundTrip('approved')
    const instructor = use('instructor')
    await expect(instructor.trust(file)).rejects.toThrow('cannot approve your own plan')
    expect(instructor.data.confirmedKeys).toEqual([])
    // Also when the readable record no longer names the key.
    devices.instructor.clear()
    instructor.load()
    await expect(instructor.trust(file)).rejects.toThrow('cannot approve your own plan')
  })

  it('does not decide twice or without a name', async () => {
    await roundTrip('approved')
    const instructor = use('instructor')
    await expect(instructor.decide('D-TEST', 'returned', 'again', [])).rejects.toThrow('no open submission')
    const nameless = use('student')
    nameless.setProfile('student', '  ')
    await expect(nameless.submit(plan)).rejects.toThrow('name')
  })

  it('keeps an unreadable record untouched and refuses to write over it', () => {
    devices.student.set(TRAINING_STORAGE_KEY, '{broken')
    const store = use('student')
    expect(store.error?.message).toContain('cannot be read')
    expect(() => store.setProfile('student', 'Sam')).toThrow('cannot be read')
    expect(devices.student.get(TRAINING_STORAGE_KEY)).toBe('{broken')
  })

  it('reports a failed write instead of success', async () => {
    const store = use('student')
    store.setProfile('student', 'Sam')
    vi.stubGlobal('localStorage', { getItem: (key: string) => devices.student.get(key) ?? null, setItem: () => { throw new Error('full') } })
    await expect(store.submit(plan)).rejects.toThrow('Could not save')
    expect(store.data.reviews).toEqual({})
  })

  it('keeps what another tab recorded and forgets everything after a wipe', async () => {
    const first = use('student')
    first.setProfile('student', 'Sam')
    setActivePinia(createPinia())
    const second = useTrainingStore()
    await second.submit(plan)
    first.setProfile('student', 'Sam S')
    expect(first.data.audit).toHaveLength(1)
    devices.student.clear()
    first.load()
    expect(first.data).toMatchObject({ role: 'none', audit: [], reviews: {} })
  })
})
