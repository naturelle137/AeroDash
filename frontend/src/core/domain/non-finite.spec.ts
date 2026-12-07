import { describe, expect, it } from 'vitest'
import { AircraftProfileSchema } from '../adapters/aircraft.schema'
import { HandoverFileSchema } from './handover.schema'
import { SessionPayloadSchema } from './session.schema'

// JSON cannot carry NaN or Infinity, so these exercise the parsed-object path.

const profile = (bem: number) => ({
  id: '00000000-0000-4000-a000-000000000001',
  ownerId: 'synthetic',
  registration: 'D-TEST',
  manufacturer: 'Synthetic',
  model: 'Test',
  icaoTypeDesignator: 'ZZZZ',
  sourceUnit: 'kg-m',
  referenceDatumDescription: 'Synthetic datum',
  referenceDatumLocation: 'Station 0',
  shareCode: null,
  weighingReports: [{ bem, emptyCg: 1, weighingDate: '2025-01-15', validFrom: '2025-01-15' }],
  loadPoints: [{
    name: 'Pilot', arm: 1, armLookup: [], operationalLimit: 100, defaultQuantity: 0,
    unit: 'kg', allowableCategories: null, fuelTank: null,
  }],
  certificationCategories: [{
    category: 'Normal', mtom: 800, maxZeroFuelMass: null, graphType: 'arm',
    envelope: [
      { armOrMoment: 0.5, mass: 400 }, { armOrMoment: 0.5, mass: 800 },
      { armOrMoment: 1.5, mass: 800 }, { armOrMoment: 1.5, mass: 400 },
    ],
  }],
})

const session = (weight: number) => ({
  version: 1,
  aircraftId: 'synthetic',
  activeCategory: 'Normal',
  stations: [{ index: 0, weight, touched: true, verified: false }],
  savedAt: '2026-01-01T00:00:00.000Z',
})

const handover = (weight: number) => ({
  format: 'aerodash-flightprep-handover',
  version: 3,
  exportedAt: '2026-01-01T00:00:00.000Z',
  review: 'unreviewed',
  aircraft: { registration: 'D-TEST' },
  massBalance: { activeCategory: 'Normal', stations: [{ name: 'Pilot', unit: 'kg', weight, touched: true }] },
  entries: {
    fuel: { method: '', sequence: '', directTripFuel: '', consumption: '', trip: '', reserve: '' },
    performance: {
      temperature: '',
      pressureAltitude: { method: '', direct: '', qnh: '', qnhUnit: 'hPa', elevation: '', elevationUnit: 'ft' },
      corrections: { takeoff: { headwind: '', slope: '' }, landing: { headwind: '', slope: '' } },
      safetyFactors: { takeoff: { preset: 'poh-afm', custom: '' }, landing: { preset: 'poh-afm', custom: '' } },
      obstacle: { height: '', heightUnit: 'ft', distance: '', distanceUnit: 'ft' },
    },
  },
})

describe.each([
  ['aircraft profile', AircraftProfileSchema, profile, 'weighingReports.0.bem'],
  ['session', SessionPayloadSchema, session, 'stations.0.weight'],
  ['handover', HandoverFileSchema, handover, 'massBalance.stations.0.weight'],
])('%s schema', (_name, schema, build, path) => {
  it('accepts the finite control value', () => {
    expect(schema.safeParse(build(80)).success).toBe(true)
  })

  it.each([NaN, Infinity, -Infinity])('rejects %s as a non-number', (value) => {
    const issues = schema.safeParse(build(value)).error?.issues ?? []
    // `invalid_type` shows the number check itself refused it, not a range bound.
    expect(issues.map((i) => [i.path.join('.'), i.code])).toContainEqual([path, 'invalid_type'])
  })
})
