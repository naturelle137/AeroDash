import { afterEach, describe, expect, it } from 'vitest'
import { useLocale } from '@/shared/i18n/locale'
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

describe('decision view fuel with an alternate', () => {
  const withAlternate = (usableKg: number): DecisionViewInput => ({
    ...build(),
    fuel: {
      usable: ok({ usableKg }), required: ok({ requiredKg: 76, reserveMinutes: 30, tripKg: 40, reserveKg: 36 }), alternate: ok({ alternateKg: 12, minutes: 20 }),
    },
  })
  it('reads usable against trip + alternate + reserve with the surplus', () => {
    expect(row(describe_(withAlternate(129)), 'fuel', 'fuel')).toMatchObject({
      state: 'ok', value: '129.0 kg', limit: 'trip 40.0 kg + alternate 12.0 kg + reserve 36.0 kg = 88.0 kg', difference: '41.0 kg spare',
    })
  })
  it('stands out as short by the shortfall', () => {
    expect(row(describe_(withAlternate(80)), 'fuel', 'fuel')).toMatchObject({ state: 'failing', difference: 'short by 8.0 kg' })
  })
  it('shows the addends in the entered volume unit', () => {
    const blocks = describe_(withAlternate(129), { ...units, fuel: { unit: 'L', densityKgPerL: 0.72 } })
    expect(row(blocks, 'fuel', 'fuel')).toMatchObject({ limit: expect.stringMatching(/^trip .* L \+ alternate .* L \+ reserve .* L [=≈] .* L$/) })
  })
  it('marks the displayed sum approximate when separately rounded addends do not add to the total', () => {
    const input: DecisionViewInput = { ...withAlternate(10), fuel: { usable: ok({ usableKg: 10 }), required: ok({ requiredKg: 0.04, reserveMinutes: 1, tripKg: 0.02, reserveKg: 0.02 }), alternate: ok({ alternateKg: 0.02, minutes: 1 }) } }
    expect(row(describe_(input), 'fuel', 'fuel')).toMatchObject({ limit: 'trip 0.1 kg + alternate 0.1 kg + reserve 0.1 kg ≈ 0.1 kg' })
  })
})

describe('decision view fuel row in both languages', () => {
  afterEach(() => { useLocale().setLocale('en') })
  const flight = (usableKg: number): DecisionViewInput => ({
    ...build(),
    fuel: { usable: ok({ usableKg }), required: ok({ requiredKg: 50.4, reserveMinutes: 30, tripKg: 28.8, reserveKg: 21.6 }), alternate: ok({ alternateKg: 7.2, minutes: 20 }) },
  })
  const litres: DecisionUnits['fuel'] = { unit: 'L', densityKgPerL: 0.72 }
  const gallons: DecisionUnits['fuel'] = { unit: 'USG', densityKgPerL: 0.72 }
  it.each([
    ['en', litres, '129.0 L', 'trip 40.0 L + alternate 10.0 L + reserve 30.0 L = 80.0 L', '49.0 L spare'],
    ['de', litres, '129,0 L', 'Strecke 40,0 L + Ausweichflugplatz 10,0 L + Reserve 30,0 L = 80,0 L', '49,0 L übrig'],
    ['en', gallons, '34.0 US gal', 'trip 10.6 US gal + alternate 2.7 US gal + reserve 8.0 US gal ≈ 21.2 US gal', '12.9 US gal spare'],
    ['de', gallons, '34,0 US gal', 'Strecke 10,6 US gal + Ausweichflugplatz 2,7 US gal + Reserve 8,0 US gal ≈ 21,2 US gal', '12,9 US gal übrig'],
    ['en', { unit: 'kg' } as const, '92.8 kg', 'trip 28.8 kg + alternate 7.2 kg + reserve 21.6 kg = 57.6 kg', '35.2 kg spare'],
    ['de', { unit: 'kg' } as const, '92,8 kg', 'Strecke 28,8 kg + Ausweichflugplatz 7,2 kg + Reserve 21,6 kg = 57,6 kg', '35,2 kg übrig'],
  ] as const)('writes %s fuel numbers in its own style', (locale, fuel, value, limit, difference) => {
    useLocale().setLocale(locale)
    expect(row(describe_(flight(92.88), { ...units, fuel }), 'fuel', 'fuel')).toMatchObject({ value, limit, difference })
  })
  it('adds up German addends above a thousand kilograms without reading the separators as decimals', () => {
    useLocale().setLocale('de')
    const input: DecisionViewInput = { ...build(), fuel: { usable: ok({ usableKg: 2000 }), required: ok({ requiredKg: 1000.4, reserveMinutes: 30, tripKg: 1000.2, reserveKg: 0.2 }), alternate: ok({ alternateKg: 0.1, minutes: 1 }) } }
    expect(row(describe_(input), 'fuel', 'fuel')).toMatchObject({ limit: 'Strecke 1.000,2 kg + Ausweichflugplatz 0,1 kg + Reserve 0,2 kg = 1.000,5 kg' })
  })
})

describe('decision view display text', () => {
  it('shows value, limit and difference for a passing mass row', () => {
    expect(row(describe_(build()), 'load', 'tom')).toMatchObject({ state: 'ok', value: '900.0 kg', limit: 'MTOM 1,000.0 kg', difference: '100.0 kg spare' })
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
    expect(row(blocks, 'runway', 'ld')).toMatchObject({ limit: 'LDA 500 m', difference: '50 m spare' })
  })
  it('names an exact match as at the limit without failing it', () => {
    expect(row(describe_(build({ landingDistance: 500 })), 'runway', 'ld')).toMatchObject({ state: 'ok', difference: 'at the limit' })
  })
  it('shows the CG with the forward and aft limit at its mass', () => {
    expect(row(describe_(build()), 'load', 'cg-takeoff')).toMatchObject({
      label: 'CG at takeoff', state: 'ok', value: '1.000 m', limit: 'fwd 0.934 m – aft 1.200 m',
    })
  })
  it('states the burn path as a statement', () => {
    expect(row(describe_(build()), 'load', 'burn-path')).toMatchObject({ state: 'statement-ok', text: 'stays inside the envelope' })
  })
  it('shows fuel in litres as entered, surplus rounded down and shortfall rounded up', () => {
    const litres: DecisionUnits = { ...units, fuel: { unit: 'L', densityKgPerL: 0.72 } }
    expect(row(describe_(build({ usableKg: 72, requiredKg: 36 }), litres), 'fuel', 'fuel')).toMatchObject({ state: 'ok', value: '100.0 L', limit: 'trip + reserve 50.0 L', difference: '50.0 L spare' })
    expect(row(describe_(build({ usableKg: 36, requiredKg: 40.32 }), litres), 'fuel', 'fuel')).toMatchObject({ state: 'failing', difference: 'short by 6.0 L' })
  })
  it('shows fuel in US gallons as entered', () => {
    const gallons: DecisionUnits = { ...units, fuel: { unit: 'USG', densityKgPerL: 0.72 } }
    const text = row(describe_(build({ usableKg: 20, requiredKg: 25 }), gallons), 'fuel', 'fuel')
    expect(text).toMatchObject({ state: 'failing' })
    expect((text as { difference: string }).difference).toMatch(/^short by [\d.]+ US gal$/)
  })
  it('shows fuel entered in pounds', () => {
    const pounds: DecisionUnits = { ...units, fuel: { unit: 'lb' } }
    expect(row(describe_(build({ usableKg: 45.359237, requiredKg: 22.6796185 }), pounds), 'fuel', 'fuel')).toMatchObject({ value: '100.0 lb', limit: 'trip + reserve 50.0 lb', difference: '50.0 lb spare' })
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

describe('obstacle rows', () => {
  const run = (obstacle: object, u: DecisionUnits = units) => {
    const base = build()
    const input = { ...base, runways: [{ ...base.runways[0]!, obstacles: [{ id: 'trees', description: 'Trees', basis: 'TODA', pastEndM: 300.9, obstacleHeightM: 14.2, ...obstacle } as never] }] }
    return row(describe_(input, u), 'runway', 'obstacle-trees')
  }
  const est = (aircraftHeightM: number, marginM: number, above: boolean) => ({ estimate: ok({ outcome: { kind: 'estimated', aircraftHeightM, marginM, above } }) })

  it('reads the estimate beside the obstacle with its margin, rounding the aircraft down and the obstacle up', () => {
    expect(run(est(41.9, 26.7, true))).toEqual({
      id: 'obstacle-trees', label: 'Trees 15 m, TODA +300 m', state: 'statement-ok',
      text: 'aircraft ≈ 41 m (ESTIMATED), +26 m',
    })
  })

  it('stands out in text and state when the estimate is not above the obstacle', () => {
    expect(run(est(12.5, -1.7, false))).toMatchObject({ state: 'statement-failing', text: 'aircraft ≈ 12 m (ESTIMATED), −2 m: not above' })
    expect(run(est(14.2, 0, false))).toMatchObject({ state: 'statement-failing' })
  })

  it('says an obstacle inside the TOD has no estimate', () => {
    expect(run({ estimate: ok({ outcome: { kind: 'within-tod' } }) })).toMatchObject({ state: 'statement-failing', text: 'inside the takeoff distance to 50 ft: no height estimate' })
  })

  it('names the missing climb table with the profile link', () => {
    const input = { label: 'POH climb table (aircraft profile)', anchor: 'fleet', to: '/fleet/abc/edit' }
    expect(run({ estimate: { status: 'missing', input } })).toMatchObject({ state: 'missing', input, text: 'missing: POH climb table (aircraft profile)', label: 'Trees 15 m, TODA +300 m' })
  })

  it('adds feet to the heights and the distance when the pilot works in feet', () => {
    const r = run(est(41.9, 26.7, true), { ...units, runwayDistance: 'ft' })
    expect(r).toMatchObject({ label: 'Trees 15 m (47 ft), TODA +300 m (987 ft)', text: 'aircraft ≈ 41 m (137 ft) (ESTIMATED), +26 m (87 ft)' })
  })
})

describe('estimated runway answers', () => {
  it('marks each affected answer without marking an unrelated distance', async () => {
    const { markEstimatedRunwayRows } = await import('./decision-view-format')
    const corrected = [{ operation: 'landing', status: 'applied', rows: [
      { factored: '100 m ESTIMATED (lower-axis table boundary)' },
      { factored: '200 m' },
    ] }] as unknown as Parameters<typeof markEstimatedRunwayRows>[1]
    const blocks = markEstimatedRunwayRows(describe_(build()), corrected)
    expect(row(blocks, 'runway', 'lr')).toMatchObject({ value: '250 m ESTIMATED (lower-axis table boundary)' })
    expect(row(blocks, 'runway', 'ld')).toMatchObject({ value: '450 m' })
  })
  it('marks the alternate landing from its own corrected distances', async () => {
    const { markEstimatedRunwayRows } = await import('./decision-view-format')
    const blocks = [{ id: 'alternate-landing', title: 'a', caption: [], rows: [
      { id: 'ld', label: 'LD', state: 'ok', value: '300 m', limit: '', difference: '' },
      { id: 'lr', label: 'LR', state: 'ok', value: '150 m', limit: '', difference: '' },
    ] }] as unknown as Parameters<typeof markEstimatedRunwayRows>[0]
    const alternate = { operation: 'landing', status: 'applied', rows: [{ factored: '150 m' }, { factored: '300 m ESTIMATED (CAA SSL 07)' }] } as unknown as Parameters<typeof markEstimatedRunwayRows>[1][number]
    const marked = markEstimatedRunwayRows(blocks, [], { 'alternate-landing': alternate })
    expect(marked[0]!.rows.map((r) => (r as { value: string }).value)).toEqual(['300 m ESTIMATED (CAA SSL 07)', '150 m'])
  })
})

describe('decision view exceeded station limit and zero fuel mass', () => {
  afterEach(() => { useLocale().setLocale('en') })
  const input = (): DecisionViewInput => {
    const base = build()
    return { ...base, load: { ...base.load, zeroFuel: { massKg: 812.25, mzfmKg: 800 }, stations: [{ index: 2, name: 'Baggage', value: 60, limit: 54, unit: 'kg' }] } }
  }
  it.each([
    ['en', 'Zero fuel mass', 'MZFM 800.0 kg', 'exceeds by 12.3 kg', 'max. 54.0 kg', 'exceeds by 6.0 kg'],
    ['de', 'Masse ohne Kraftstoff', 'MZFM 800,0 kg', 'überschritten um 12,3 kg', 'max. 54,0 kg', 'überschritten um 6,0 kg'],
  ] as const)('names value and limit in %s', (locale, label, mzfm, mzfmBy, stationLimit, stationBy) => {
    useLocale().setLocale(locale)
    const blocks = describe_(input())
    expect(row(blocks, 'load', 'mzfm')).toMatchObject({ state: 'failing', label, limit: mzfm, difference: mzfmBy })
    expect(row(blocks, 'load', 'station-limit-2')).toMatchObject({ state: 'failing', label: 'Baggage', limit: stationLimit, difference: stationBy })
  })
})
