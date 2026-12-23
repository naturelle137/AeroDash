import { LB_TO_KG } from '@/core/logic/unit-conversion-constants'
import type { ArmUnit, MassUnit } from '@/core/domain/units'
import type { CorrectedOperationPresentation } from '@/modules/performance/services/corrected-distances'
import type { DecisionBlock, DecisionRow, MissingInput } from '@/core/logic/decision-view'
import { formatFuelConservative, formatMassConservative } from '@/core/logic/display-rounding'
import { ARM_DISPLAY_DECIMALS, armToDisplay, massToDisplay } from '@/core/logic/mb-display-units'
import { formatFuelVolume, type FuelVolumeUnit, type LengthUnit } from '@/core/logic/unit-preferences'
import { formatFeetSuffix, formatNumber } from '@/modules/performance/services/performance-presentation'

/** Unit of the fuel row: the one the pilot entered. Kilograms when no volume density applies. */
export type FuelDisplay = { readonly unit: 'kg' } | { readonly unit: 'lb' } | { readonly unit: FuelVolumeUnit; readonly densityKgPerL: number }

export interface DecisionUnits {
  readonly mass: MassUnit
  readonly arm: ArmUnit
  readonly runwayDistance: LengthUnit
  readonly fuel: FuelDisplay
}

export type DisplayRow =
  | {
    readonly id: string
    readonly label: string
    readonly state: 'ok' | 'failing'
    readonly value: string
    /** e.g. "MTOM 1 000.0 kg" or "fwd 0.940 m – aft 1.200 m". */
    readonly limit: string
    /** e.g. "100.0 kg to spare" or "exceeds by 58 kg". */
    readonly difference: string
  }
  | { readonly id: string; readonly label: string; readonly state: 'statement-ok' | 'statement-failing'; readonly text: string }
  | { readonly id: string; readonly label: string; readonly state: 'missing'; readonly input: MissingInput; readonly text: string }

export interface DisplayBlock {
  readonly id: string
  readonly title: string
  readonly caption: readonly string[]
  readonly rows: readonly DisplayRow[]
  readonly groupNotes?: Readonly<Record<string, string>>
}

type Direction = 'up' | 'down'
const snap = (n: number) => Number(n.toPrecision(12))
const round = (n: number, decimals: number, direction: Direction) => (direction === 'up' ? formatMassConservative(n, decimals) : formatFuelConservative(n, decimals))
const grouped = (text: string) => formatNumber(Number(text), text.includes('.') ? text.split('.')[1]!.length : 0)

function massText(kg: number, unit: MassUnit, direction: Direction): string {
  return `${grouped(round(massToDisplay(kg, unit), 1, direction))} ${unit}`
}

function distanceText(m: number, unit: LengthUnit, direction: Direction): string {
  return `${grouped(round(m, 0, direction))} m${formatFeetSuffix(m, direction === 'up' ? 'up' : 'down', unit)}`
}

function fuelText(kg: number, display: FuelDisplay, direction: Direction): string {
  if (display.unit === 'kg' || display.unit === 'lb') return `${grouped(round(display.unit === 'lb' ? kg / LB_TO_KG : kg, 1, direction))} ${display.unit}`
  return formatFuelVolume(kg, display.densityKgPerL, display.unit, direction)
}

function armText(m: number, unit: ArmUnit, direction: Direction | 'nearest'): string {
  const decimals = ARM_DISPLAY_DECIMALS[unit]
  const shown = armToDisplay(m, unit)
  return `${direction === 'nearest' ? shown.toFixed(decimals) : round(shown, decimals, direction)} ${unit}`
}

type Measure = (n: number, direction: Direction) => string

/** The value that must stay beneath its limit rounds up and the limit down, so a rounded pair never reads better than the exact one. */
function pairTexts(
  value: number, limit: number, margin: number, direction: 'max' | 'min', measure: Measure,
): { value: string; limit: string; difference: string } {
  const failing = margin < 0
  const [valueRound, limitRound]: [Direction, Direction] = direction === 'max' ? ['up', 'down'] : ['down', 'up']
  const size = measure(Math.abs(margin), failing ? 'up' : 'down')
  return {
    value: measure(value, valueRound),
    limit: measure(limit, limitRound),
    difference: failing ? `${direction === 'max' ? 'exceeds by' : 'short by'} ${size}` : `${size} to spare`,
  }
}

function describeRow(row: DecisionRow, units: DecisionUnits): DisplayRow {
  switch (row.kind) {
    case 'missing':
      return { id: row.id, label: row.label, state: 'missing', input: row.input, text: `missing: ${row.input.label}` }
    case 'burn-path':
      return {
        id: row.id, label: row.label, state: row.inside ? 'statement-ok' : 'statement-failing',
        text: row.inside ? 'stays inside the envelope' : 'leaves the envelope',
      }
    case 'obstacle': {
      const { outcome } = row
      const unit = units.runwayDistance
      const label = `${row.description} ${distanceText(row.obstacleHeightM, unit, 'up')} at ${distanceText(row.pastEndM, unit, 'down')} past ${row.basis} end`
      if (outcome.kind === 'missing') return { id: row.id, label, state: 'missing', input: outcome.input, text: `missing: ${outcome.input.label}` }
      if (outcome.kind === 'within-tod') {
        return { id: row.id, label, state: 'statement-failing', text: 'inside the takeoff distance to 50 ft: no height estimate' }
      }
      // The aircraft's height rounds down and the obstacle's up, so a rounded row never reads better than the exact one.
      const margin = snap(outcome.marginM)
      const shown = outcome.above ? `+${distanceText(margin, unit, 'down')}` : `−${distanceText(-margin, unit, 'up')}`
      const text = `aircraft ≈ ${distanceText(outcome.aircraftHeightM, unit, 'down')} (ESTIMATED) · obstacle ${distanceText(row.obstacleHeightM, unit, 'up')} · ${shown}`
      return { id: row.id, label, state: outcome.above ? 'statement-ok' : 'statement-failing', text: outcome.above ? text : `${text}: not above the obstacle` }
    }
    case 'cg': {
      const { arm } = units
      const text = {
        value: armText(row.armM, arm, 'nearest'),
        limit: `fwd ${armText(row.forwardLimitM, arm, 'up')} – aft ${armText(row.aftLimitM, arm, 'down')}`,
      }
      const margin = row.failing
        ? row.armM < row.forwardLimitM ? `forward of the limit by ${armText(-row.margin, arm, 'up')}`
          : row.armM > row.aftLimitM ? `aft of the limit by ${armText(-row.margin, arm, 'up')}` : 'outside the envelope'
        : `${armText(row.margin, arm, 'down')} to the nearer limit`
      return { id: row.id, label: `${row.label}, ${massText(row.massKg, units.mass, 'up')}`, state: row.failing ? 'failing' : 'ok', ...text, difference: margin }
    }
    case 'pair': {
      const quantity = row.id === 'fuel' ? 'fuel' : row.id === 'tom' || row.id === 'landing-mass' ? 'mass' : 'distance'
      const measure: Measure = quantity === 'fuel' ? (n, d) => fuelText(n, units.fuel, d)
        : quantity === 'mass' ? (n, d) => massText(n, units.mass, d) : (n, d) => distanceText(n, units.runwayDistance, d)
      const text = pairTexts(row.value, row.limit, snap(row.margin), row.direction, measure)
      const nothingToSpare = !row.failing && row.margin === 0
      // Every addend rounds up like the total, so a rounded sum never reads lighter than the exact one.
      const parts = row.parts?.map((part) => ({ label: part.label, text: measure(part.value, 'up') }))
      // Independently rounded addends do not always add up to the rounded total.
      const displayedNumber = (value: string) => value.startsWith('<') ? NaN : Number(value.split(' ')[0]!.replace(/,/g, ''))
      const displayedSum = parts?.reduce((sum, part) => sum + displayedNumber(part.text), 0)
      const equals = displayedSum !== undefined && Number.isFinite(displayedSum) && Math.abs(displayedSum - displayedNumber(text.limit)) < 1e-8
      const limit = parts
        ? `${parts.map((part) => `${part.label} ${part.text}`).join(' + ')} ${equals ? '=' : '≈'} ${text.limit}`
        : `${row.limitLabel} ${text.limit}`
      return {
        id: row.id, label: row.label, state: row.failing ? 'failing' : 'ok', value: text.value,
        limit, difference: nothingToSpare ? 'at the limit' : text.difference,
      }
    }
  }
}

/** Display-ready blocks; the visible text and the accessible text come from this one result. */
export function describeDecisionBlocks(blocks: readonly DecisionBlock[], units: DecisionUnits): DisplayBlock[] {
  return blocks.map((block) => ({ id: block.id, title: block.title, caption: block.caption, ...(block.groupNotes ? { groupNotes: block.groupNotes } : {}), rows: block.rows.map((row) => describeRow(row, units)) }))
}

/** Carry estimate markings from each calculated distance to the paired answer using it. */
export function markEstimatedRunwayRows(
  blocks: DisplayBlock[], corrected: readonly CorrectedOperationPresentation[], alternate?: CorrectedOperationPresentation | null,
): DisplayBlock[] {
  const collect = (operations: readonly CorrectedOperationPresentation[]) => {
    const markers = new Map<string, string>()
    for (const operation of operations) {
      if (operation.status !== 'applied') continue
      for (const [index, row] of operation.rows.entries()) {
        const id = operation.operation === 'takeoff' ? (index === 0 ? 'tor' : 'tod') : (index === 0 ? 'lr' : 'ld')
        const estimates = row.factored.match(/ESTIMATED(?: \([^)]*\)| — EXTRAPOLATED \([^)]*\))?/g)
        if (estimates?.length) markers.set(id, [...new Set(estimates)].join(' · '))
      }
    }
    return markers
  }
  const byBlock = new Map([['runway', collect(corrected)], ['alternate-landing', collect(alternate ? [alternate] : [])]])
  return blocks.map(block => ({ ...block, rows: block.rows.map(row => {
    const marker = byBlock.get(block.id)?.get(row.id)
    return marker && (row.state === 'ok' || row.state === 'failing') ? { ...row, value: `${row.value} ${marker}` } : row
  }) }))
}
