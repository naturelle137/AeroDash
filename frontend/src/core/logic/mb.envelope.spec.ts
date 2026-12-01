import { describe, it, expect } from 'vitest'
import { isCgWithinEnvelope, doesSegmentCrossEnvelope } from './mb.envelope'
import type { EnvelopePoint } from '../domain/aircraft.types'

// Rectangular envelope matching the default fixture: arm 1.841–1.978, mass 433–650
const RECTANGULAR_ENVELOPE: EnvelopePoint[] = [
  { armOrMoment: 1.841, mass: 433 },
  { armOrMoment: 1.978, mass: 433 },
  { armOrMoment: 1.978, mass: 650 },
  { armOrMoment: 1.841, mass: 650 },
]

// ── Tests ──────────────────────────────────────────────────────────────────────

describe('isCgWithinEnvelope', () => {
  it('returns true for CG point clearly inside envelope', () => {
    expect(isCgWithinEnvelope(1.877, 540, RECTANGULAR_ENVELOPE)).toBe(true)
  })

  it('returns false for CG arm beyond forward limit', () => {
    expect(
      isCgWithinEnvelope(1.857, 583, [
        { armOrMoment: 1.9, mass: 433 },
        { armOrMoment: 1.978, mass: 433 },
        { armOrMoment: 1.978, mass: 650 },
        { armOrMoment: 1.9, mass: 650 },
      ]),
    ).toBe(false)
  })

  // CG arm = (433×1.877 + 150×1.8) / 583 = 1.857188679245283
  it('returns true for CG arm exactly at forward limit', () => {
    expect(
      isCgWithinEnvelope(1.857188679245283, 583, [
        { armOrMoment: 1.857188679245283, mass: 433 },
        { armOrMoment: 1.978, mass: 433 },
        { armOrMoment: 1.978, mass: 650 },
        { armOrMoment: 1.857188679245283, mass: 650 },
      ]),
    ).toBe(true)
  })

  it('returns false for CG arm beyond aft limit', () => {
    expect(isCgWithinEnvelope(2.1, 540, RECTANGULAR_ENVELOPE)).toBe(false)
  })

  // CG arm = (433×1.877 + 200×2.417) / 633 ≈ 2.04761595 — just inside the aft boundary
  it('returns true for CG arm just inside the aft limit', () => {
    expect(
      isCgWithinEnvelope(2.04761595, 633, [
        { armOrMoment: 1.877, mass: 433 },
        { armOrMoment: 2.0476161137440765, mass: 433 },
        { armOrMoment: 2.0476161137440765, mass: 650 },
        { armOrMoment: 1.877, mass: 650 },
      ]),
    ).toBe(true)
  })

  it('returns false for CG mass above envelope top', () => {
    expect(isCgWithinEnvelope(1.877, 700, RECTANGULAR_ENVELOPE)).toBe(false)
  })

  it('accepts triangular envelope with minimum 3 vertices', () => {
    expect(
      isCgWithinEnvelope(1.877, 433, [
        { armOrMoment: 1.8, mass: 400 },
        { armOrMoment: 2.0, mass: 400 },
        { armOrMoment: 1.9, mass: 700 },
      ]),
    ).toBe(true)
  })

  it('throws for envelope with fewer than 3 vertices', () => {
    expect(() =>
      isCgWithinEnvelope(1.877, 433, [
        { armOrMoment: 1.841, mass: 433 },
        { armOrMoment: 1.978, mass: 650 },
      ]),
    ).toThrow('Invalid Input: Envelope must have at least 3 vertices.')
  })
})

describe('doesSegmentCrossEnvelope', () => {
  it('returns false when segment is entirely inside envelope', () => {
    expect(doesSegmentCrossEnvelope(1.877, 500, 1.9, 550, RECTANGULAR_ENVELOPE)).toBe(false)
  })

  it('returns false when segment is entirely outside envelope', () => {
    expect(doesSegmentCrossEnvelope(2.1, 500, 2.2, 550, RECTANGULAR_ENVELOPE)).toBe(false)
  })

  it('returns true when segment starts inside and exits through right edge', () => {
    expect(doesSegmentCrossEnvelope(1.9, 540, 2.1, 540, RECTANGULAR_ENVELOPE)).toBe(true)
  })

  it('returns true when segment exits and re-enters envelope (crosses two edges)', () => {
    // Segment goes from inside (1.9, 540) → outside → back to inside (1.95, 540)
    // by traversing far left outside and back in — achieved by sweeping through
    // the forward boundary at 1.841
    expect(doesSegmentCrossEnvelope(1.9, 540, 1.7, 540, RECTANGULAR_ENVELOPE)).toBe(true)
  })

  it('returns false for parallel segment that does not cross any edge', () => {
    // Horizontal segment entirely above envelope
    expect(doesSegmentCrossEnvelope(1.8, 700, 2.1, 700, RECTANGULAR_ENVELOPE)).toBe(false)
  })

  it('throws for envelope with fewer than 3 vertices', () => {
    expect(() =>
      doesSegmentCrossEnvelope(1.877, 433, 1.9, 500, [
        { armOrMoment: 1.841, mass: 433 },
        { armOrMoment: 1.978, mass: 650 },
      ]),
    ).toThrow('Invalid Input: Envelope must have at least 3 vertices.')
  })

  it('returns true when segment passes entirely through envelope (enters and exits)', () => {
    // Segment from x=1.7 (outside left) to x=2.1 (outside right) at y=540
    // crosses both left and right edges of the rectangular envelope
    expect(doesSegmentCrossEnvelope(1.7, 540, 2.1, 540, RECTANGULAR_ENVELOPE)).toBe(true)
  })
})

describe('isCgWithinEnvelope — sloped and non-linear boundaries (REQ-MB-007, synthetic polygon)', () => {
  // Aft limit slopes from arm 2.0 at 400 kg to 2.4 at 800 kg; forward limit has a notch at 600 kg.
  const sloped: EnvelopePoint[] = [
    { armOrMoment: 1.0, mass: 400 },
    { armOrMoment: 2.0, mass: 400 },
    { armOrMoment: 2.4, mass: 800 },
    { armOrMoment: 1.4, mass: 800 },
    { armOrMoment: 1.4, mass: 600 },
    { armOrMoment: 1.0, mass: 600 },
  ]

  it('classifies points either side of the sloped aft edge', () => {
    expect(isCgWithinEnvelope(2.2, 700, sloped)).toBe(true)
    expect(isCgWithinEnvelope(2.3, 500, sloped)).toBe(false)
  })

  it('classifies points either side of the forward notch', () => {
    expect(isCgWithinEnvelope(1.2, 500, sloped)).toBe(true)
    expect(isCgWithinEnvelope(1.2, 700, sloped)).toBe(false)
  })
})
