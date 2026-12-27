/**
 * Mass & Balance Math Types.
 * P1 Safety Core.
 */

import type { EnvelopePoint, ArmLookupEntry, BurnSequenceEntry } from './aircraft.types'

/** Raw safety violation emitted by the math core to keep isolation from notification bus. */
export interface Violation {
  type:
    | 'MTOM_EXCEEDED'
    | 'RAMP_MASS_EXCEEDED'
    | 'MZFM_EXCEEDED'
    | 'CG_OUT_OF_ENVELOPE'
    | 'CG_MIGRATION_EXCEEDED'
    | 'STATION_LIMIT_EXCEEDED'
    | 'INVALID_INPUT'
  /** Backwards-compatible stringified path (`STATIONS[0].MASS`). Prefer `path`. */
  field?: string
  /**
   * Structured Zod issue path. Each entry is a property key (`'stations'`)
   * or an array index (`0`). Populated alongside `field` so consumers can
   * dispatch on the path tail without regex-parsing the string.
   */
  path?: readonly (string | number)[]
  code?:
    | 'REQUIRED'
    | 'NOT_A_NUMBER'
    | 'NEGATIVE_VALUE'
    | 'NOT_ALLOWED'
    | 'OUT_OF_RANGE'
    | 'TOO_MANY_ITEMS'
    | 'DUPLICATE_INDEX'
    /** Fuel tank: current quantity below unusable fuel. */
    | 'BELOW_UNUSABLE'
    /** Fuel lookup table: fewer than two finite, unique, strictly ascending entries. */
    | 'INVALID_GEOMETRY'
    /** Fuel lookup table does not cover unusable fuel or current quantity. */
    | 'LOOKUP_OUT_OF_RANGE'
    /** Fuel lookup arithmetic leaves the SI bounds. */
    | 'NUMERIC_OVERFLOW'
  stationIndex?: number
}

/** Input assembled by the store, sent to the math core. */
export interface MathCoreInput {
  stations: {
    index: number
    mass: number
    arm: number | null
    armLookup: ArmLookupEntry[]
  }[]
  basicEmptyMass: number
  emptyCenterOfGravity: number
  maxTakeoffMass: number
  maxZeroFuelMass: number | null
  envelope: EnvelopePoint[]
  graphType: 'arm' | 'moment'
  fuelStations: {
    index: number
    mass: number
    arm: number | null
    armLookup: ArmLookupEntry[]
    unusableFuel: number
    burnSequences: BurnSequenceEntry[]
  }[]
}

export interface CgPoint {
  arm: number
  mass: number
  moment: number
}

export interface MigrationPoint {
  arm: number
  mass: number
  /**
   * Moment in kg·m, i.e. `arm × mass`. Carried alongside `arm` so the
   * CG-envelope chart (and any moment-graph consumer) can render the
   * migration path on a moment x-axis without recomputing `arm × mass`
   * downstream.
   */
  moment: number
  label?: string
}

/** CG path of one named burn sequence: Takeoff, tank-transition points, Landing. */
export interface BurnSequencePath {
  sequenceName: string
  points: MigrationPoint[]
}

/** One loaded station as used in the totals; fuel rows carry usable (not total) mass. */
export interface LoadStationPoint {
  index: number
  kind: 'station' | 'fuel'
  mass: number
  /** Effective arm, `moment / mass`; for lookup tanks the interpolated usable-fuel arm. */
  arm: number
  moment: number
}

export interface MathCoreResult {
  zeroFuelCenterOfGravityPoint: CgPoint
  takeoffCenterOfGravityPoint: CgPoint
  landingCenterOfGravityPoint: CgPoint
  /** Path of the first burn sequence, or Takeoff → Landing without sequences. */
  migrationPath: MigrationPoint[]
  /** One independent path per named burn sequence; absent in results stored before it existed. */
  burnPaths?: BurnSequencePath[]
  /** Convex drawing-aid polygon around all sequence paths (chart axes); only with several sequences. Never decides a violation. */
  burnDownRegion?: { x: number; mass: number }[]
  /** Every station with a load, in input order; absent in results stored before it existed. */
  loadStations?: LoadStationPoint[]
  /** Taxi fuel taken out before takeoff: `loadStations` is the loading at engine start, the takeoff point is after it. */
  taxiFuel?: { mass: number; moment: number }
  violations: Violation[]
  success: boolean
}
