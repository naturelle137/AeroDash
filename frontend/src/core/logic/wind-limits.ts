import type { AircraftProfileWindLimit } from '../adapters/aircraft.schema'
import { windLimitToDisplay } from './unit-preferences'
import { computeWindComponents, knotsPerUnit, reconcileReferences, type WindComponentInput, type WindSpeedUnit } from './wind-components'

export function compareWindLimits(input: WindComponentInput, limits?: AircraftProfileWindLimit[], gustSource: 'pilot' | 'retrieved' = 'pilot', displayUnit?: WindSpeedUnit) {
  const steady = compare(input, limits, 'manual wind', displayUnit)
  const gust = computeWindComponents(input).status === 'valid' ? input.gustSpeed?.trim() : undefined
  return gust ? [...steady, ...compare({ ...input, windSpeed: gust }, limits, gustSource === 'retrieved' ? 'retrieved gust' : 'manual gust', displayUnit)] : steady
}

function compare(input: WindComponentInput, limits: AircraftProfileWindLimit[] | undefined, provenance: string, displayUnit?: WindSpeedUnit) {
  const result = computeWindComponents(input)
  if (result.status !== 'valid' || !limits) return []
  const speed = Number(input.windSpeed.replace(',', '.'))
  const angle = speed === 0 ? 0 : (reconcileReferences(input, Number(input.windDirection.replace(',', '.'))).direction! - Number(input.runwayHeading.replace(',', '.'))) * Math.PI / 180
  const knots = knotsPerUnit(result.unit)
  const values = { MaxTotalWind: speed * knots, MaxTailwind: Math.max(0, -speed * Math.cos(angle) * knots), MaxCrosswind: Math.abs(speed * Math.sin(angle) * knots), ...(provenance.endsWith(' gust') ? { MaxGust: speed * knots } : {}) }
  const labels = { MaxTotalWind: 'Total wind', MaxTailwind: 'Tailwind', MaxCrosswind: 'Crosswind', MaxGust: 'Gust' }
  return limits.flatMap(limit => {
    if (!(limit.component in values) || !Number.isFinite(limit.value) || limit.value < 0 || !['Limit', 'Demonstrated'].includes(limit.classification)) return []
    const component = limit.component as keyof typeof values
    const value = values[component]
    if (value === undefined || value <= limit.value + 1e-10) return []
    const severity = limit.classification === 'Limit' ? 'CRITICAL' : 'WARNING'
    return [{ id: severity === 'CRITICAL' ? 'CRIT-WX-001' : 'WARN-WX-001', severity, component, provenance, message: `${labels[component]} exceeds ${limit.classification} ${limit.value} kt${displayUnit && displayUnit !== 'kt' ? ` (${windLimitToDisplay(limit.value, displayUnit).toFixed(1)} ${displayUnit})` : ''} (${provenance}).` }]
  })
}
