import { expect } from 'vitest'

export const MIN_TOUCH_PX = 44

type Sources = Record<string, string>

function styleOf(sources: Sources, file: string): string {
  const source = sources[file] ?? ''
  expect(source, `${file}: source loaded`).toBeTruthy()
  return source.split('<style').slice(1).join('<style')
}

/**
 * Smallest declared size (px) of `property` across rules whose text matches
 * `selector`. Reads component source so a dropped declaration fails without a
 * browser; rem is converted at the 16 px root size.
 */
export function declaredSizePx(
  sources: Sources,
  file: string,
  selector: RegExp,
  property: 'min-height' | 'min-width' = 'min-height',
): number {
  const pattern = new RegExp(`(?:^|[;{\\s])${property}:\\s*([\\d.]+)(px|rem)`)
  const values = styleOf(sources, file)
    .split('}')
    .filter((rule) => selector.test(rule))
    .map((rule) => pattern.exec(rule))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => Number(m[1]) * (m[2] === 'rem' ? 16 : 1))
  expect(values.length, `${file}: ${selector} rule with ${property}`).toBeGreaterThan(0)
  return Math.min(...values)
}
