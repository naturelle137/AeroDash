/**
 * CG envelope containment check for Mass & Balance.
 * Pure mathematical function. P1 Safety Core.
 */
import type { EnvelopePoint } from '../domain/aircraft.types'

/**
 * Ray-casting point-in-polygon test against the CG envelope.
 * Returns true when the CG point lies within the certified envelope boundary.
 */
export function isCgWithinEnvelope(
  armOrMoment: number,
  mass: number,
  envelope: EnvelopePoint[],
): boolean {
  if (envelope.length < 3) throw new Error('Invalid Input: Envelope must have at least 3 vertices.')
  let inside = false
  for (let i = 0, j = envelope.length - 1; i < envelope.length; j = i++) {
    const xi = envelope[i]!.armOrMoment,
      yi = envelope[i]!.mass
    const xj = envelope[j]!.armOrMoment,
      yj = envelope[j]!.mass

    const intersect =
      yi > mass !== yj > mass && armOrMoment < ((xj - xi) * (mass - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

/**
 * Tests whether a line segment from (x1,y1) to (x2,y2) intersects any edge of
 * the envelope polygon. Used to detect CG migration paths that cross the
 * envelope boundary between discrete waypoints.
 *
 * Uses the parametric segment–segment intersection formula. Both segments are
 * treated as finite (t ∈ [0,1], u ∈ [0,1]).
 */
export function doesSegmentCrossEnvelope(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  envelope: EnvelopePoint[],
): boolean {
  if (envelope.length < 3) throw new Error('Invalid Input: Envelope must have at least 3 vertices.')
  for (let i = 0, j = envelope.length - 1; i < envelope.length; j = i++) {
    const ex1 = envelope[j]!.armOrMoment,
      ey1 = envelope[j]!.mass
    const ex2 = envelope[i]!.armOrMoment,
      ey2 = envelope[i]!.mass

    const dx = x2 - x1
    const dy = y2 - y1
    const edx = ex2 - ex1
    const edy = ey2 - ey1

    const denom = dx * edy - dy * edx
    if (Math.abs(denom) < 1e-12) continue // parallel segments

    const t = ((ex1 - x1) * edy - (ey1 - y1) * edx) / denom
    const u = ((ex1 - x1) * dy - (ey1 - y1) * dx) / denom

    if (t > 0 && t < 1 && u >= 0 && u <= 1) return true
  }
  return false
}

/** Relative tolerance that keeps a tangent contact counted as a crossing. */
const TANGENT_TOLERANCE = 1e-12
/** Path-parameter margin; the path ends are judged by the point-in-polygon test. */
const END_MARGIN = 1e-9

/**
 * Tests whether the arm-graph image of a straight (mass, moment) burn leg
 * touches or crosses the envelope boundary.
 *
 * Along a leg, mass and moment are linear in one parameter, so moment = M1 + k·(m − m1)
 * and the plotted arm is x = moment / m — a hyperbola, not a chord. Substituting an
 * envelope edge into (x − k)·m = M1 − k·m1 gives a quadratic that is solved exactly.
 * Tangent contacts count as crossings so the boundary never yields a false safe result.
 */
export function doesBurnCurveCrossEnvelope(
  moment1: number,
  mass1: number,
  moment2: number,
  mass2: number,
  envelope: EnvelopePoint[],
): boolean {
  if (envelope.length < 3) throw new Error('Invalid Input: Envelope must have at least 3 vertices.')
  const dm = mass2 - mass1
  if (Math.abs(dm) < 1e-12) {
    return doesSegmentCrossEnvelope(moment1 / mass1, mass1, moment2 / mass2, mass2, envelope)
  }
  const k = (moment2 - moment1) / dm
  const rhs = moment1 - k * mass1
  for (let i = 0, j = envelope.length - 1; i < envelope.length; j = i++) {
    const ex1 = envelope[j]!.armOrMoment
    const ey1 = envelope[j]!.mass
    const edx = envelope[i]!.armOrMoment - ex1
    const edy = envelope[i]!.mass - ey1

    const a = edx * edy
    const b = (ex1 - k) * edy + edx * ey1
    const c = (ex1 - k) * ey1 - rhs
    const scale = Math.abs(a) + Math.abs(b) + Math.abs(c)
    const roots: number[] = []
    if (Math.abs(a) <= TANGENT_TOLERANCE * scale) {
      if (Math.abs(b) > TANGENT_TOLERANCE * scale) roots.push(-c / b)
    } else {
      const disc = b * b - 4 * a * c
      // A slightly negative discriminant is a tangent contact lost to rounding: keep it.
      if (disc >= -TANGENT_TOLERANCE * (b * b + Math.abs(4 * a * c))) {
        const root = Math.sqrt(Math.max(disc, 0))
        roots.push((-b + root) / (2 * a), (-b - root) / (2 * a))
      }
    }
    for (const t of roots) {
      if (t < 0 || t > 1) continue
      const along = (ey1 + t * edy - mass1) / dm
      if (along > END_MARGIN && along < 1 - END_MARGIN) return true
    }
  }
  return false
}

export interface EnvelopeLimitsAtMass {
  /** Forward limit as an arm (the moment limit divided by the mass for a moment envelope). */
  readonly forwardArm: number
  /** Aft limit as an arm. */
  readonly aftArm: number
  /** True when the CG lies between the two limits of one envelope interval at this mass. */
  readonly inside: boolean
}

/**
 * Forward and aft envelope limit at a given mass.
 *
 * The envelope is cut by the horizontal line at `mass`; the crossings pair up into the intervals
 * in which a CG is permitted. With a non-convex envelope there can be several intervals: the
 * interval holding the CG supplies the limits, and a CG outside all of them gets the outermost
 * limits. Returns null when the mass lies outside the envelope's mass range or the envelope is
 * degenerate. Arm graphs hold arms, moment graphs hold moments; both return arm limits.
 */
export function envelopeLimitsAtMass(
  envelope: EnvelopePoint[],
  graphType: 'arm' | 'moment',
  mass: number,
  cg: { arm: number; moment: number },
): EnvelopeLimitsAtMass | null {
  if (envelope.length < 3 || !Number.isFinite(mass) || mass <= 0) return null
  const masses = envelope.map((p) => p.mass)
  const top = Math.max(...masses)
  const bottom = Math.min(...masses)
  const tolerance = 1e-9 * top
  if (mass < bottom - tolerance || mass > top + tolerance) return null
  // The crossing rule is half-open at the top edge; step just inside it, like the takeoff check.
  const cut = Math.min(mass, top * (1 - 1e-9))
  const crossings: number[] = []
  for (let i = 0, j = envelope.length - 1; i < envelope.length; j = i++) {
    const a = envelope[j]!
    const b = envelope[i]!
    if (a.mass > cut === b.mass > cut) continue
    crossings.push(a.armOrMoment + ((cut - a.mass) * (b.armOrMoment - a.armOrMoment)) / (b.mass - a.mass))
  }
  if (crossings.length < 2 || crossings.length % 2 !== 0) return null
  crossings.sort((x, y) => x - y)
  const x = graphType === 'arm' ? cg.arm : cg.moment
  let lower = crossings[0]!
  let upper = crossings[crossings.length - 1]!
  let inside = false
  for (let k = 0; k < crossings.length; k += 2) {
    if (x >= crossings[k]! && x <= crossings[k + 1]!) {
      lower = crossings[k]!
      upper = crossings[k + 1]!
      inside = true
      break
    }
  }
  const toArm = (value: number) => (graphType === 'arm' ? value : value / mass)
  return { forwardArm: toArm(lower), aftArm: toArm(upper), inside }
}
