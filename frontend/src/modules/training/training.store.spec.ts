// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { TrainingPlan } from '@/core/domain/training-review.schema'
import { parseDecisionFile, parseSubmissionFile } from '@/core/logic/training-review'
import { keyFingerprint, verifyDecision } from './signing'
import { TRAINING_STORAGE_KEY, useTrainingStore } from './training.store'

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
  profile: { registration: 'D-TEST' },
}

const storage = new Map<string, string>()
/** Each "device" is its own storage and store instance. */
const devices = { student: new Map<string, string>(), instructor: new Map<string, string>() }
function use(device: keyof typeof devices) {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => devices[device].get(key) ?? null,
    setItem: (key: string, value: string) => { devices[device].set(key, value) },
    removeItem: (key: string) => { devices[device].delete(key) },
  })
  setActivePinia(createPinia())
  return useTrainingStore()
}

beforeEach(() => {
  storage.clear()
  devices.student.clear()
  devices.instructor.clear()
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
    // The student never holds the instructor's private key.
    expect(devices.student.get(TRAINING_STORAGE_KEY)).not.toContain('"d":')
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
    const solo = use('student')
    solo.setProfile('student', 'Sam')
    const submission = await solo.submit(plan)
    solo.setProfile('instructor', 'Sam')
    await solo.receive(submission)
    const file = await solo.decide('D-TEST', 'approved', '', [])
    await expect(solo.trust(file)).rejects.toThrow('cannot approve your own plan')
    expect(solo.data.trusted).toEqual([])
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
    expect(store.error).toContain('cannot be read')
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
