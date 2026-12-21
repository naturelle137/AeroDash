import { describe, expect, it } from 'vitest'
import { decisionView, type DecisionViewInput } from '@/core/logic/decision-view'
import { describeDecisionBlocks, type DecisionUnits } from './decision-view-format'

const ENVELOPE = [
  { armOrMoment: 0.8, mass: 500 }, { armOrMoment: 0.8, mass: 700 }, { armOrMoment: 1.0, mass: 1000 },
  { armOrMoment: 1.2, mass: 1000 }, { armOrMoment: 1.2, mass: 500 },
]
const ok = <T extends object>(value: T) => ({ status: 'ok' as const, ...value })
const units: DecisionUnits = { mass: 'kg', arm: 'm', runwayDistance: 'm', fuel: { unit: 'kg' } }

function build(over: { takeoffKg?: number; usableKg?: number; requiredKg?: number; landingDistance?: number; lda?: number } = {}): DecisionViewInput {
  return {
    load: {
      takeoff: ok({ point: { massKg: over.takeoffKg ?? 900, armM: 1.0, momentKgM: over.takeoffKg ?? 900 } }),
      landing: ok({ point: { massKg: 850, armM: 1.0, momentKgM: 850 } }),
      mtomKg: 1000, mlmKg: null, envelope: ENVELOPE, graphType: 'arm', burnPathInside: ok({ inside: true }),
    },
    fuel: { usable: ok({ usableKg: over.usableKg ?? 80 }), required: ok({ requiredKg: over.requiredKg ?? 60, reserveMinutes: 45 }) },
    runways: [{
      id: 'runway', title: 'Runway', caption: [],
      takeoffRoll: ok({ distanceM: 300 }), takeoffDistance: ok({ distanceM: 480 }),
      landingDistance: ok({ distanceM: over.landingDistance ?? 450 }), landingRoll: ok({ distanceM: 250 }),
      tora: ok({ distanceM: 600 }), toda: null, lda: ok({ distanceM: over.lda ?? 500 }),
    }],
  }
}
const describe_ = (input: DecisionViewInput, u: DecisionUnits = units) => describeDecisionBlocks(decisionView(input).blocks, u)
const row = (blocks: ReturnType<typeof describe_>, block: string, id: string) => blocks.find((b) => b.id === block)!.rows.find((r) => r.id === id)!

describe('decision view display text', () => {
  it('shows value, limit and difference for a passing mass row', () => {
    expect(row(describe_(build()), 'load', 'tom')).toMatchObject({ state: 'ok', value: '900.0 kg', limit: 'MTOM 1,000.0 kg', difference: '100.0 kg to spare' })
  })
  it('states a failing mass by its exceedance, in text and not only colour', () => {
    expect(row(describe_(build({ takeoffKg: 1058 })), 'load', 'tom')).toMatchObject({ state: 'failing', difference: 'exceeds by 58.0 kg' })
  })
  it('rounds a shortfall away from zero and never shows it as zero', () => {
    const blocks = describe_(build({ landingDistance: 500.2 }))
    expect(row(blocks, 'runway', 'ld')).toMatchObject({ state: 'failing', value: '501 m', limit: 'LDA 500 m', difference: 'exceeds by 1 m' })
    const tiny = describe_(build({ landingDistance: 500.0001 }))
    expect(row(tiny, 'runway', 'ld')).toMatchObject({ state: 'failing', difference: 'exceeds by 1 m' })
  })
  it('rounds the available distance down and the margin down', () => {
    const blocks = describe_(build({ lda: 500.9 }))
    expect(row(blocks, 'runway', 'ld')).toMatchObject({ limit: 'LDA 500 m', difference: '50 m to spare' })
  })
  it('names an exact match as at the limit without failing it', () => {
    expect(row(describe_(build({ landingDistance: 500 })), 'runway', 'ld')).toMatchObject({ state: 'ok', difference: 'at the limit' })
  })
  it('shows the CG with the forward and aft limit at its mass', () => {
    expect(row(describe_(build()), 'load', 'cg-takeoff')).toMatchObject({
      label: 'CG at takeoff, 900.0 kg', state: 'ok', value: '1.000 m', limit: 'fwd 0.934 m – aft 1.200 m',
    })
  })
  it('states the burn path as a statement', () => {
    expect(row(describe_(build()), 'load', 'burn-path')).toMatchObject({ state: 'statement-ok', text: 'stays inside the envelope' })
  })
  it('shows fuel in litres as entered, surplus rounded down and shortfall rounded up', () => {
    const litres: DecisionUnits = { ...units, fuel: { unit: 'L', densityKgPerL: 0.72 } }
    expect(row(describe_(build({ usableKg: 72, requiredKg: 36 }), litres), 'fuel', 'fuel')).toMatchObject({ state: 'ok', value: '100.0 L', limit: 'trip + reserve 50.0 L', difference: '50.0 L to spare' })
    expect(row(describe_(build({ usableKg: 36, requiredKg: 40.32 }), litres), 'fuel', 'fuel')).toMatchObject({ state: 'failing', difference: 'short by 6.0 L' })
  })
  it('shows fuel in US gallons as entered', () => {
    const gallons: DecisionUnits = { ...units, fuel: { unit: 'USG', densityKgPerL: 0.72 } }
    const text = row(describe_(build({ usableKg: 20, requiredKg: 25 }), gallons), 'fuel', 'fuel')
    expect(text).toMatchObject({ state: 'failing' })
    expect((text as { difference: string }).difference).toMatch(/^short by [\d.]+ US gal$/)
  })
  it('falls back to kilograms without a volume entry', () => {
    expect(row(describe_(build({ usableKg: 54, requiredKg: 60 })), 'fuel', 'fuel')).toMatchObject({ value: '54.0 kg', difference: 'short by 6.0 kg' })
  })
  it('adds feet next to metres when the runway preference is feet', () => {
    const ft: DecisionUnits = { ...units, runwayDistance: 'ft' }
    expect(row(describe_(build(), ft), 'runway', 'tor')).toMatchObject({ value: '300 m (985 ft)' })
  })
  it('reads missing with the input and a link target', () => {
    const input = build()
    const blocks = describe_({ ...input, load: { ...input.load, landing: { status: 'missing', input: { label: 'trip fuel', anchor: 'fe-trip' } } } })
    expect(row(blocks, 'load', 'landing-mass')).toMatchObject({ state: 'missing', text: 'missing: trip fuel', input: { anchor: 'fe-trip' } })
  })
})
