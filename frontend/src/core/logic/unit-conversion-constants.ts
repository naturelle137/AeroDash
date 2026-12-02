/**
 * Unit conversion constants — single source of truth for inter-unit factors
 * used by the P1 Safety Core.
 *
 * Centralising these here prevents slow drift between independent
 * constants (e.g. two definitions of US gallons → litres in `fuel-mass.ts`
 * and `unit-normalization.ts`) under future precision updates.
 *
 * Pure literal exports — no framework dependencies. P1 Safety Core.
 */


/** 1 US liquid gallon = 3.785411784 L exactly (NIST). */
export const US_GAL_TO_L = 3.785411784 as const

/** 1 Imperial gallon = 4.54609 L exactly (UK Weights and Measures Act 1985). */
export const IMP_GAL_TO_L = 4.54609 as const

/** 1 lb = 0.45359237 kg exactly (international avoirdupois pound). */
export const LB_TO_KG = 0.45359237 as const

/** 1 in = 0.0254 m exactly (international inch). */
export const IN_TO_M = 0.0254 as const

/** 1 ft = 0.3048 m exactly. */
export const FT_TO_M = 0.3048 as const

/** 1 international mile = 1609.344 m exactly; 1 kt = 1852 m/h exactly. */
export const MPH_TO_KT = 1609.344 / 1852

/** 1 nautical mile = 1852 m exactly; 1 international mile = 1609.344 m exactly. */
export const NM_TO_M = 1852 as const
export const MI_TO_M = 1609.344 as const

/** 1 inHg = 3386.389 Pa (conventional mercury density 13595.1 kg/m³, g = 9.80665 m/s²). */
export const INHG_TO_HPA = 33.86389 as const

/** 1 mmHg = 133.322387415 Pa (conventional). */
export const MMHG_TO_HPA = 1.33322387415 as const
