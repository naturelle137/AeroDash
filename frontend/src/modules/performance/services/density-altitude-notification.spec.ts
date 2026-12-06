import { describe, expect, it } from 'vitest'
import { presentOperationalAssessment, presentPerformance } from './performance-presentation'
import type { GroupAssessment } from './poh-inspection'

const blocked: GroupAssessment = { status: 'blocked', massKg: null, reason: 'mass', message: 'No mass.' }
const present = (pressureAltitudeFt: number, temperatureC: number) => presentPerformance({
  inputKey: 'k', inputs: [], aircraft: null, takeoff: { status: 'unavailable', reason: 'x' }, landing: { status: 'unavailable', reason: 'x' },
  assessment: { status: 'assessed', conditions: { pressureAltitudeFt, temperatureC }, takeoff: blocked, landing: blocked },
  pressureAltitudeBasis: '', pendingReason: 'x', runway: { status: 'unavailable', reason: 'x' }, operational: presentOperationalAssessment(null, 'x'),
})

describe('density altitude presentation', () => {
  it('shows density altitude rounded up as an approximation', () => {
    expect(present(0, 15).conditions?.densityAltitude).toBe('0 ft (approximation, not a POH value)')
    expect(present(0, 35).conditions?.densityAltitude).toContain('2,376 ft')
  })
  it('raises a persistent, non-dismissible WARN-PF-003 from 5000 ft density altitude', () => {
    const note = present(3000, 35).notifications.find(n => n.id === 'WARN-PF-003')
    expect(note).toMatchObject({ severity: 'WARNING', persistent: true, dismissible: false, context: 'Performance.DensityAltitude' })
    expect(note?.message).toContain('High density altitude')
  })
  it('stays silent below the threshold and recomputes with new conditions', () => {
    expect(present(1000, 15).notifications.some(n => n.id === 'WARN-PF-003')).toBe(false)
    expect(present(1000, 50).notifications.some(n => n.id === 'WARN-PF-003')).toBe(true)
  })
})
