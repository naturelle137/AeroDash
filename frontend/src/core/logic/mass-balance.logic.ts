/**
 * Mass & Balance mathematical core logic.
 * Pure mathematical functions. P1 Safety Core.
 * Assumes validated mathematical input constraints.
 */
import type { MathCoreInput, MathCoreResult, Violation } from '../domain/mass-balance.math-types'
import type { BurnSequencePath, LoadStationPoint, CgPoint, MigrationPoint } from '../domain/mass-balance.math-types'
import { fuelLookupUsableMoment, interpolateArmFromLookup } from './mb.arm-lookup'
import { isCgWithinEnvelope, doesSegmentCrossEnvelope, doesBurnCurveCrossEnvelope } from './mb.envelope'
import { buildBurnPaths, buildBurnDownRegion, type BurnPath } from './mb.burn-path'

/**
 * Synchronously calculate mass, CG, and geometric domain safety violations.
 *
 * The result is captured wholesale — `violations` replaces the store's violation state.
 *
 * @param input - Assembled and structurally validated input.
 * @returns Complete calculation result with domain violations.
 */
export function computeMassBalanceCore(input: MathCoreInput): MathCoreResult {
  const violations: Violation[] = []
  const loadStations: LoadStationPoint[] = []

  // Zero Fuel Mass = Basic Empty Mass + sum(masses of non-fuel stations)
  let zeroFuelMass = input.basicEmptyMass
  let zeroFuelMoment = input.basicEmptyMass * input.emptyCenterOfGravity

  for (const s of input.stations) {
    if (s.armLookup.length === 0 && s.arm === null) {
      throw new Error(
        `CRITICAL DOMAIN ERROR: Station ${s.index} is missing both arm and armLookup.`,
      )
    }

    const arm: number =
      s.armLookup.length > 0 ? interpolateArmFromLookup(s.mass, s.armLookup) : s.arm!
    zeroFuelMass += s.mass
    zeroFuelMoment += s.mass * arm
    if (s.mass > 0) {
      loadStations.push({ index: s.index, kind: 'station', mass: s.mass, arm, moment: s.mass * arm })
    }
  }

  if (zeroFuelMass <= 0) {
    throw new Error(
      'CRITICAL DOMAIN ERROR: zeroFuelMass is <= 0. Cannot compute center of gravity.',
    )
  }

  const zeroFuelCenterOfGravityPoint: CgPoint = {
    arm: zeroFuelMoment / zeroFuelMass,
    mass: zeroFuelMass,
    moment: zeroFuelMoment,
  }

  if (input.maxZeroFuelMass !== null && zeroFuelCenterOfGravityPoint.mass > input.maxZeroFuelMass) {
    violations.push({
      type: 'MZFM_EXCEEDED',
    })
  }

  // Pre-resolve usable mass and moment for each fuel station.
  // Unusable fuel is already included in basicEmptyMass, so only usable fuel is added.
  // Fixed arms contribute (q − u)·arm; lookup tables hold total tank moments, so a
  // lookup tank contributes F(q) − F(u) (validated by the adapter, re-checked here).
  const resolvedFuel = input.fuelStations.map((fs) => {
    if (fs.armLookup.length === 0 && fs.arm === null) {
      throw new Error(
        `CRITICAL DOMAIN ERROR: Fuel Station ${fs.index} is missing both arm and armLookup.`,
      )
    }
    if (fs.armLookup.length > 0) {
      if (fs.arm !== null) {
        throw new Error(
          `CRITICAL DOMAIN ERROR: Fuel Station ${fs.index} declares both arm and armLookup.`,
        )
      }
      const lookup = fuelLookupUsableMoment(fs.mass, fs.unusableFuel, fs.armLookup)
      if (!lookup.ok) {
        throw new Error(
          `CRITICAL DOMAIN ERROR: Fuel Station ${fs.index} lookup is invalid (${lookup.reason}).`,
        )
      }
      return { ...fs, usableMass: lookup.usableMassKg, usableMoment: lookup.usableMomentKgM }
    }
    if (!Number.isFinite(fs.mass) || !Number.isFinite(fs.unusableFuel) || fs.unusableFuel < 0 || fs.mass < fs.unusableFuel) {
      throw new Error(`CRITICAL DOMAIN ERROR: Fuel Station ${fs.index} has invalid total or unusable fuel.`)
    }
    const usableMass = fs.mass - fs.unusableFuel
    return { ...fs, usableMass, usableMoment: usableMass * fs.arm! }
  })

  let takeoffMass = zeroFuelCenterOfGravityPoint.mass
  let takeoffMoment = zeroFuelMoment
  for (const rf of resolvedFuel) {
    takeoffMass += rf.usableMass
    takeoffMoment += rf.usableMoment
    if (rf.usableMass > 0) {
      loadStations.push({
        index: rf.index,
        kind: 'fuel',
        mass: rf.usableMass,
        arm: rf.usableMoment / rf.usableMass,
        moment: rf.usableMoment,
      })
    }
  }

  const takeoffCenterOfGravityPoint: CgPoint = {
    arm: takeoffMoment / takeoffMass,
    mass: takeoffMass,
    moment: takeoffMoment,
  }

  if (takeoffMass > input.maxTakeoffMass) {
    violations.push({
      type: 'MTOM_EXCEEDED',
    })
  }

  // End of the burn path: all usable fuel burned, so mass = zero fuel mass. Not the landing.
  const landingMass = zeroFuelMass
  const landingMoment = zeroFuelMoment

  const landingCenterOfGravityPoint: CgPoint = {
    arm: landingMoment / landingMass,
    mass: landingMass,
    moment: landingMoment,
  }

  // Each named burn sequence is its own path (takeoff → tank transitions → landing).
  // Sequences never connect to each other; an aircraft without sequences has one direct path.
  const burnPaths = buildBurnPaths(resolvedFuel, takeoffCenterOfGravityPoint, landingCenterOfGravityPoint)

  const burnDownRegion = buildBurnDownRegion(burnPaths, input.graphType)

  const pathPoints = (path: BurnPath): MigrationPoint[] => [
    { ...takeoffCenterOfGravityPoint, label: 'Takeoff' },
    ...path.waypoints,
    { ...landingCenterOfGravityPoint, label: 'Tanks empty' },
  ]
  // Legacy single line: the first path, identical to the former result for one sequence.
  const migrationPath = pathPoints(burnPaths[0]!)
  const sequencePaths: BurnSequencePath[] = burnPaths
    .filter((path) => path.sequenceName !== null)
    .map((path) => ({ sequenceName: path.sequenceName!, points: pathPoints(path) }))

  // CG_OUT_OF_ENVELOPE fires only when the CG arm (or moment) violates the
  // horizontal limits of the certified envelope — it is NOT raised for a
  // mass-only violation already covered by MTOM_EXCEEDED. When the takeoff
  // point is outside the envelope, a secondary check at the maximum allowable
  // mass (clamped to maxTakeoffMass) determines whether the arm itself is
  // within the horizontal bounds. If the arm passes at the clamped mass, the
  // root cause is purely a mass excess → only MTOM_EXCEEDED is emitted.
  const takeoffX = input.graphType === 'arm' ? takeoffCenterOfGravityPoint.arm : takeoffMoment
  const takeoffInside = isCgWithinEnvelope(
    takeoffX,
    takeoffCenterOfGravityPoint.mass,
    input.envelope,
  )

  if (!takeoffInside) {
    // Determine whether the CG arm (horizontal position) is within the envelope
    // independent of the mass-axis violation. Re-test at a mass just inside the
    // envelope top (epsilon below maxTakeoffMass) so the ray-casting boundary
    // condition does not produce a false-positive arm failure.
    const massJustBelowLimit = input.maxTakeoffMass * (1 - 1e-9)
    const armWithinHorizontalLimits = isCgWithinEnvelope(
      takeoffX,
      massJustBelowLimit,
      input.envelope,
    )
    if (!armWithinHorizontalLimits) {
      violations.push({ type: 'CG_OUT_OF_ENVELOPE' })
    }
  } else {
    // Every vertex must be inside and no linear piece may cross the boundary. In an
    // arm graph a burn leg is a hyperbola in (arm, mass), checked exactly, not as a chord.
    const xOf = (v: { mass: number; moment: number }) =>
      input.graphType === 'arm' ? v.moment / v.mass : v.moment
    const migrationViolation = burnPaths.some((path) =>
      path.legs.some(({ vertices }) =>
        vertices.some((v, i) => {
          if (!isCgWithinEnvelope(xOf(v), v.mass, input.envelope)) return true
          const prev = vertices[i - 1]
          if (!prev) return false
          return input.graphType === 'arm'
            ? doesBurnCurveCrossEnvelope(prev.moment, prev.mass, v.moment, v.mass, input.envelope)
            : doesSegmentCrossEnvelope(prev.moment, prev.mass, v.moment, v.mass, input.envelope)
        }),
      ),
    )

    if (migrationViolation) {
      violations.push({ type: 'CG_MIGRATION_EXCEEDED' })
    }
  }

  return {
    zeroFuelCenterOfGravityPoint,
    takeoffCenterOfGravityPoint,
    landingCenterOfGravityPoint,
    migrationPath,
    burnPaths: sequencePaths,
    loadStations,
    ...(burnDownRegion.length > 0 ? { burnDownRegion } : {}),
    violations,
    success: true,
  }
}
