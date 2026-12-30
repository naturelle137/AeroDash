import { describe, expect, it } from 'vitest'
import { buildDecisionViewInput, runwayDraftMissing, type DecisionContext, type FuelContext, type RunwayContext } from './decision-view-input'
import type { MissingInput } from '@/core/logic/decision-view'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import type { CorrectedOperationPresentation } from '@/modules/performance/services/corrected-distances'
import type { MathCoreResult } from '@/core/domain/mass-balance.math-types'
import { decisionView } from '@/core/logic/decision-view'
import { checkRampMass } from '@/core/logic/taxi-fuel'

const ENVELOPE = [
  { armOrMoment: 0.8, mass: 500 }, { armOrMoment: 0.8, mass: 1000 }, { armOrMoment: 1.2, mass: 1000 }, { armOrMoment: 1.2, mass: 500 },
]
const point = { arm: 1, mass: 900, moment: 900 }
const result = (violations: MathCoreResult['violations'] = []): MathCoreResult => ({
  zeroFuelCenterOfGravityPoint: { arm: 1, mass: 800, moment: 800 }, takeoffCenterOfGravityPoint: point, landingCenterOfGravityPoint: { arm: 1, mass: 800, moment: 800 },
  migrationPath: [], violations, success: true,
})
const ready = (massKg: number) => ({ status: 'ready' as const, massKg, origin: 'x' })
const applied = (operation: 'takeoff' | 'landing', partial = false, over: Record<string, unknown> = {}): CorrectedOperationPresentation => ({
  operation, title: operation, status: 'applied', source: 's', partial, pilotEntered: false, withheld: null, finalM: { groundRoll: 300, distanceOver50ft: 480 }, rows: [], notes: [],
  safetyFactor: '1.25 (x)', safetyFactorWarning: null, comparison: { status: 'sufficient', availableLabel: 'TORA', required: '', available: '', margin: '', summary: '', difference: '', uncredited: [] },
  ...over,
} as CorrectedOperationPresentation)
const fuel = (over: Partial<FuelContext> = {}): FuelContext => ({
  usableKg: 80, method: 'duration', requiredKg: 60, reserveMinutes: 30, reserve: 'ok', extra: 'none',
  entries: { directTrip: '', consumption: '20', trip: '60', reserve: '30' }, arrivalOk: true, arrivalCgReason: null, ...over,
})
const runway = (over: Partial<RunwayContext> = {}): RunwayContext => ({
  id: 'runway', title: 'Runway', caption: [], saved: true, availableM: { tora: 600, lda: 500 },
  corrected: [applied('takeoff'), applied('landing')],
  entries: { pressureAltitudeReady: true, temperature: '15', headwind: { takeoff: '0', landing: '0' }, slope: { takeoff: '0', landing: '0' } },
  masses: { takeoff: ready(900), landing: ready(850) }, ...over,
})
const context = (over: Partial<DecisionContext> = {}): DecisionContext => ({
  hasAircraft: true, electric: false, result: result(), takeoffSource: ready(900), landingSource: ready(850),
  tripArrival: { massKg: 850, armM: 1, momentKgM: 850 }, arrivalMissing: { label: 'trip duration', anchor: 'fe-trip' },
  limits: { mtomKg: 1000, mlmKg: null }, envelope: ENVELOPE, graphType: 'arm', fuel: fuel(), runways: [runway()], stationAnchor: 'station-0', ...over,
})

describe('buildDecisionViewInput taxi fuel (REQ-FE-064, REQ-MB-039)', () => {
  const taxiBlocker = { label: 'burn sequence', anchor: 'fe-sequence' }
  const blocked = context({ result: null, takeoffSource: { status: 'unavailable', reason: 'x' }, landingSource: { status: 'unavailable', reason: 'x' }, taxiBlocker, ramp: { massKg: 1003, limitKg: 1000, basis: 'mtom' } })

  it('names the input that keeps the taxi fuel in the tanks on every takeoff value, and keeps the mass before taxi', () => {
    const view = buildDecisionViewInput({ ...blocked, runways: [runway({ corrected: [], masses: { takeoff: blocked.takeoffSource, landing: blocked.landingSource } })] })
    for (const answer of [view.load.takeoff, view.load.landing, view.runways[0]!.takeoffRoll]) expect(answer).toMatchObject({ status: 'missing', input: taxiBlocker })
    expect(view.load.ramp).toMatchObject({ massKg: 1003 })
  })

  it.each([
    ['invalid entry, no ramp mass', 'taxi fuel', null, 1000, 'mtom'],
    ['invalid entry, ramp mass', 'taxi fuel', 1050, 1000, 'mtom'],
    ['more than usable, no ramp mass', 'taxi fuel', null, 1000, 'mtom'],
    ['more than usable, ramp mass exceeded', 'taxi fuel', 1002, 1002, 'ramp'],
  ] as const)('keeps a failing Load pair without a takeoff mass: %s', (_name, label, maxRampMassKg, limit, basis) => {
    const ramp = checkRampMass({ loadedMassKg: 1003, taxiFuelKg: 0, maxRampMassKg, maxTakeoffMassKg: 1000, takeoffMassUnknown: true })
    expect(ramp).toMatchObject({ basis })
    const view = decisionView(buildDecisionViewInput({ ...blocked, taxiBlocker: { label, anchor: 'fe-taxi' }, ramp }))
    const rows = view.blocks[0]!.rows
    expect(rows.find((row) => row.id === 'ramp-mass')).toMatchObject({ kind: 'pair', value: 1003, limit, failing: true })
    expect(rows.find((row) => row.id === 'tom')).toMatchObject({ kind: 'missing', input: { label } })
  })

  it('names an unusable taxi entry as the input the fuel need lacks', () => {
    const view = buildDecisionViewInput(context({ fuel: fuel({ requiredKg: null, taxi: 'invalid' }) }))
    expect(view.fuel!.required).toMatchObject({ status: 'missing', input: { label: 'taxi fuel', anchor: 'fe-taxi' } })
  })
})

describe('buildDecisionViewInput alternate fuel', () => {
  it('does not omit an alternate whose saved runway disappeared', () => {
    expect(alt({ alternate: { kg: 12, minutes: 36, entry: '36', missingRunway: true } }).alternate).toMatchObject({ status: 'missing', input: { label: 'alternate runway', anchor: 'flight-alternate' } })
  })
  const alt = (over: Partial<FuelContext>) => buildDecisionViewInput(context({ fuel: fuel({ tripKg: 40, reserveKg: 20, ...over }) })).fuel!
  it('has no alternate answer without a planned alternate', () => {
    expect(alt({ alternate: null }).alternate).toBeNull()
    expect(alt({}).alternate ?? null).toBeNull()
  })
  it('passes the alternate fuel and time and the addends of the requirement', () => {
    const fuelInput = alt({ alternate: { kg: 12, minutes: 36, entry: '36' } })
    expect(fuelInput.alternate).toMatchObject({ status: 'ok', alternateKg: 12, minutes: 36 })
    expect(fuelInput.required).toMatchObject({ tripKg: 40, reserveKg: 20 })
  })
  it('names the time to alternate when it is empty or rejected', () => {
    expect(alt({ alternate: { kg: null, minutes: null, entry: '' } }).alternate).toMatchObject({ status: 'missing', input: { label: 'time to alternate', anchor: 'fe-alternate-time' } })
  })
  it('names the alternate fuel for a direct trip-fuel entry', () => {
    expect(alt({ method: 'direct', alternate: { kg: null, minutes: null, entry: '' } }).alternate).toMatchObject({ status: 'missing', input: { label: 'alternate fuel', anchor: 'fe-alternate-fuel' } })
  })
})

describe('buildDecisionViewInput', () => {
  it('uses the trip arrival as the landing point, never the tanks-empty point', () => {
    const { load } = buildDecisionViewInput(context())
    expect(load.landing).toMatchObject({ status: 'ok', point: { massKg: 850 } })
  })
  it('names the trip input when there is no arrival', () => {
    const { load } = buildDecisionViewInput(context({ tripArrival: null }))
    expect(load.landing).toEqual({ status: 'missing', input: { label: 'trip duration', anchor: 'fe-trip' } })
    expect(load.takeoff.status).toBe('ok')
  })
  it('keeps the takeoff mass for an electric aircraft, without burn path or fuel block', () => {
    const input = buildDecisionViewInput(context({ electric: true, tripArrival: null }))
    expect(input.load.landing).toEqual(input.load.takeoff)
    expect(input.load.burnPathInside).toBeNull()
    expect(input.fuel).toBeNull()
  })
  it('passes the profile MLM through and never invents one', () => {
    expect(buildDecisionViewInput(context()).load.mlmKg).toBeNull()
    expect(buildDecisionViewInput(context({ limits: { mtomKg: 1000, mlmKg: 850 } })).load.mlmKg).toBe(850)
  })
  it('reports the burn path from the migration violation and withholds it when takeoff is outside', () => {
    expect(buildDecisionViewInput(context()).load.burnPathInside).toEqual({ status: 'ok', inside: true })
    expect(buildDecisionViewInput(context({ result: result([{ type: 'CG_MIGRATION_EXCEEDED' }]) })).load.burnPathInside).toEqual({ status: 'ok', inside: false })
    const outside = { ...point, arm: 0.5, moment: 450 }
    const out = buildDecisionViewInput(context({ result: { ...result(), takeoffCenterOfGravityPoint: outside } }))
    expect(out.load.burnPathInside).toMatchObject({ status: 'missing', input: { label: 'takeoff inside the envelope' } })
  })
  it('names the missing loading when the takeoff mass is unavailable', () => {
    const input = buildDecisionViewInput(context({ takeoffSource: { status: 'unavailable', reason: 'r' } }))
    expect(input.load.takeoff).toMatchObject({ status: 'missing', input: { label: 'loading', anchor: 'station-0' } })
  })
  it('requires explicit fuel entries one at a time, in entry order', () => {
    const missing = (entries: Partial<FuelContext['entries']>) => buildDecisionViewInput(context({ fuel: fuel({ requiredKg: null, entries: { ...fuel().entries, ...entries } }) })).fuel!.required
    expect(missing({ consumption: '' })).toMatchObject({ input: { label: 'average consumption', anchor: 'fe-consumption' } })
    expect(missing({ trip: ' ' })).toMatchObject({ input: { label: 'trip duration', anchor: 'fe-trip' } })
    expect(missing({ reserve: '' })).toMatchObject({ input: { label: 'reserve', anchor: 'fe-reserve' } })
    expect(buildDecisionViewInput(context({ fuel: fuel({ requiredKg: null, method: '' }) })).fuel!.required).toMatchObject({ input: { anchor: 'fe-method' } })
  })
  it('asks a direct plan for its reserve, then for the consumption a time needs, then for a usable extra', () => {
    const entries = { directTrip: '29', consumption: '', trip: '', reserve: '' }
    const missing = (over: Partial<FuelContext>) => buildDecisionViewInput(context({ fuel: fuel({ method: 'direct', requiredKg: null, entries, reserve: 'none', ...over }) })).fuel!.required
    expect(missing({})).toMatchObject({ input: { label: 'reserve', anchor: 'fe-reserve' } })
    const timed = { entries: { ...entries, reserve: '45' }, reserve: 'needs-consumption' as const }
    expect(missing(timed)).toMatchObject({ input: { label: 'average consumption', anchor: 'fe-consumption' } })
    const entered = { entries: { ...entries, reserve: '12' }, reserve: 'ok' as const }
    expect(missing({ ...entered, extra: 'needs-consumption' })).toMatchObject({ input: { label: 'average consumption' } })
    expect(missing({ ...entered, extra: 'invalid' })).toMatchObject({ input: { label: 'extra fuel', anchor: 'fe-extra' } })
  })
  it('takes the four runway distances from the final corrected values', () => {
    const [block] = buildDecisionViewInput(context()).runways
    expect(block).toMatchObject({ takeoffRoll: { distanceM: 300 }, takeoffDistance: { distanceM: 480 }, landingDistance: { distanceM: 480 }, landingRoll: { distanceM: 300 }, toda: null })
  })
  it('passes TODA only when the runway declares it', () => {
    const [block] = buildDecisionViewInput(context({ runways: [runway({ availableM: { tora: 600, lda: 500, toda: 650 } })] })).runways
    expect(block!.toda).toEqual({ distanceM: 650 })
  })
  it.each([
    ['no runway typed', { saved: false, availableM: null, corrected: [] }, 'runway'],
    ['no pressure altitude', { corrected: [], entries: { ...runway().entries, pressureAltitudeReady: false } }, 'pressure altitude'],
    ['no temperature', { corrected: [], entries: { ...runway().entries, temperature: ' ' } }, 'temperature'],
    ['no takeoff wind', { corrected: [], entries: { ...runway().entries, headwind: { takeoff: '', landing: '0' } } }, 'takeoff wind component'],
    ['no takeoff slope', { corrected: [], entries: { ...runway().entries, slope: { takeoff: '', landing: '0' } } }, 'takeoff runway slope'],
  ])('names a single missing input for %s', (_name, over, label) => {
    const [block] = buildDecisionViewInput(context({ runways: [runway(over as Partial<RunwayContext>)] })).runways
    expect(block!.takeoffRoll).toMatchObject({ status: 'missing', input: { label } })
  })
  it('links a runway that is not stored to the first field it still needs', () => {
    const [block] = buildDecisionViewInput(context({ runways: [runway({ saved: false, availableM: null, corrected: [], draftMissing: runwayDraftMissing({ lda: 'Enter LDA', fieldElevation: 'Enter elevation' }) })] })).runways
    expect(block!.takeoffRoll).toMatchObject({ status: 'missing', input: { label: 'LDA', anchor: 'manual-runway-lda' } })
    expect(block!.tora).toMatchObject({ status: 'missing', input: { label: 'LDA', anchor: 'manual-runway-lda' } })
  })
  it('sends an empty runway form to its first field', () => {
    const [block] = buildDecisionViewInput(context({ runways: [runway({ saved: false, availableM: null, corrected: [] })] })).runways
    expect(block!.takeoffRoll).toMatchObject({ input: { label: 'runway', anchor: 'manual-runway-icao' } })
  })
  it('names the landing wind component with its own input id', () => {
    const [block] = buildDecisionViewInput(context({ runways: [runway({ corrected: [], entries: { ...runway().entries, headwind: { takeoff: '0', landing: '' } } })] })).runways
    expect(block!.landingRoll).toMatchObject({ input: { label: 'landing wind component', anchor: 'performance-landing-headwind' } })
  })
  it('sends a missing slope to the saved runway it belongs to', () => {
    const noSlope = { corrected: [], entries: { ...runway().entries, slope: { takeoff: '', landing: '' } } }
    const destination = { runway: { designator: '27' } } as ManualRunwayRecord
    const [own] = buildDecisionViewInput(context({ runways: [runway(noSlope)] })).runways
    const [away] = buildDecisionViewInput(context({ runways: [runway({ ...noSlope, landingRunway: destination })] })).runways
    expect(own!.landingRoll).toMatchObject({ input: { label: 'landing runway slope', anchor: 'manual-runway-slope' } })
    expect((own!.landingRoll as { input: MissingInput }).input.runway).toBeUndefined()
    const departure = { runway: { designator: '09' } } as ManualRunwayRecord
    const [planned] = buildDecisionViewInput(context({ runways: [runway({ ...noSlope, departureRunway: departure, landingRunway: destination })] })).runways
    const [local] = buildDecisionViewInput(context({ runways: [runway({ ...noSlope, departureRunway: departure })] })).runways
    expect(planned!.takeoffRoll).toMatchObject({ input: { runway: departure } })
    expect(planned!.landingRoll).toMatchObject({ input: { runway: destination } })
    expect(local!.landingRoll).toMatchObject({ input: { runway: departure } })
    expect(away!.takeoffRoll).toMatchObject({ input: { anchor: 'manual-runway-slope' } })
    expect((away!.takeoffRoll as { input: MissingInput }).input.runway).toBeUndefined()
    expect(away!.landingRoll).toMatchObject({ input: { anchor: 'manual-runway-slope', runway: destination } })
  })
  const blocks = (takeoff: CorrectedOperationPresentation, extra: Partial<RunwayContext> = {}) =>
    buildDecisionViewInput(context({ runways: [runway({ corrected: [takeoff, applied('landing')], ...extra })] })).runways[0]!
  const comparison = (status: 'sufficient' | 'insufficient' | 'unavailable', uncredited: string[] = []) =>
    ({ status, availableLabel: 'TORA', required: '', available: '', margin: '', summary: '', difference: '', uncredited })
  it('shows the numbers and one note when a headwind is not credited', () => {
    const block = blocks(applied('takeoff', true, { comparison: comparison('sufficient', ['headwind not credited']) }))
    expect(block).toMatchObject({ takeoffRoll: { status: 'ok', distanceM: 300 }, takeoffDistance: { status: 'ok', distanceM: 480 }, caption: ['headwind not credited'] })
  })
  it('shows the numbers for a level runway left uncredited', () => {
    const block = blocks(applied('takeoff', true, { comparison: comparison('sufficient', ['favourable slope not credited']) }))
    expect(block.takeoffRoll.status).toBe('ok')
    expect(block.caption).toEqual(['favourable slope not credited'])
  })
  it('shows pilot-entered corrections and marks them', () => {
    const block = blocks(applied('takeoff', true, { pilotEntered: true }))
    expect(block.takeoffRoll.status).toBe('ok')
    expect(block.caption).toEqual(['includes pilot-entered corrections (unverified)'])
  })
  it('names a blocking tailwind correction as missing at the wind input', () => {
    const block = blocks(applied('takeoff', true, { comparison: comparison('unavailable'), withheld: { rollOnly: false, correction: 'wind', label: 'tailwind correction' } }))
    expect(block.takeoffRoll).toMatchObject({ status: 'missing', input: { label: 'tailwind correction', anchor: 'performance-takeoff-headwind' } })
    expect(block.takeoffDistance.status).toBe('missing')
    expect(block.landingRoll.status).toBe('ok')
  })
  it('links a blocking correction to the aircraft profile when one is active, not to the override', () => {
    for (const [correction, label] of [['wind', 'tailwind correction'], ['slope', 'slope correction'], ['surface', 'surface correction']] as const) {
      const [block] = buildDecisionViewInput(context({ profileId: 'abc', runways: [runway({ corrected: [applied('takeoff', true, { comparison: comparison('unavailable'), withheld: { rollOnly: false, correction, label } }), applied('landing')] })] })).runways
      expect(block!.takeoffRoll).toMatchObject({ status: 'missing', input: { label: `${label} (aircraft profile)`, to: '/fleet/abc/edit?section=poh-corrections' } })
    }
  })
  it('links a withheld ground roll to the aircraft profile corrections', () => {
    const [block] = buildDecisionViewInput(context({ profileId: 'abc', runways: [runway({ corrected: [applied('takeoff', true, { comparison: comparison('unavailable'), withheld: { rollOnly: true, correction: null, label: 'tailwind correction for the ground roll (aircraft profile)' } }), applied('landing')] })] })).runways
    expect(block!.takeoffRoll).toMatchObject({ input: { label: 'tailwind correction for the ground roll (aircraft profile)', to: '/fleet/abc/edit?section=poh-corrections', profileCorrection: true } })
  })
  it('appends the profile suffix once when the withheld ground roll is already worded in German', () => {
    const [block] = buildDecisionViewInput(context({ profileId: 'abc', runways: [runway({ corrected: [applied('takeoff', true, { comparison: comparison('unavailable'), withheld: { rollOnly: true, correction: null, label: 'Korrektur Steigung für die Rollstrecke (Flugzeugprofil)' } }), applied('landing')] })] })).runways
    expect(block!.takeoffRoll).toMatchObject({ input: { label: 'Korrektur Steigung für die Rollstrecke (aircraft profile)', profileCorrection: true } })
  })
  it('names the missing magnetic variation instead of the wind component, and opens the destination runway for the landing', () => {
    const destinationRunway = { id: 'r' } as unknown as import('@/core/logic/manual-runway').ManualRunwayRecord
    const [block] = buildDecisionViewInput(context({ runways: [runway({
      corrected: [], entries: { ...runway().entries, headwind: { takeoff: '', landing: '' } },
      missingVariation: { takeoff: { aerodrome: 'EDXD' }, landing: { aerodrome: 'EDXE', runway: destinationRunway } },
    })] })).runways
    expect(block!.takeoffRoll).toMatchObject({ input: { label: 'magnetic variation of EDXD', anchor: 'manual-runway-variation' } })
    expect(block!.landingRoll).toMatchObject({ input: { label: 'magnetic variation of EDXE', anchor: 'manual-runway-variation', runway: destinationRunway } })
  })
  it('names each group\'s own conditions', () => {
    const [block] = buildDecisionViewInput(context({ runways: [runway({ takeoffConditions: 'EDXA: PA 1,394 ft', landingConditions: 'EDXB: PA 509 ft' })] })).runways
    expect(block).toMatchObject({ takeoffConditions: 'EDXA: PA 1,394 ft', landingConditions: 'EDXB: PA 509 ft' })
  })
  it('withholds only the ground roll for a total-distance rule', () => {
    const block = blocks(applied('takeoff', true, { comparison: comparison('unavailable'), withheld: { rollOnly: true, correction: null, label: 'ground roll correction' } }))
    expect(block.takeoffRoll.status).toBe('missing')
    expect(block.takeoffDistance).toMatchObject({ status: 'ok', distanceM: 480 })
  })
  it('withholds a roll left uncorrected by a penalty even beside an insufficient result, naming the aircraft profile', () => {
    const block = blocks(applied('landing', true, { comparison: comparison('insufficient'), withheld: { rollOnly: true, correction: null, label: 'tailwind correction for the ground roll (aircraft profile)' } }))
    expect(block.landingRoll).toMatchObject({ status: 'missing', input: { label: 'tailwind correction for the ground roll (aircraft profile)', anchor: 'prep-card-aircraft' } })
    expect(block.landingDistance.status).toBe('ok')
  })
  it('keeps an insufficient pair visible although the result is partial', () => {
    const block = blocks(applied('takeoff', true, { comparison: comparison('insufficient'), withheld: { rollOnly: false, correction: 'slope', label: 'slope correction' } }))
    expect(block.takeoffRoll.status).toBe('ok')
    expect(block.takeoffDistance.status).toBe('ok')
  })
  it('compares landing with the destination LDA when the flight lands elsewhere', () => {
    const [block] = buildDecisionViewInput(context({ runways: [runway({ destination: { ldaM: 900 } })] })).runways
    expect(block!.lda).toEqual({ status: 'ok', distanceM: 900 })
    expect(block!.tora).toEqual({ status: 'ok', distanceM: 600 })
  })
  it('names the destination runway LDA when the destination has none', () => {
    const [block] = buildDecisionViewInput(context({ runways: [runway({ destination: { ldaM: null } })] })).runways
    expect(block!.lda).toMatchObject({ status: 'missing', input: { label: 'LDA of the destination runway', anchor: 'flight-destination' } })
  })
  it('names the destination aerodrome while a non-local flight has none', () => {
    const [block] = buildDecisionViewInput(context({ runways: [runway({ corrected: [], destination: { ldaM: null, unset: true } })] })).runways
    expect(block!.lda).toMatchObject({ status: 'missing', input: { label: 'destination aerodrome', anchor: 'flight-destination' } })
    expect(block!.landingRoll).toMatchObject({ status: 'missing', input: { label: 'destination aerodrome', anchor: 'flight-destination' } })
    expect(block!.takeoffRoll.status).toBe('missing')
  })
  it('names the declared distance that is missing', () => {
    const [block] = buildDecisionViewInput(context({ runways: [runway({ availableM: null })] })).runways
    expect(block!.tora).toMatchObject({ status: 'missing' })
    expect(block!.lda).toMatchObject({ status: 'missing' })
  })
})

describe('buildDecisionViewInput alternate landing', () => {
  type Landing = NonNullable<DecisionContext['landings']>[number]
  const alternate = (over: Partial<Landing> = {}): Landing => ({
    id: 'alternate-landing', role: 'alternate', place: 'ALTN 09', ldaM: 400, missing: null, massMissing: false, corrected: applied('landing'), caption: [], ...over,
  })
  const group = (over: Partial<DecisionContext> = {}) => buildDecisionViewInput(context({ landings: [alternate()], ...over })).runways[1]!

  it('adds no group without an alternate', () => {
    expect(buildDecisionViewInput(context()).runways).toHaveLength(1)
    expect(buildDecisionViewInput(context({ landings: [] })).runways).toHaveLength(1)
  })
  it('adds a landing-only group compared with the alternate LDA', () => {
    expect(group()).toMatchObject({
      id: 'alternate-landing', title: 'Alternate · landing: ALTN 09', landingOnly: true,
      landingDistance: { status: 'ok', distanceM: 480 }, landingRoll: { status: 'ok', distanceM: 300 }, lda: { status: 'ok', distanceM: 400 },
    })
  })
  it('keeps the destination landing mass for the MLM row, lighter at the alternate', () => {
    const input = buildDecisionViewInput(context({ limits: { mtomKg: 1000, mlmKg: 850 }, landings: [alternate()] }))
    expect(input.load.landing).toMatchObject({ status: 'ok', point: { massKg: 850 } })
    expect(input.load.mlmKg).toBe(850)
  })
  it('names the alternate input that is missing', () => {
    const missing = { label: 'alternate QNH', anchor: 'weather-alternate-qnh' }
    expect(group({ landings: [alternate({ missing, corrected: null })] })).toMatchObject({ landingRoll: { status: 'missing', input: missing }, landingDistance: { status: 'missing', input: missing } })
  })
  it('names the alternate fuel while only the mass is missing', () => {
    const missing = group({ landings: [alternate({ massMissing: true, corrected: null })] }).landingRoll
    expect(missing).toEqual({ status: 'missing', input: { label: 'alternate fuel', anchor: 'flight-alternate' } })
    const noTime = group({ landings: [alternate({ massMissing: true, corrected: null })], fuel: fuel({ alternate: { kg: null, minutes: null, entry: '' } }) }).landingRoll
    expect(noTime).toMatchObject({ status: 'missing', input: { label: 'time to alternate', anchor: 'fe-alternate-time' } })
  })
  it('names the trip when the destination arrival is missing', () => {
    expect(group({ landings: [alternate({ massMissing: true, corrected: null })], landingSource: { status: 'unavailable', reason: 'x' }, tripArrival: null }).landingRoll)
      .toEqual({ status: 'missing', input: { label: 'trip duration', anchor: 'fe-trip' } })
  })
  it('names a missing alternate LDA', () => {
    expect(group({ landings: [alternate({ ldaM: null })] }).lda).toMatchObject({ status: 'missing', input: { label: 'LDA of the alternate runway' } })
  })
})

describe('buildDecisionViewInput with an empty or rejected station', () => {
  const named = { status: 'missing', input: { label: 'load of Main tank', anchor: 'station-3' } }
  const blocked = { status: 'unavailable' as const, reason: 'r' }

  it('names that station as the one missing input of every answer that needs the loading', () => {
    const built = buildDecisionViewInput(context({
      result: null, takeoffSource: blocked, landingSource: blocked, emptyStation: { index: 3, name: 'Main tank' }, fuel: fuel({ usableKg: null }),
      runways: [runway({ corrected: [], masses: { takeoff: blocked, landing: blocked } })],
    }))
    expect(built.load.takeoff).toEqual(named)
    expect(built.load.landing).toEqual(named)
    expect(built.fuel!.usable).toEqual(named)
    const [run] = built.runways
    for (const row of [run!.takeoffRoll, run!.takeoffDistance, run!.landingDistance, run!.landingRoll]) expect(row).toEqual(named)
  })
})

describe('buildDecisionViewInput with a loading beyond a limit', () => {
  const blocked = { status: 'unavailable' as const, reason: 'r' }
  const rejected = (types: MathCoreResult['violations'][number]['type'][], over: Partial<DecisionContext> = {}) =>
    buildDecisionViewInput(context({ result: result(types.map((type) => ({ type }))), takeoffSource: blocked, landingSource: blocked, loadRejected: true, ...over }))
  const missingLoading = { status: 'missing', input: { label: 'loading', anchor: 'station-0' } }
  const beyond = { status: 'missing', input: { label: 'loading within limits', anchor: 'prep-card-mb' } }
  const overload = { index: 2, name: 'Baggage', value: 60, limit: 54, unit: 'kg' }
  const noMasses = { takeoff: { status: 'unavailable' as const, reason: 'r' }, landing: { status: 'unavailable' as const, reason: 'r' } }
  const emptyRunway = [runway({ corrected: [], masses: noMasses })]

  it.each(['MTOM_EXCEEDED', 'CG_OUT_OF_ENVELOPE', 'CG_MIGRATION_EXCEEDED'] as const)('keeps the computed masses for %s', (type) => {
    const { load } = rejected([type])
    expect(load.takeoff).toMatchObject({ status: 'ok', point: { massKg: 900 } })
    expect(load.landing).toMatchObject({ status: 'ok', point: { massKg: 850 } })
  })
  // No Load row would fail for these, so showing the values would read as all clear.
  it.each(['MZFM_EXCEEDED', 'STATION_LIMIT_EXCEEDED'] as const)('withholds the masses for %s without the limit to show it against', (type) => {
    expect(rejected([type]).load.takeoff).toEqual(beyond)
  })
  it('shows the masses beside the exceeded zero fuel mass', () => {
    const { load } = rejected(['MZFM_EXCEEDED'], { limits: { mtomKg: 1000, mlmKg: null, mzfmKg: 750 } })
    expect(load.takeoff.status).toBe('ok')
    expect(load.zeroFuel).toEqual({ massKg: 800, mzfmKg: 750 })
  })
  // The store only warns for a station limit, so the loading is not "rejected".
  it('shows the masses beside an exceeded station and names the arrival as withheld', () => {
    const { load } = rejected(['STATION_LIMIT_EXCEEDED'], { loadRejected: false, stationOverloads: [overload], tripArrival: null })
    expect(load.takeoff.status).toBe('ok')
    expect(load.stations).toEqual([overload])
    expect(load.landing).toEqual({ status: 'missing', input: { label: 'loading within limits', anchor: 'station-2' } })
  })
  it('names the loading limits, not a missing entry, on the runway rows', () => {
    const [run] = rejected(['MTOM_EXCEEDED'], { runways: emptyRunway }).runways
    for (const row of [run!.takeoffRoll, run!.takeoffDistance, run!.landingDistance, run!.landingRoll]) expect(row).toEqual(beyond)
  })
  it('still names a trip that was never entered', () => {
    const { runways } = rejected(['MTOM_EXCEEDED'], { runways: emptyRunway, fuel: fuel({ entries: { directTrip: '', consumption: '20', trip: '', reserve: '30' } }) })
    expect(runways[0]!.takeoffRoll).toEqual(beyond)
    expect(runways[0]!.landingRoll).toMatchObject({ status: 'missing', input: { label: 'trip fuel' } })
  })
  it('names the loading, not the entered trip, while a station is still empty', () => {
    const { load, ...rest } = rejected([], { loadRejected: false, loadingComplete: false, stationOverloads: [overload], runways: emptyRunway })
    expect(load.takeoff).toEqual(missingLoading)
    expect(rest.runways[0]!.takeoffRoll).toMatchObject({ input: { label: 'loading' } })
    expect(rest.runways[0]!.landingRoll).toMatchObject({ input: { label: 'loading' } })
  })
  it('withholds the masses while the loading is incomplete or invalid', () => {
    expect(rejected(['MTOM_EXCEEDED'], { loadRejected: false }).load.takeoff).toEqual(missingLoading)
  })
  it('names the loading, not the trip, when a station limit withholds the arrival', () => {
    const { load } = rejected(['MTOM_EXCEEDED', 'STATION_LIMIT_EXCEEDED'], { tripArrival: null })
    expect(load.takeoff.status).toBe('ok')
    expect(load.landing).toEqual(beyond)
  })
  it('names the loading limits for the alternate landing', () => {
    const { runways } = rejected(['MTOM_EXCEEDED'], {
      electric: true,
      landings: [{ id: 'alternate-landing', role: 'alternate', place: 'X', ldaM: 500, missing: null, massMissing: true, corrected: null, caption: [] }],
    })
    expect(runways.at(-1)!.landingDistance).toEqual(beyond)
  })
})

describe('buildDecisionViewInput landing on further runway directions', () => {
  type Landing = NonNullable<DecisionContext['landings']>[number]
  const leg = (over: Partial<Landing> = {}): Landing => ({
    id: 'destination-landing-2', role: 'destination', place: 'EDXB 23', ldaM: 600, missing: null, massMissing: false,
    corrected: applied('landing'), caption: [], ...over,
  })
  const group = (over: Partial<Landing> = {}, ctx: Partial<DecisionContext> = {}) => buildDecisionViewInput(context({ landings: [leg(over)], profileId: 'p1', ...ctx })).runways[1]!
  const short = (withheld: { rollOnly: boolean; correction: 'wind' | null; label: string }) => {
    const base = applied('landing')
    return { ...base, withheld, comparison: { ...(base as Extract<typeof base, { status: 'applied' }>).comparison, status: 'insufficient' as const } } as typeof base
  }
  const tailwind = { rollOnly: false, correction: 'wind' as const, label: 'tailwind correction' }
  const link = { status: 'missing', input: { label: 'tailwind correction (aircraft profile)', to: '/fleet/p1/edit?section=poh-corrections' } }

  it('titles the group with the direction and keeps the wind for its condition note', () => {
    expect(group({ conditions: 'tailwind 7 kt · 12 °C' })).toMatchObject({ title: 'Destination · landing: EDXB 23', landingConditions: 'tailwind 7 kt · 12 °C' })
  })
  it('reads both distances as missing when the tailwind correction is withheld and neither exceeds the LDA', () => {
    expect(group({ corrected: short(tailwind) })).toMatchObject({ landingRoll: link, landingDistance: link })
  })
  it('keeps only the distance that already exceeds the LDA without the tailwind correction', () => {
    expect(group({ corrected: short(tailwind), ldaM: 400 })).toMatchObject({ landingDistance: { status: 'ok', distanceM: 480 }, landingRoll: link })
  })
  it('names the arrival entry while the landing mass is missing', () => {
    const missing = group({ massMissing: true, corrected: null }, { landingSource: { status: 'unavailable', reason: 'x' }, tripArrival: null }).landingRoll
    expect(missing).toEqual({ status: 'missing', input: { label: 'trip duration', anchor: 'fe-trip' } })
  })
  it('names a missing destination LDA', () => {
    expect(group({ ldaM: null }).lda).toMatchObject({ status: 'missing', input: { label: 'LDA of the destination runway', anchor: 'flight-destination' } })
  })
})

describe('other takeoff directions (REQ-UI-099)', () => {
  const other = (over: Partial<RunwayContext> = {}) => runway({ id: 'takeoff-2', takeoffAlternative: '09', ...over })
  const block = (over: Partial<RunwayContext> = {}) => decisionView(buildDecisionViewInput(context({ runways: [runway(), other(over)] }))).blocks.find((b) => b.id === 'takeoff-2')!

  it('answers the takeoff rows only and leaves the planned block as it was', () => {
    expect(block().rows.map((row) => row.id)).toEqual(['tor', 'tod'])
    const alone = decisionView(buildDecisionViewInput(context({ runways: [runway()] }))).blocks
    expect(decisionView(buildDecisionViewInput(context({ runways: [runway(), other()] }))).blocks.slice(0, alone.length)).toEqual(alone)
  })

  it('speaks with its tightest pair while closed, a failing one first', () => {
    expect(block().alternative).toEqual({ name: '09', tightestRowId: 'tod' })
    expect(block({ availableM: { tora: 200, toda: 600, lda: 800 } }).alternative?.tightestRowId).toBe('tor')
  })

  it('names what this direction lacks on each of its rows', () => {
    const missing = { label: 'runway slope', anchor: 'manual-runway-slope' }
    const lacking = block({ missing, corrected: [] })
    expect(lacking.rows).toMatchObject([{ kind: 'missing', input: missing }, { kind: 'missing', input: missing }])
    expect(lacking.alternative?.tightestRowId).toBe('tor')
  })
})
