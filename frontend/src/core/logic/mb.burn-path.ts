/**
 * Burn-sequence CG paths for Mass & Balance. P1 Safety Core.
 * Each named sequence is its own path: takeoff → tank-transition points → landing.
 */
import type { MigrationPoint } from '../domain/mass-balance.math-types'
import type { ArmLookupEntry } from '../domain/aircraft.types'
import { interpolateMomentStrict } from './mb.arm-lookup'

export interface ResolvedFuelTank {
  mass: number
  unusableFuel: number
  arm: number | null
  armLookup: ArmLookupEntry[]
  usableMass: number
  usableMoment: number
  burnSequences: { sequenceName: string; ordinalPosition: number }[]
}

/** One burn leg as a polyline in (mass, moment); each piece is exactly linear. */
export interface BurnLeg {
  /** Vertices in (mass, moment), start and end included. */
  vertices: { mass: number; moment: number }[]
}

export interface BurnPath {
  /** Null for the implicit takeoff → landing path of an aircraft without named sequences. */
  sequenceName: string | null
  waypoints: MigrationPoint[]
  legs: BurnLeg[]
}

interface State {
  mass: number
  moment: number
}

/**
 * Burn `drained` tanks together from `start` to `end`. A fixed-arm tank loses moment
 * linearly with mass; a lookup tank loses F(q0) − F(q), piecewise linear between table
 * entries. Splitting at every table entry therefore yields exactly linear pieces.
 */
function burnLeg(start: State, end: State, drained: ResolvedFuelTank[]): BurnLeg {
  const fractions = new Set<number>([0, 1])
  for (const tank of drained) {
    if (tank.armLookup.length === 0 || tank.usableMass <= 0) continue
    for (const entry of tank.armLookup) {
      const s = 1 - (entry.massOrVolume - tank.unusableFuel) / tank.usableMass
      if (s > 0 && s < 1) fractions.add(s)
    }
  }
  const burned = drained.reduce((sum, tank) => sum + tank.usableMass, 0)
  const vertices = [...fractions]
    .sort((a, b) => a - b)
    .map((s) => {
      if (s === 0) return { ...start }
      if (s === 1) return { ...end }
      let moment = start.moment
      for (const tank of drained) {
        if (tank.usableMass <= 0) continue
        if (tank.armLookup.length === 0) {
          moment -= tank.arm! * tank.usableMass * s
          continue
        }
        const total = tank.unusableFuel + tank.usableMass
        const quantity = Math.min(total, tank.unusableFuel + tank.usableMass * (1 - s))
        const at = interpolateMomentStrict(quantity, tank.armLookup)
        const full = interpolateMomentStrict(total, tank.armLookup)
        /* v8 ignore next 3 -- @preserve */
        if (at === null || full === null) {
          throw new Error('CRITICAL DOMAIN ERROR: burn path left the fuel lookup table.')
        }
        moment -= full - at
      }
      return { mass: start.mass - burned * s, moment }
    })
  return { vertices }
}

/**
 * Builds one path per named sequence (or the single implicit path when none exists).
 * Tanks outside a sequence are burned together with its last tank on the final leg
 * because the aircraft data gives no order for them.
 */
export function buildBurnPaths(
  fuel: ResolvedFuelTank[],
  takeoff: State,
  landing: State,
): BurnPath[] {
  const names: string[] = []
  for (const tank of fuel) {
    for (const bs of tank.burnSequences) {
      if (!names.includes(bs.sequenceName)) names.push(bs.sequenceName)
    }
  }
  const point = (s: State, label?: string): MigrationPoint => ({
    arm: s.moment / s.mass,
    mass: s.mass,
    moment: s.moment,
    ...(label ? { label } : {}),
  })
  if (names.length === 0) {
    return [
      {
        sequenceName: null,
        waypoints: [],
        legs: [burnLeg(takeoff, landing, fuel)],
      },
    ]
  }

  return names.map((name) => {
    const ordinal = (tank: ResolvedFuelTank) =>
      tank.burnSequences.find((bs) => bs.sequenceName === name)!.ordinalPosition
    const ordered = fuel
      .filter((tank) => tank.burnSequences.some((bs) => bs.sequenceName === name))
      .sort((a, b) => ordinal(a) - ordinal(b))

    const waypoints: MigrationPoint[] = []
    const legs: BurnLeg[] = []
    let current: State = { ...takeoff }
    for (let i = 0; i < ordered.length - 1; i++) {
      const tank = ordered[i]!
      const next = {
        mass: current.mass - tank.usableMass,
        moment: current.moment - tank.usableMoment,
      }
      legs.push(burnLeg(current, next, [tank]))
      // Invariant: ZFM > 0 and the tanks are a subset of takeoff fuel, so mass stays positive.
      /* v8 ignore else -- @preserve */
      if (next.mass > 0) waypoints.push(point(next, `${name} #${i + 1}`))
      current = next
    }
    const last = ordered.slice(ordered.length - 1)
    const rest = fuel.filter((tank) => !ordered.includes(tank))
    legs.push(burnLeg(current, landing, [...last, ...rest]))
    return { sequenceName: name, waypoints, legs }
  })
}

/** Points per linear (mass, moment) piece when it is curved in the chart axes. */
const CURVE_SAMPLES = 32

function cross(o: Vertex, a: Vertex, b: Vertex): number {
  return (a.x - o.x) * (b.mass - o.mass) - (a.mass - o.mass) * (b.x - o.x)
}

interface Vertex {
  x: number
  mass: number
}

/**
 * Convex burn-down region of all named sequences in chart axes (arm or moment against mass).
 * A fixed-arm or lookup piece is linear in (mass, moment) but a curve in arm, so arm
 * graphs sample every piece. It is a drawing aid: the hull may cover positions no
 * sequence reaches and never decides a violation. Fewer than two sequences yield none.
 * Collinear or identical inputs return fewer than three points.
 */
export function buildBurnDownRegion(paths: BurnPath[], graphType: 'arm' | 'moment'): Vertex[] {
  if (paths.filter((p) => p.sequenceName !== null).length < 2) return []
  const samples = graphType === 'arm' ? CURVE_SAMPLES : 1
  const pts: Vertex[] = []
  for (const path of paths) {
    for (const { vertices } of path.legs) {
      vertices.forEach((v, i) => {
        const prev = vertices[i - 1]
        for (let k = 1; prev && k < samples; k++) {
          const t = k / samples
          const mass = prev.mass + (v.mass - prev.mass) * t
          const moment = prev.moment + (v.moment - prev.moment) * t
          pts.push({ x: graphType === 'arm' ? moment / mass : moment, mass })
        }
        pts.push({ x: graphType === 'arm' ? v.moment / v.mass : v.moment, mass: v.mass })
      })
    }
  }
  pts.sort((a, b) => a.x - b.x || a.mass - b.mass)
  const unique = pts.filter((p, i) => i === 0 || p.x !== pts[i - 1]!.x || p.mass !== pts[i - 1]!.mass)
  if (unique.length < 3) return unique
  const half = (list: Vertex[]) => {
    const out: Vertex[] = []
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  return [...half(unique), ...half([...unique].reverse())]
}
