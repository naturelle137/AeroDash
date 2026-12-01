/**
 * Conservative display rounding for AeroDash.
 *
 * Per REQ-UQ-004: mass and required distances round UP (Math.ceil),
 * fuel/endurance values round DOWN (Math.floor).
 *
 * Pure mathematical functions. P1 Safety Core.
 *
 * @see REQ-UQ-004
 */


/** Removes binary representation noise (0.3 * 10 = 3.0000000000000004) before ceil/floor. */
function snapScaled(scaled: number): number {
  return Number(scaled.toPrecision(12))
}

/**
 * Apply conservative upward rounding to a mass or distance value and
 * format it to the specified number of decimal places.
 *
 * The value is scaled to the desired decimal place, rounded up (ceil),
 * then scaled back. This ensures the displayed value is never less than
 * the calculated value (pessimistic / conservative).
 *
 * @param value - Value in SI units.
 * @param decimals - Number of decimal places in the output string.
 * @returns Formatted string with conservative (ceil) rounding.
 */
export function formatMassConservative(value: number, decimals: number = 1): string {
  const factor = Math.pow(10, decimals)
  return (Math.ceil(snapScaled(value * factor)) / factor).toFixed(decimals)
}

/**
 * Apply conservative downward rounding to a fuel or endurance value and
 * format it to the specified number of decimal places.
 *
 * The value is scaled to the desired decimal place, rounded down (floor),
 * then scaled back. This ensures the displayed value is never greater than
 * the calculated value (pessimistic / conservative).
 *
 * @param value - Value in SI units.
 * @param decimals - Number of decimal places in the output string.
 * @returns Formatted string with conservative (floor) rounding.
 */
export function formatFuelConservative(value: number, decimals: number = 1): string {
  const factor = Math.pow(10, decimals)
  return (Math.floor(snapScaled(value * factor)) / factor).toFixed(decimals)
}

/**
 * Like {@link formatMassConservative}, but a positive value below one display
 * step is shown as `<0.1` (for one decimal) instead of a rounded figure.
 */
export function formatMassConservativeNonZero(value: number, decimals: number = 1): string {
  return belowStep(value, decimals) ?? formatMassConservative(value, decimals)
}

/**
 * Like {@link formatFuelConservative}, but a positive value that would floor
 * to zero is shown as `<0.1` (for one decimal) rather than `0.0`.
 */
export function formatFuelConservativeNonZero(value: number, decimals: number = 1): string {
  return belowStep(value, decimals) ?? formatFuelConservative(value, decimals)
}

function belowStep(value: number, decimals: number): string | null {
  const step = 1 / Math.pow(10, decimals)
  return value > 0 && snapScaled(value) < step ? `<${step.toFixed(decimals)}` : null
}

/**
 * Format a mass limit (e.g. MTOM) rounded DOWN so a displayed limit never
 * suggests more permissible mass than the entered limit.
 *
 * @param value - Limit in SI units.
 * @param decimals - Number of decimal places in the output string.
 * @returns Formatted string with floor rounding.
 */
export function formatMassLimitConservative(value: number, decimals: number = 1): string {
  return formatFuelConservative(value, decimals)
}

/**
 * Format an arm or moment value (CG position) to the specified decimal
 * places using standard rounding (not conservative).
 *
 * @param value - Arm or moment value.
 * @param decimals - Number of decimal places (default 3 for metres).
 * @returns Formatted string.
 */
export function formatArm(value: number, decimals: number = 3): string {
  return value.toFixed(decimals)
}

/**
 * Return the display decimal precision for a given unit symbol.
 *
 * Policy (REQ-UQ-003):
 *   - m   → 3 (physical resolution ~1 mm)
 *   - cm  → 1
 *   - mm  → 0
 *   - in  → 2
 *   - kg, lb, L, gal → 1
 *   - All other units → 1 (safe default)
 */
export function getDecimalPrecision(unit: string): number {
  switch (unit) {
    case 'm':
      return 3
    case 'cm':
      return 1
    case 'mm':
      return 0
    case 'in':
      return 2
    case 'kg':
    case 'lb':
    case 'L':
    case 'gal':
      return 1
    default:
      return 1
  }
}
