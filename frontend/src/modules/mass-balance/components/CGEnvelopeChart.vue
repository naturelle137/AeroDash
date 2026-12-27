<script setup lang="ts">
import { computed } from 'vue'
import type { ArmUnit, MassUnit } from '@/core/domain/units'
import { formatMassConservative } from '@/core/logic/display-rounding'
import {
  armToDisplay,
  massToDisplay,
  momentToDisplay,
  momentUnitLabel,
} from '@/core/logic/mb-display-units'
import type {
  MathCoreResult,
  EnvelopePoint,
} from '@/modules/mass-balance/stores/mass-balance.types'
import InfoPopover from '@/shared/components/InfoPopover.vue'
import { localizeNumberText as loc } from '@/shared/i18n/number-text'
import { useI18n } from '@/shared/i18n/translate'

const props = defineProps<{
  print?: boolean
  /** Label units only; geometry stays SI. Default kg and m. */
  massUnit?: MassUnit
  armUnit?: ArmUnit
  result: MathCoreResult | null
  tripArrival?: { arm: number; moment: number; mass: number } | null
  envelope: EnvelopePoint[]
  graphType: 'arm' | 'moment'
  severity: 'success' | 'warning' | 'critical' | null
}>()

const { t } = useI18n()

const massUnitOf = computed(() => props.massUnit ?? 'kg')
const armUnitOf = computed(() => props.armUnit ?? 'm')

// ─── SVG layout constants ──────────────────────────────────────────────────

const SVG_W = 600
const SVG_H = 400
const PAD = { top: 25, right: 25, bottom: 45, left: 60 }
const PLOT_W = SVG_W - PAD.left - PAD.right
const PLOT_H = SVG_H - PAD.top - PAD.bottom
const POINT_R = 5
const CROSS_R = 6

// ─── Coordinate helpers ────────────────────────────────────────────────────

function xValOf(pt: { arm: number; moment: number }): number {
  return props.graphType === 'moment' ? pt.moment : pt.arm
}

/**
 * Collects all renderable data points for auto-scaling.
 * MigrationPoint carries both `arm` and `moment` so the path contributes
 * to bounds in either graph mode.
 */
const dataPoints = computed((): { x: number; y: number }[] => {
  const pts: { x: number; y: number }[] = props.envelope.map((ep) => ({
    x: ep.armOrMoment,
    y: ep.mass,
  }))

  if (props.result) {
    const cgs = [
      props.result.zeroFuelCenterOfGravityPoint,
      props.result.takeoffCenterOfGravityPoint,
      props.result.landingCenterOfGravityPoint,
    ]
    for (const cp of cgs) pts.push({ x: xValOf(cp), y: cp.mass })

    for (const mp of props.result.migrationPath) {
      pts.push({ x: xValOf(mp), y: mp.mass })
    }
    for (const seq of props.result.burnPaths ?? []) {
      for (const mp of seq.points) pts.push({ x: xValOf(mp), y: mp.mass })
    }
    for (const rp of props.result.burnDownRegion ?? []) pts.push({ x: rp.x, y: rp.mass })
  }

  if (props.result && props.tripArrival) pts.push({ x: xValOf(props.tripArrival), y: props.tripArrival.mass })
  return pts
})

const bounds = computed(() => {
  const pts = dataPoints.value
  if (pts.length === 0) return { xMin: 0, xMax: 1, yMin: 0, yMax: 1 }

  let xMin = Infinity
  let xMax = -Infinity
  let yMin = Infinity
  let yMax = -Infinity
  for (const { x, y } of pts) {
    if (x < xMin) xMin = x
    if (x > xMax) xMax = x
    if (y < yMin) yMin = y
    if (y > yMax) yMax = y
  }

  const xPad = (xMax - xMin || 1) * 0.1
  const yPad = (yMax - yMin || 1) * 0.1
  return {
    xMin: xMin - xPad,
    xMax: xMax + xPad,
    yMin: yMin - yPad,
    yMax: yMax + yPad,
  }
})

function sx(v: number): number {
  const { xMin, xMax } = bounds.value
  return PAD.left + ((v - xMin) / (xMax - xMin)) * PLOT_W
}

function sy(v: number): number {
  const { yMin, yMax } = bounds.value
  return PAD.top + PLOT_H - ((v - yMin) / (yMax - yMin)) * PLOT_H
}

// ─── Axis ticks ────────────────────────────────────────────────────────────

function niceTicks(min: number, max: number, target = 6): number[] {
  const range = max - min
  if (range <= 0) return [min]
  const rough = range / (target - 1)
  const exp = Math.floor(Math.log10(rough))
  const base = 10 ** exp
  const frac = rough / base
  const nice = frac < 1.5 ? 1 : frac < 3.5 ? 2 : frac < 7.5 ? 5 : 10
  const step = nice * base
  const start = Math.ceil(min / step) * step
  const ticks: number[] = []
  for (let v = start; v <= max + step * 0.01; v += step) ticks.push(v)
  return ticks
}

function fmtTick(v: number, step: number): string {
  const s = Math.abs(step)
  if (s >= 0.995) return loc(v.toFixed(0))
  if (s >= 0.0995) return loc(v.toFixed(1))
  if (s >= 0.00995) return loc(v.toFixed(2))
  return loc(v.toFixed(3))
}

// Display units per SI unit; ticks are nice numbers in display units and are
// placed at their SI position, so plotted geometry is unchanged.
const xPerSi = computed(() =>
  props.graphType === 'moment'
    ? momentToDisplay(1, massUnitOf.value, armUnitOf.value)
    : armToDisplay(1, armUnitOf.value),
)
const yPerSi = computed(() => massToDisplay(1, massUnitOf.value))

function displayTicks(min: number, max: number, perSi: number): { v: number; si: number }[] {
  return niceTicks(min * perSi, max * perSi).map((v) => ({ v, si: v / perSi }))
}

const xTicks = computed(() => displayTicks(bounds.value.xMin, bounds.value.xMax, xPerSi.value))
const yTicks = computed(() => displayTicks(bounds.value.yMin, bounds.value.yMax, yPerSi.value))
const xStep = computed(() => (xTicks.value.length >= 2 ? xTicks.value[1]!.v - xTicks.value[0]!.v : 1))
const yStep = computed(() => (yTicks.value.length >= 2 ? yTicks.value[1]!.v - yTicks.value[0]!.v : 1))

// ─── Derived SVG geometry ──────────────────────────────────────────────────

const envelopePts = computed(() =>
  props.envelope.map((ep) => `${sx(ep.armOrMoment)},${sy(ep.mass)}`).join(' '),
)

const cgMarkers = computed(() => {
  if (!props.result) return null
  const r = props.result

  const zfmX = sx(xValOf(r.zeroFuelCenterOfGravityPoint))
  const zfmY = sy(r.zeroFuelCenterOfGravityPoint.mass)
  const tomX = sx(xValOf(r.takeoffCenterOfGravityPoint))
  const tomY = sy(r.takeoffCenterOfGravityPoint.mass)
  const lmX = sx(xValOf(r.landingCenterOfGravityPoint))
  const lmY = sy(r.landingCenterOfGravityPoint.mass)

  // When two CG points are within PROX pixels on screen, their labels would
  // overlap at the default offsets. Stagger the vertically-adjacent labels so
  // ZFM, TOM, and TE remain legible even for aircraft with no CG migration
  // (electric, or combustion with a full-burn start that leaves CG unchanged).
  const PROX = 12
  const tomNearZfm = Math.hypot(tomX - zfmX, tomY - zfmY) < PROX

  return [
    { key: 'zfm', cx: zfmX, cy: zfmY, label: 'ZFM', labelDy: -10 },
    { key: 'tom', cx: tomX, cy: tomY, label: 'TOM', labelDy: tomNearZfm ? -24 : -10 },
    { key: 'lm', cx: lmX, cy: lmY, label: 'TE', labelDy: 16 },
  ]
})

/** SVG marker length in user-space pixels — matches markerWidth on #cg-arrow. */
const ARROW_LENGTH_PX = 8
/** Below this on-screen path length, the arrowhead is suppressed. The line
 *  itself is still drawn — a very short migration is still information — but
 *  the arrowhead is withheld until the line has enough trailing length to
 *  read as a clear directional cue rather than a stray glyph. 3× the arrow
 *  length guarantees the line is visibly longer than the arrowhead before
 *  the arrow starts painting. */
const ARROW_MIN_PX = ARROW_LENGTH_PX * 3

const migrationLengthPx = computed(() => {
  if (!props.result || props.result.migrationPath.length < 2) {
    return 0
  }
  let total = 0
  const path = props.result.migrationPath
  for (let i = 1; i < path.length; i++) {
    const dx = sx(xValOf(path[i]!)) - sx(xValOf(path[i - 1]!))
    const dy = sy(path[i]!.mass) - sy(path[i - 1]!.mass)
    total += Math.hypot(dx, dy)
  }
  return total
})

const migrationD = computed(() => {
  if (!props.result || props.result.migrationPath.length < 2) {
    return null
  }
  return props.result.migrationPath
    .map((mp, i) => `${i === 0 ? 'M' : 'L'}${sx(xValOf(mp))},${sy(mp.mass)}`)
    .join(' ')
})

/** Further burn sequences beyond the first (drawn as `migrationD`), each its own line. */
const otherSequenceDs = computed(() =>
  (props.result?.burnPaths ?? [])
    .slice(1)
    .filter((seq) => seq.points.length >= 2)
    .map((seq) => ({
      name: seq.sequenceName,
      d: seq.points.map((mp, i) => `${i === 0 ? 'M' : 'L'}${sx(xValOf(mp))},${sy(mp.mass)}`).join(' '),
    })),
)

/** Drawing aid only: convex, so it may cover positions no sequence reaches. Needs ≥3 points. */
const regionPts = computed(() => {
  const region = props.result?.burnDownRegion ?? []
  return region.length >= 3 ? region.map((p) => `${sx(p.x)},${sy(p.mass)}`).join(' ') : null
})

const sequenceNames = computed(() => (props.result?.burnPaths ?? []).map((seq) => seq.sequenceName))
const multiSequence = computed(() => sequenceNames.value.length >= 2)

/** Name tag at the first point after takeoff, so each sequence is identifiable without colour. */
const sequenceLabels = computed(() =>
  multiSequence.value
    ? (props.result?.burnPaths ?? []).flatMap((seq, i) => {
        const p = seq.points[1]
        return p
          ? [{ name: seq.sequenceName, x: sx(xValOf(p)), y: sy(p.mass), dy: i % 2 === 0 ? 14 : -8 }]
          : []
      })
    : [],
)

const showMigrationArrow = computed(() => migrationLengthPx.value >= ARROW_MIN_PX)

// ─── Severity-driven palette ───────────────────────────────────────────────

const isCritical = computed(() => props.severity === 'critical')
const isNeutral = computed(() => props.severity === null)

const palette = computed(() => {
  switch (props.severity) {
    case 'critical':
      return {
        pt: 'var(--chart-critical)',
        line: 'var(--chart-critical)',
        envFill: props.print ? 'url(#print-cg-crosshatch)' : 'url(#cg-crosshatch)',
        envFillOpacity: 1,
        envStroke: 'var(--chart-critical)',
      }
    case 'warning':
      return {
        pt: 'var(--chart-warning)',
        line: 'var(--chart-warning)',
        envFill: 'var(--chart-warning)',
        envFillOpacity: 0.12,
        envStroke: 'var(--chart-warning)',
      }
    // Calculated inside the entered envelope: deliberately neutral (no green
    // clearance cue), but solid and darker than the dashed pending state.
    case 'success':
      return {
        pt: 'var(--chart-inside-pt)',
        line: 'var(--chart-inside-line)',
        envFill: 'var(--chart-inside-stroke)',
        envFillOpacity: 0.12,
        envStroke: 'var(--chart-inside-stroke)',
      }
    default:
      return {
        pt: 'var(--chart-pending-pt)',
        line: 'var(--chart-pending-line)',
        envFill: 'var(--chart-pending-stroke)',
        envFillOpacity: 0.08,
        envStroke: 'var(--chart-pending-stroke)',
      }
  }
})

const pathDash = computed(() => (isCritical.value ? '6,4' : isNeutral.value ? '4,3' : 'none'))
/** With several sequences, alternate dash styles so the paths differ by pattern, not only by label. */
function dashOf(index: number): string {
  return multiSequence.value && index % 2 === 1 ? '10,3,2,3' : pathDash.value
}
const pathStroke = computed(() => (isCritical.value ? 3 : 2))

// ─── Colour-independent severity signalling ─────────────────────────────────
// DES-UX §3.3: colour must never be the sole differentiator of a safety
// state. Each severity maps to a distinct marker SHAPE so success, WARNING, and
// CRITICAL stay tellable apart under cockpit glare and for colour-blind
// pilots — not just by hue:
//   success / neutral → circle ·  warning → triangle (▲) ·  critical → cross (×)
const TRI_R = 7

const markerShape = computed<'cross' | 'triangle' | 'circle'>(() =>
  props.severity === 'critical' ? 'cross'
  : props.severity === 'warning' ? 'triangle'
  : 'circle',
)

/** Equilateral upward "caution" triangle (circumradius TRI_R) centred on (cx, cy). */
function trianglePoints(cx: number, cy: number): string {
  const dx = TRI_R * 0.866
  const dy = TRI_R * 0.5
  return `${cx},${cy - TRI_R} ${cx + dx},${cy + dy} ${cx - dx},${cy + dy}`
}

// Inputs are SI: the store normalizes the envelope and results before charting.
const xAxisLabel = computed(() =>
  props.graphType === 'moment'
    ? t('mbp.chart.xMoment', { unit: momentUnitLabel(massUnitOf.value, armUnitOf.value) })
    : t('mbp.chart.xArm', { unit: armUnitOf.value }),
)

// ─── Accessibility ─────────────────────────────────────────────────────────

const ariaLabel = computed(() => {
  if (props.envelope.length === 0) return t('mbp.chart.none')
  if (!props.result) return t('mbp.chart.awaiting')
  const tag = t(
    props.severity === 'critical' ? 'mbp.chart.tag.critical'
    : props.severity === 'warning' ? 'mbp.chart.tag.warning'
    : props.severity === 'success' ? 'mbp.chart.tag.success'
    : 'mbp.chart.tag.pending',
  )
  const region = multiSequence.value ? t('mbp.chart.region', { names: sequenceNames.value.join(', ') }) : ''
  const arrival = props.tripArrival ? t('mbp.chart.arrival') : ''
  const mass = loc(formatMassConservative(massToDisplay(props.result.takeoffCenterOfGravityPoint.mass, massUnitOf.value), 1))
  return t('mbp.chart.main', { tag, arrival, mass, unit: massUnitOf.value, region })
})
</script>

<template>
  <!-- No envelope data → placeholder -->
  <div
    v-if="envelope.length === 0"
    class="chart-placeholder"
    role="img"
    :aria-label="t('mbp.chart.none')"
  >
    <p>{{ t('mbp.chart.noAircraft') }}</p>
  </div>

  <!-- Chart -->
  <div v-else class="chart-wrapper">
    <svg
      :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
      :class="['cg-chart', { 'cg-chart--print': print }]"
      role="img"
      :aria-label="ariaLabel"
      preserveAspectRatio="xMidYMid meet"
    >
      <!-- ─── Defs ──────────────────────────────────────────────────────── -->
      <defs>
        <!-- CRITICAL fill: a dense, true crosshatch (two perpendicular line
             sets, 5px tile, raised opacity). Pattern-fills the breach so it
             reads as unsafe in monochrome / colour-blind / glare conditions,
             independent of the red hue (DES-UX §3.3). -->
        <pattern
          :id="print ? 'print-cg-crosshatch' : 'cg-crosshatch'"
          patternUnits="userSpaceOnUse"
          width="5"
          height="5"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="5" :stroke="palette.envStroke" stroke-width="1.2" opacity="0.4" />
          <line x1="0" y1="0" x2="5" y2="0" :stroke="palette.envStroke" stroke-width="1.2" opacity="0.4" />
        </pattern>
        <!-- Burn-down region: sparse single-direction hatch, distinct from the critical crosshatch. -->
        <pattern
          :id="print ? 'print-cg-burn-region' : 'cg-burn-region'"
          patternUnits="userSpaceOnUse"
          width="8"
          height="8"
          patternTransform="rotate(-45)"
        >
          <line x1="0" y1="0" x2="0" y2="8" :stroke="palette.line" stroke-width="1" opacity="0.5" />
        </pattern>
        <marker :id="print ? 'print-cg-arrow' : 'cg-arrow'" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
          <polygon points="0,0 8,3 0,6" :fill="palette.line" />
        </marker>
      </defs>

      <!-- ─── Grid ──────────────────────────────────────────────────────── -->
      <g class="grid" aria-hidden="true">
        <line
          v-for="t in xTicks"
          :key="'gx' + t.v"
          :x1="sx(t.si)"
          :y1="PAD.top"
          :x2="sx(t.si)"
          :y2="PAD.top + PLOT_H"
        />
        <line
          v-for="t in yTicks"
          :key="'gy' + t.v"
          :x1="PAD.left"
          :y1="sy(t.si)"
          :x2="PAD.left + PLOT_W"
          :y2="sy(t.si)"
        />
      </g>

      <!-- ─── Axes ─────────────────────────────────────────────────────── -->
      <g class="axes" aria-hidden="true">
        <line :x1="PAD.left" :y1="PAD.top" :x2="PAD.left" :y2="PAD.top + PLOT_H" />
        <line
          :x1="PAD.left"
          :y1="PAD.top + PLOT_H"
          :x2="PAD.left + PLOT_W"
          :y2="PAD.top + PLOT_H"
        />
      </g>

      <!-- ─── Tick labels ──────────────────────────────────────────────── -->
      <g class="tick-labels" aria-hidden="true">
        <g v-for="t in xTicks" :key="'xt' + t.v">
          <line
            :x1="sx(t.si)"
            :y1="PAD.top + PLOT_H"
            :x2="sx(t.si)"
            :y2="PAD.top + PLOT_H + 4"
            class="tick-mark"
          />
          <text :x="sx(t.si)" :y="PAD.top + PLOT_H + 17" text-anchor="middle" class="tick-text">
            {{ fmtTick(t.v, xStep) }}
          </text>
        </g>

        <g v-for="t in yTicks" :key="'yt' + t.v">
          <line
            :x1="PAD.left - 4"
            :y1="sy(t.si)"
            :x2="PAD.left"
            :y2="sy(t.si)"
            class="tick-mark"
          />
          <text
            :x="PAD.left - 7"
            :y="sy(t.si)"
            text-anchor="end"
            dominant-baseline="middle"
            class="tick-text"
          >
            {{ fmtTick(t.v, yStep) }}
          </text>
        </g>
      </g>

      <!-- ─── Axis labels ──────────────────────────────────────────────── -->
      <text
        :x="PAD.left + PLOT_W / 2"
        :y="SVG_H - 4"
        text-anchor="middle"
        class="axis-label"
      >
        {{ xAxisLabel }}
      </text>
      <text
        :x="14"
        :y="PAD.top + PLOT_H / 2"
        text-anchor="middle"
        class="axis-label"
        :transform="`rotate(-90,14,${PAD.top + PLOT_H / 2})`"
      >
        {{ t('mbp.chart.yMass', { unit: massUnitOf }) }}
      </text>

      <!-- ─── Envelope polygon ─────────────────────────────────────────── -->
      <polygon
        data-testid="cg-envelope-polygon"
        :points="envelopePts"
        :fill="palette.envFill"
        :fill-opacity="palette.envFillOpacity"
        :stroke="palette.envStroke"
        stroke-width="1.5"
        :opacity="isNeutral ? 0.7 : 1"
      />

      <!-- ─── Burn-down region (drawing aid, several sequences only) ───── -->
      <polygon
        v-if="regionPts"
        data-testid="cg-burn-region"
        :points="regionPts"
        :fill="print ? 'url(#print-cg-burn-region)' : 'url(#cg-burn-region)'"
        :stroke="palette.line"
        stroke-width="1"
        stroke-dasharray="1,3"
        stroke-linecap="round"
      />

      <!-- ─── Migration path ──────────────────────────────────────────── -->
      <path
        v-if="migrationD"
        :d="migrationD"
        fill="none"
        :stroke="palette.line"
        :stroke-width="pathStroke"
        :stroke-dasharray="dashOf(0)"
        :marker-end="showMigrationArrow ? (print ? 'url(#print-cg-arrow)' : 'url(#cg-arrow)') : undefined"
      />

      <path
        v-for="(seq, i) in otherSequenceDs"
        :key="seq.name"
        data-testid="cg-sequence-path"
        :d="seq.d"
        fill="none"
        :stroke="palette.line"
        :stroke-width="pathStroke"
        :stroke-dasharray="dashOf(i + 1)"
      />

      <text
        v-for="l in sequenceLabels"
        :key="'sl' + l.name"
        data-testid="cg-sequence-label"
        :x="l.x > SVG_W * 0.75 ? l.x - 8 : l.x + 8"
        :y="l.y + l.dy"
        :text-anchor="l.x > SVG_W * 0.75 ? 'end' : 'start'"
        class="point-label"
        :fill="palette.pt"
      >
        {{ l.name }}
      </text>

      <g v-if="result && tripArrival" data-testid="cg-trip-arrival-marker">
        <rect :x="sx(xValOf(tripArrival)) - 5" :y="sy(tripArrival.mass) - 5" width="10" height="10" :fill="palette.pt" />
        <text :x="sx(xValOf(tripArrival)) - 9" :y="sy(tripArrival.mass) - 12" text-anchor="end" class="point-label" :fill="palette.pt">{{ t('mbp.chart.tripArrival') }}</text>
      </g>

      <!-- ─── CG point markers ────────────────────────────────────────── -->
      <template v-if="cgMarkers">
        <template v-for="m in cgMarkers" :key="m.key">
          <!-- Critical → cross (×): boundary breach — shape independent of colour -->
          <g
            v-if="markerShape === 'cross'"
            class="cg-point-marker cg-point-marker--cross"
            :transform="`translate(${m.cx},${m.cy})`"
          >
            <line
              :x1="-CROSS_R"
              :y1="-CROSS_R"
              :x2="CROSS_R"
              :y2="CROSS_R"
              :stroke="palette.pt"
              stroke-width="2.5"
            />
            <line
              :x1="CROSS_R"
              :y1="-CROSS_R"
              :x2="-CROSS_R"
              :y2="CROSS_R"
              :stroke="palette.pt"
              stroke-width="2.5"
            />
          </g>

          <!-- Warning → triangle (▲): out-of-standard-range caution, distinct
               from the SAFE circle by shape, not just colour (DES-UX §3.3) -->
          <polygon
            v-else-if="markerShape === 'triangle'"
            class="cg-point-marker cg-point-marker--triangle"
            :points="trianglePoints(m.cx, m.cy)"
            :fill="palette.pt"
          />

          <!-- Safe / neutral → filled circle -->
          <circle
            v-else
            class="cg-point-marker cg-point-marker--circle"
            :cx="m.cx"
            :cy="m.cy"
            :r="POINT_R"
            :fill="palette.pt"
            :opacity="isNeutral ? 0.6 : 1"
          />

          <!-- Point label (always) -->
          <text
            :x="m.cx + 9"
            :y="m.cy + m.labelDy"
            class="point-label"
            :data-testid="`cg-point-label-${m.key}`"
            :fill="palette.pt"
          >
            {{ m.label }}
          </text>
        </template>
      </template>
    </svg>
    <!-- On-screen help only: never part of the Briefing Pack, its PDF or a browser print. -->
    <div v-if="!print" class="chart-help">
      <span v-if="regionPts" class="chart-help__item"><span>{{ t('mbp.chart.burnRegion') }}</span><InfoPopover term="burnDownRegion" /></span>
      <!-- Icon only: the card has a visible word budget, and the pop-over names its subject. -->
      <span class="chart-help__item chart-help__item--chart"><InfoPopover term="envelopeChart" /></span>
    </div>
  </div>
</template>

<style scoped>
.chart-wrapper {
  width: 100%;
}

/* Legend below the chart. Explanations wrap below all buttons, so opening or closing one never moves
   a button away from a tap. */
.chart-help {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 0.5rem;
  font-size: 0.875rem;
}

.chart-help__item,
.chart-help__item :deep(.info-popover) {
  display: contents;
}

.chart-help__item--chart :deep(.info-popover__button) {
  margin-left: auto;
}

.chart-help__item :deep(.info-popover__body) {
  flex-basis: 100%;
  order: 1;
}

@media print {
  .chart-help {
    display: none;
  }
}

.cg-chart {
  width: 100%;
  height: auto;
  display: block;
}

.chart-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  border: 1px dashed var(--color-border);
  border-radius: 0.5rem;
  color: var(--color-text-secondary);
  font-size: 0.875rem;
}

.grid line {
  stroke: var(--chart-grid);
  stroke-width: 0.5;
}

.axes line {
  stroke: var(--chart-axis);
  stroke-width: 1;
}

.tick-mark {
  stroke: var(--chart-axis);
  stroke-width: 1;
}

.tick-text {
  font-size: 10px;
  fill: var(--chart-tick-text);
  font-family: inherit;
}

.axis-label {
  font-size: 11px;
  fill: var(--chart-label);
  font-family: inherit;
}

.point-label {
  font-size: 10px;
  font-weight: 600;
  font-family: inherit;
}

@media screen and (max-width: 600px) {
  .chart-help { margin-top: -0.75rem; }
}
</style>
