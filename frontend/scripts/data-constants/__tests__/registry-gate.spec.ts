import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { beforeAll, describe, expect, it } from 'vitest'

import * as densityAltitude from '@/core/logic/density-altitude'
import * as climbClearance from '@/core/logic/performance.climb-clearance'
import * as estimation from '@/core/logic/performance.estimation'
import * as extrapolation from '@/core/logic/performance.extrapolation'
import * as fsm from '@/core/logic/performance.fsm-estimates'
import * as safetyFactor from '@/core/logic/performance.safety-factor'
import { FUEL_DENSITY_KG_PER_L, getFuelDensityKgPerL } from '@/core/logic/fuel-density'
import {
  OCCUPANT_PRESET_MASSES_KG,
  OCCUPANT_PRESET_MASSES_LB,
} from '@/modules/mass-balance/data/occupant-presets'

import {
  STANDARD_LAPSE_RATE_K_PER_M,
  STANDARD_TEMPERATURE_K,
  QNH_PRESSURE_EXPONENT,
  STANDARD_PRESSURE_HPA,
} from '@/core/logic/pressure-altitude'
import { loadRegistry, validateRegistry } from '../lib/registry.mjs'

// This spec is the CI surface for the data-constants gate. It runs
// in `pnpm test:unit` (vitest.config.ts includes `scripts/**/*.spec.ts`), so the
// gate is enforced WITHOUT any GitHub Actions workflow change. It asserts:
//   - the registry is schema-complete, source-cited, and not stale, AND
//   - each registry value still matches the real code constant (drift).
// File lives at frontend/scripts/data-constants/__tests__/… → repo root is 4 up.
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')

interface RegistryEntry {
  id: string
  value: unknown
  source: string
  effectiveDate: string
  reviewBy: string
  requirement: string
}

interface Registry {
  constants: RegistryEntry[]
}

let registry: Registry

beforeAll(async () => {
  registry = (await loadRegistry(REPO_ROOT)) as Registry
})

const entry = (id: string): RegistryEntry => {
  const found = registry.constants.find((c) => c.id === id)
  if (!found) throw new Error(`registry entry not found: ${id}`)
  return found
}

describe('data-constants registry gate', () => {
  it('is schema-complete, source-cited, and current (no stale entries)', () => {
    const report = validateRegistry(registry, new Date())
    expect(report.schemaErrors, 'schema errors').toEqual([])
    expect(report.uncited, 'entries with empty/missing source').toEqual([])
    expect(report.stale, 'entries whose reviewBy date has passed').toEqual([])
    expect(report.ok).toBe(true)
  })

  it('contains the expected safety-relevant constants', () => {
    expect(registry.constants.length).toBeGreaterThanOrEqual(5)
  })
})

// Performance entries map one id to one exported symbol.
const PERFORMANCE_CONSTANTS: [string, unknown][] = [
  ['osf-easa-takeoff', safetyFactor.EASA_TAKEOFF_FACTOR],
  ['osf-easa-landing', safetyFactor.EASA_LANDING_FACTOR],
  ['osf-short-field-landing', safetyFactor.SHORT_FIELD_LANDING_FACTOR],
  ['osf-custom-min', safetyFactor.OSF_MIN],
  ['osf-custom-max', safetyFactor.OSF_MAX],
  ['extrapolation-cap-fraction', extrapolation.EXTRAPOLATION_CAP_FRACTION],
  ['extrapolation-penalty-fraction', extrapolation.EXTRAPOLATION_PENALTY_FRACTION],
  ['fsm-slope-surcharge', fsm.FSM_SLOPE_PCT_PER_PCT],
  ['fsm-surface-surcharges', fsm.FSM_SURFACE_SURCHARGES_PCT],
  ['fsm-depth-surfaces', fsm.FSM_DEPTH_SURFACES],
  ['fsm-max-depth', fsm.FSM_MAX_DEPTH_CM],
  ['fsm-snow-rows', fsm.FSM_SNOW_ROWS],
  ['fsm-damp-surfaces', fsm.FSM_DAMP_SURFACES],
  ['density-altitude-isa-sea-level', densityAltitude.ISA_SEA_LEVEL_C],
  ['density-altitude-isa-lapse', densityAltitude.ISA_LAPSE_C_PER_1000FT],
  ['density-altitude-ft-per-c', densityAltitude.DA_FT_PER_C],
  ['density-altitude-high-threshold', densityAltitude.HIGH_DENSITY_ALTITUDE_FT],
  ['climb-isa-density-lapse', climbClearance.ISA_DENSITY_LAPSE_PER_FT],
  ['climb-isa-density-exponent', climbClearance.ISA_DENSITY_EXPONENT],
  ['estimation-takeoff-distance-per-roll', estimation.TAKEOFF_DISTANCE_PER_ROLL],
  ['estimation-landing-distance-per-roll', estimation.LANDING_DISTANCE_PER_ROLL],
]

describe('data-constants drift — registry value matches code', () => {
  // Every registry id MUST appear here so a newly-added constant cannot ship
  // without a drift assertion (see "every constant is drift-checked" below).
  const DRIFT_CHECKED_IDS = new Set<string>([
    'fuel-density-avgas-mogas',
    'fuel-density-jet-diesel',
    'fuel-density-fallback',
    'occupant-preset-masses-kg',
    'occupant-preset-masses-lb',
    'qnh-pressure-exponent',
    'standard-pressure-hpa',
    'standard-lapse-rate-k-per-m',
    'standard-temperature-k',
    ...PERFORMANCE_CONSTANTS.map(([id]) => id),
  ])

  it('fuel-density-avgas-mogas matches FUEL_DENSITY_KG_PER_L (AvGas/MoGas)', () => {
    const v = entry('fuel-density-avgas-mogas').value
    expect(FUEL_DENSITY_KG_PER_L['AvGas 100LL']).toBe(v)
    expect(FUEL_DENSITY_KG_PER_L['AvGas UL91']).toBe(v)
    expect(FUEL_DENSITY_KG_PER_L['MoGas']).toBe(v)
  })

  it('fuel-density-jet-diesel matches FUEL_DENSITY_KG_PER_L (Jet A-1/Diesel)', () => {
    const v = entry('fuel-density-jet-diesel').value
    expect(FUEL_DENSITY_KG_PER_L['Jet A-1']).toBe(v)
    expect(FUEL_DENSITY_KG_PER_L['Diesel']).toBe(v)
  })

  it('fuel-density-fallback matches the conservative unknown-type fallback', () => {
    expect(getFuelDensityKgPerL('__unrecognised-fuel-type__')).toBe(
      entry('fuel-density-fallback').value,
    )
  })

  it('occupant-preset-masses-kg matches OCCUPANT_PRESET_MASSES_KG', () => {
    expect(OCCUPANT_PRESET_MASSES_KG).toEqual(entry('occupant-preset-masses-kg').value)
  })

  it('occupant-preset-masses-lb matches OCCUPANT_PRESET_MASSES_LB', () => {
    expect(OCCUPANT_PRESET_MASSES_LB).toEqual(entry('occupant-preset-masses-lb').value)
  })

  it('pressure-altitude constants match the core formula', () => {
    expect(QNH_PRESSURE_EXPONENT).toBe(entry('qnh-pressure-exponent').value)
    expect(STANDARD_PRESSURE_HPA).toBe(entry('standard-pressure-hpa').value)
    expect(STANDARD_LAPSE_RATE_K_PER_M).toBe(entry('standard-lapse-rate-k-per-m').value)
    expect(STANDARD_TEMPERATURE_K).toBe(entry('standard-temperature-k').value)
  })

  it.each(PERFORMANCE_CONSTANTS)('%s matches the exported code constant', (id, constant) => {
    expect(constant).toEqual(entry(id).value)
  })

  it('every registry constant is drift-checked', () => {
    const unchecked = registry.constants.map((c) => c.id).filter((id) => !DRIFT_CHECKED_IDS.has(id))
    expect(unchecked, 'registry ids without a drift assertion above').toEqual([])
  })
})
