/**
 * Mass & Balance — Pinia Store.
 *
 * Central state management for the M&B module. Architecture:
 *
 *   Layer 1 — Raw input state  (stations, category, verification flags)
 *   Layer 2 — Derived getters  (totalMass, zfm, cgPosition, etc.)
 *   Layer 3 — Notification capture (replaced wholesale on every math run)
 *   Layer 4 — State machine pointer (single `evaluateState()` mutator)
 *
 * Contract:
 *   - No watchers, no deep watchers, no implicit reactive transitions.
 *   - Every public action mutates raw data, runs the math core, captures
 *     notifications, and calls evaluateState() — in that order.
 *   - evaluateState() is the ONLY function that writes to `uiState`.
 *     Exception: `LOADING` is a transitional state set explicitly by lifecycle
 *     actions (e.g. loadProfile) before async operations begin. It is never
 *     set by evaluateState() and cannot be reached through normal state
 *     resolution.
 *
 * @see docs/architecture/frontend_state_machine.md
 * @see .logs/00_next_steps.md (point 3)
 */

import { defineStore } from 'pinia'
import { toRaw } from 'vue'
import { calculateMassBalance } from '@/core/adapters/mass-balance.adapter'
import {
  normalizeMassToKg,
  normalizeArmToM,
  normalizeMomentToSI,
  parseSourceUnit,
  sourceUnitProblem,
} from '@/core/logic/unit-normalization'
import { normalizeFuelQuantityToKg, fuelKgToTankQuantity, isFuelQuantityUnit, hasMixedFuelDensity } from '@/core/logic/fuel-mass'
import { burnTaxiFuel, checkRampMass, type RampMassCheck } from '@/core/logic/taxi-fuel'
import { isKnownFuelType } from '@/core/logic/fuel-density'
import { keyed } from '@/shared/i18n/notification-text'
import { fuelInvalidInput } from '@/modules/mass-balance/stores/mass-balance-notices'
import {
  selectActiveWeighingReport,
} from '@/core/logic/weighing-report-selection'
import { requiresOccupancy, resolveStationKind } from '@/core/logic/station-kind'
import {
  fuelInputReason,
  lookupFuelViolationMessage,
} from '@/modules/mass-balance/services/lookup-fuel-input'
import type { MassUnit } from '@/core/domain/units'
import type { SessionPayload, StationPayload } from '@/core/domain/session.schema'
import type {
  MassBalanceState,
  AircraftContext,
  CategoryDefinition,
  EnvelopePoint,
  LoadPointDefinition,
  StationInput,
  Notification,
  MathCoreInput,
  MathCoreResult,
} from '@/modules/mass-balance/stores/mass-balance.types'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Same ERR-SYS-001 validation contract, with the tank name and a readable reason.
function lookupFuelNotification(tankName: string, reason: string): Notification {
  return {
    id: 'ERR-SYS-001',
    severity: 'ERROR',
    ...fuelInvalidInput(tankName, reason),
    context: 'MassBalance.Validation',
    persistent: false,
    dismissible: true,
  }
}

/** Without a field name the English text starts with "Input", so that stays the generic subject. */
function outOfRange(field: string | undefined) {
  return keyed('notif.mb.outOfRange', { field: field ?? 'Input' })
}

function weighingNotice(selection: Exclude<ReturnType<typeof selectActiveWeighingReport>, { status: 'active' }>) {
  switch (selection.status) {
    case 'none':
      return keyed('notif.mb.weighing.none')
    case 'not-yet-valid':
      return keyed('notif.mb.weighing.notYetValid', { date: selection.firstValidFrom })
    case 'ambiguous':
      return keyed('notif.mb.weighing.ambiguous', { date: selection.validFrom })
    case 'invalid-date':
      return keyed('notif.mb.weighing.invalidDate')
  }
}

function stationLimitNotification(stationIndex: number | undefined): Notification {
  return {
    id: 'WARN-MB-005',
    severity: 'WARNING',
    ...keyed('notif.mb.stationLimit', { index: stationIndex ?? '' }),
    context: 'MassBalance.Stations',
    persistent: false,
    dismissible: true,
  }
}

function deriveMandatory(lp: LoadPointDefinition, weight: number): boolean {
  const kind = resolveStationKind(lp)
  return kind !== 'fuel' && !(kind === 'occupant' && !requiresOccupancy(lp) && weight === 0)
}

/** The planned taxi and run-up fuel, as Fuel & Endurance resolves the pilot's entry. */
export type TaxiFuel = { readonly status: 'none' | 'invalid' } | { readonly status: 'ok'; readonly kg: number }
/** The one input that keeps the planned taxi fuel from being taken out of the tanks. */
export type TaxiBlocker = 'taxi fuel' | 'burn sequence' | 'fuel tank data'

const NO_TAXI: TaxiFuel = { status: 'none' }

/** A station as it is persisted: an empty or rejected entry (NaN) is stored as null, never as a number. */
export function stationPayload(s: StationInput): StationPayload {
  return {
    index: s.index,
    weight: Number.isFinite(s.weight) ? s.weight : null,
    touched: s.touched,
    verified: s.verified,
    ...(s.imported ? { imported: true } : {}),
    ...(s.estimated ? { estimated: true } : {}),
  }
}

/**
 * The calculation input for the given stations: every quantity normalized to SI. A tank of an
 * unknown fuel type adds its warning to `fuelFallbackNotes`.
 */
function assembleMathInput(
  { aircraft, catDef, envelope }: { aircraft: AircraftContext; catDef: CategoryDefinition; envelope: EnvelopePoint[] },
  activeReport: { basicEmptyMass: number; emptyCg: number },
  stations: readonly StationInput[],
  fuelFallbackNotes: Notification[] = [],
): MathCoreInput {
  const { massUnit: profileMassUnit, armUnit } = parseSourceUnit(aircraft.sourceUnit)!

  // Normalize an armLookup table (mass/volume axis → kg via the station's
  // unit; moment → kg·m via the profile sourceUnit mass × length).
  const normalizeArmLookup = (
    entries: { massOrVolume: number; moment: number }[],
    massToKg: (v: number) => number,
  ) =>
    entries.map((e) => ({
      massOrVolume: massToKg(e.massOrVolume),
      moment: normalizeMomentToSI(e.moment, profileMassUnit, armUnit),
    }))

  return {
    stations: stations
      .filter((s) => {
        const def = aircraft.loadPoints[s.index]
        return def && def.fuelTank === null
      })
      .map((s) => {
        const def = aircraft.loadPoints[s.index]!
        const massUnit = (def.unit || profileMassUnit) as MassUnit
        return {
          index: s.index,
          mass: normalizeMassToKg(s.weight, massUnit),
          arm: def.arm !== null ? normalizeArmToM(def.arm, armUnit) : null,
          armLookup: normalizeArmLookup(def.armLookup, (v) => normalizeMassToKg(v, massUnit)),
        }
      }),
    basicEmptyMass: normalizeMassToKg(activeReport.basicEmptyMass, profileMassUnit),
    emptyCenterOfGravity: normalizeArmToM(activeReport.emptyCg, armUnit),
    maxTakeoffMass: normalizeMassToKg(catDef.maxTakeoffMass, profileMassUnit),
    maxZeroFuelMass:
      catDef.maxZeroFuelMass !== null
        ? normalizeMassToKg(catDef.maxZeroFuelMass, profileMassUnit)
        : null,
    envelope,
    graphType: catDef.graphType,
    fuelStations: stations
      .filter((_s) => {
        const def = aircraft.loadPoints[_s.index]
        return def && def.fuelTank !== null
      })
      .map((s) => {
        const def = aircraft.loadPoints[s.index]!
        const ft = def.fuelTank!
        // Fuel tanks may be expressed in volume (L, USG, IMPgal) or mass
        // (kg, lb). normalizeFuelQuantityToKg converts either into kg using
        // the density of the tank's first permissible fuel type — a volume
        // input must go through fuel-density conversion, not through the
        // mass-only normalizeMassToKg which silently treats 'L' as 'kg'
        // (H-002 — fuel unit confusion).
        const rawUnit = def.unit || profileMassUnit
        const fuelUnit = isFuelQuantityUnit(rawUnit) ? rawUnit : (profileMassUnit as MassUnit)
        const permissible = ft.permissibleFuelTypes

        // Fail-closed: if the tank's first permissible fuel type is not
        // canonical, the density used would be the silent fallback. Warn.
        const primaryFuel = permissible[0]
        if (primaryFuel === undefined || !isKnownFuelType(primaryFuel)) {
          fuelFallbackNotes.push({
            id: 'WARN-FE-002',
            severity: 'WARNING',
            ...(primaryFuel ? keyed('notif.mb.unknownFuelNamed', { fuel: primaryFuel }) : keyed('notif.mb.unknownFuel')),
            context: 'FuelEndurance.Density',
            persistent: false,
            dismissible: true,
          })
        }

        return {
          index: s.index,
          mass: normalizeFuelQuantityToKg(s.weight, fuelUnit, permissible),
          arm: def.arm !== null ? normalizeArmToM(def.arm, armUnit) : null,
          armLookup: normalizeArmLookup(def.armLookup, (v) =>
            normalizeFuelQuantityToKg(v, fuelUnit, permissible),
          ),
          unusableFuel: normalizeFuelQuantityToKg(ft.unusableFuel, fuelUnit, permissible),
          burnSequences: ft.burnSequences,
        }
      }),
  }
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export interface FuelRangeBase {
  input: MathCoreInput
  maxRampMassKg: number | null
  maxLandingMassKg: number | null
  overloadedStation: number | null
}

interface DemoOriginal {
  activeCategory: string | null
  stations: StationInput[]
  notifications: Notification[]
  lastResult: MathCoreResult | null
  uiState: MassBalanceState
  taxiBurn: TankAfterTaxi[]
  taxiBlocker: TaxiBlocker | null
  rampCheck: RampMassCheck | null
}

/** What a reset leaves at a station: the profile default, in a fuel tank at least the unusable fuel. */
export function resetQuantity(loadPoint: AircraftContext['loadPoints'][number] | undefined): number {
  return Math.max(loadPoint?.defaultQuantity ?? 0, loadPoint?.fuelTank?.unusableFuel ?? 0)
}

/** A tank's load after taxi, in the tank's own unit, and the mass and moment taxi took out of it. */
interface TankAfterTaxi {
  index: number
  quantity: number
  burnedKg: number
}

export const useMassBalanceStore = defineStore('massBalance', {
  // ═══════════════════════════════════════════════════════════════════════════
  // Layer 1 — Raw Input State
  // ═══════════════════════════════════════════════════════════════════════════

  state: () => ({
    /** State machine pointer. Only `evaluateState()` may write this. */
    uiState: 'INITIAL' as MassBalanceState,

    /** Loaded aircraft profile context (null when INITIAL). */
    aircraft: null as AircraftContext | null,

    /** Currently selected certification category key (e.g. "Normal"). */
    activeCategory: null as string | null,

    /** Per-station user inputs. One entry per available LoadPoint. */
    stations: [] as StationInput[],

    /** Notifications from the last math-core run. Replaced wholesale. */
    notifications: [] as Notification[],

    /** Last computed math result (null before first calculation). */
    lastResult: null as MathCoreResult | null,

    /** Taxi fuel as last reported by Fuel & Endurance, and the burn sequence that supplies it. */
    taxiFuel: NO_TAXI as TaxiFuel,
    burnSequence: '',

    /** Written by the calculation only: what taxi took from each tank. */
    taxiBurn: [] as TankAfterTaxi[],
    taxiBlocker: null as TaxiBlocker | null,
    /** The loaded mass before taxi against the ramp limit; null when no row is needed. */
    rampCheck: null as RampMassCheck | null,

    /**
     * In-memory copy of the saved plan while a demo is active (null otherwise).
     * Demo edits run on the live fields; exit restores this copy unchanged.
     */
    demoOriginal: null as DemoOriginal | null,

    /** UTC date the last calculation selected its weighing report for. */
    calculatedOnUtcDay: null as string | null,
  }),

  // ═══════════════════════════════════════════════════════════════════════════
  // Layer 2 — Derived Computed (Getters)
  // ═══════════════════════════════════════════════════════════════════════════

  getters: {
    /** True while a non-persisted demo / what-if copy is being edited. */
    isDemoActive(): boolean {
      return this.demoOriginal !== null
    },

    activeCategoryDef(): CategoryDefinition | null {
      if (!this.aircraft || !this.activeCategory) return null
      return (
        this.aircraft.certificationCategories.find((c) => c.category === this.activeCategory) ??
        null
      )
    },

    /**
     * Active category envelope in SI (kg; m for arm graphs, kg·m for moment
     * graphs). The math core and the chart both use this, so plotted points and
     * the envelope always share one coordinate system.
     */
    activeEnvelopeSI(): EnvelopePoint[] {
      const catDef = this.activeCategoryDef
      if (!catDef || !this.aircraft) return []
      const units = parseSourceUnit(this.aircraft.sourceUnit)
      if (!units) return []
      const { massUnit, armUnit } = units
      return catDef.envelope.map((p) => ({
        mass: normalizeMassToKg(p.mass, massUnit),
        armOrMoment:
          catDef.graphType === 'arm'
            ? normalizeArmToM(p.armOrMoment, armUnit)
            : normalizeMomentToSI(p.armOrMoment, massUnit, armUnit),
      }))
    },

    /** The stations as loaded at takeoff: fuel tanks after taxi. Entries themselves stay as typed. */
    takeoffStations(): StationInput[] {
      if (this.taxiBurn.length === 0) return this.stations
      return this.stations.map((station) => {
        const tank = this.taxiBurn.find((t) => t.index === station.index)
        return tank ? { ...station, weight: tank.quantity } : station
      })
    },

    /**
     * What the search for the possible tank loads starts from: the calculation input of the current
     * loading with empty tanks, and the limits outside it. Null without a complete loading; the
     * entered tank loads are not needed for it.
     */
    fuelRangeBase(): FuelRangeBase | null {
      const catDef = this.activeCategoryDef
      if (!this.aircraft || !catDef || sourceUnitProblem(this.aircraft.sourceUnit)) return null
      const selection = selectActiveWeighingReport(this.aircraft.weighingReports, new Date().toISOString().slice(0, 10))
      if (selection.status !== 'active') return null
      const points = this.aircraft.loadPoints
      const loads = this.availableStations.filter((s) => !points[s.index]?.fuelTank)
      // A required seat at zero is not yet a loading: it would leave that weight free for fuel.
      if (loads.some((s) => !Number.isFinite(s.weight) || (s.weight === 0 && requiresOccupancy(points[s.index]!)))) return null
      const { massUnit } = parseSourceUnit(this.aircraft.sourceUnit)!
      const limitKg = (value: number | null | undefined) => (value != null ? normalizeMassToKg(value, massUnit) : null)
      const emptied = this.availableStations.map((s) => ({ ...s, weight: points[s.index]?.fuelTank?.unusableFuel ?? s.weight }))
      return {
        input: assembleMathInput({ aircraft: this.aircraft, catDef, envelope: this.activeEnvelopeSI }, selection.report, emptied),
        maxRampMassKg: limitKg(catDef.maxRampMass),
        maxLandingMassKg: limitKg(catDef.maxLandingMass),
        overloadedStation: loads.find((s) => {
          const limit = points[s.index]!.operationalLimit
          return limit != null && s.weight > limit
        })?.index ?? null,
      }
    },

    /** Stations filtered by the active category's allowable load points. */
    availableStations(): StationInput[] {
      if (!this.aircraft || !this.activeCategory) return []
      return this.stations.filter((station) => {
        const def = this.aircraft!.loadPoints[station.index]
        if (!def) return false
        // null allowableCategories means available in all categories
        if (def.allowableCategories === null) return true
        return def.allowableCategories.includes(
          this.activeCategory! as 'Normal' | 'Utility' | 'Aerobatic',
        )
      })
    },

    /** True when all mandatory stations in the available set have been touched (explicit interaction or catalogue default applied). */
    allMandatoryFieldsPopulated(): boolean {
      return this.availableStations.filter((s) => s.mandatory).every((s) => s.touched)
    },

    /** True when all mandatory stations in the available set have been explicitly verified. */
    allFieldsVerified(): boolean {
      return this.availableStations.filter((s) => s.mandatory).every((s) => s.verified)
    },

    /** True if any captured notification has CRITICAL severity. */
    hasCriticalNotification(): boolean {
      return this.notifications.some((n) => n.severity === 'CRITICAL')
    },

    /** True if any captured notification has ERROR severity (validation failures). */
    hasErrorNotification(): boolean {
      return this.notifications.some((n) => n.severity === 'ERROR')
    },

    /** True if any captured notification has WARNING severity. */
    hasWarningNotification(): boolean {
      return this.notifications.some((n) => n.severity === 'WARNING')
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // Layers 3 & 4 — Actions (Notification Capture + State Machine)
  // ═══════════════════════════════════════════════════════════════════════════

  actions: {
    // ─── Lifecycle ─────────────────────────────────────────────────────

    /**
     * Load an aircraft profile and initialize raw station state.
     *
     * Transitions: INITIAL → LOADING → evaluated state (or INITIAL on failure).
     *
     * @param profile - The aircraft context fetched from IndexedDB.
     *                  (The caller is responsible for the async fetch;
     *                   the store receives the resolved data.)
     */
    loadProfile(profile: AircraftContext): void {
      // A saved-plan copy of another profile must not be restored onto this one.
      this.demoOriginal = null
      // Another aircraft never inherits the taxi fuel; the planner reports its own entry again.
      if (this.aircraft?.id !== profile.id) {
        this.taxiFuel = NO_TAXI
        this.burnSequence = ''
      }
      this.uiState = 'LOADING'

      try {
        this.aircraft = profile

        // Default to the first certification category
        this.activeCategory =
          profile.certificationCategories.length > 0
            ? (profile.certificationCategories[0]?.category ?? null)
            : null

        // Initialize station inputs from load point definitions
        // Catalogue defaults are authoritative, including intentional empty optional seats.
        this.stations = profile.loadPoints.map((lp, index) => ({
          index,
          name: lp.name,
          weight: lp.defaultQuantity,
          verified: false,
          mandatory: deriveMandatory(lp, lp.defaultQuantity),
          touched: deriveMandatory(lp, lp.defaultQuantity) ? true : lp.defaultQuantity > 0,
          hasError: false,
        }))

        this.notifications = []
        this.lastResult = null

        // Run initial calculation if defaults produce non-zero state
        this._runCalculation()
        this.evaluateState()
      } catch {
        // Corrupted profile → revert to INITIAL (§4.1)
        this.aircraft = null
        this.activeCategory = null
        this.stations = []
        this.notifications = []
        this.lastResult = null
        this.uiState = 'INITIAL'
      }
    },

    // ─── Mutations ─────────────────────────────────────────────────────

    /**
     * Update a station's weight.
     *
     *   1. Mutate raw data
     *   2. Run math core
     *   3. Capture notifications
     *   4. evaluateState()
     */
    updateStationWeight(stationIndex: number, weight: number): void {
      const station = this.stations[stationIndex]
      if (!station) return
      if (station.weight === weight) {
        station.touched = true
        this.evaluateState()
        return
      }

      station.weight = weight
      station.touched = true
      delete station.imported
      delete station.estimated
      this._runCalculation()
      this.evaluateState()
    },

    /** The loaded profile was changed in the fleet and is a draft now; the loading stays. */
    markProfileDraft(): void {
      if (!this.aircraft) return
      this.aircraft = { ...this.aircraft, status: 'draft' }
      this._runCalculation()
      this.evaluateState()
    },

    setTaxiFuel(taxi: TaxiFuel, burnSequence: string): void {
      const before = this.taxiFuel
      const kg = (t: TaxiFuel) => (t.status === 'ok' ? t.kg : 0)
      const unused = (t: TaxiFuel) => t.status === 'none' || (t.status === 'ok' && t.kg === 0)
      // Without taxi fuel the burn sequence changes nothing here.
      const same = (unused(before) && unused(taxi)) ||
        (before.status === taxi.status && kg(before) === kg(taxi) && this.burnSequence === burnSequence)
      this.taxiFuel = taxi
      this.burnSequence = burnSequence
      // While a profile loads, its own calculation follows.
      if (same || !this.aircraft || this.uiState === 'LOADING') return
      this._runCalculation()
      this.evaluateState()
    },

    /** Fuel loads taken from an arrival estimate; they stay marked until confirmed or changed. */
    setEstimatedLoads(loads: readonly { index: number; quantity: number }[]): void {
      for (const { index, quantity } of loads) {
        const station = this.stations[index]
        if (!station) continue
        station.weight = quantity
        station.touched = true
        station.verified = false
        station.estimated = true
        delete station.imported
      }
      this._runCalculation()
      this.evaluateState()
    },

    /** The pilot states that the estimated load is what is in the tank. */
    confirmEstimatedLoad(stationIndex: number): void {
      delete this.stations[stationIndex]?.estimated
    },

    /**
     * Change the active certification category.
     *
     * Recalculates limits (MTOM, envelope) and re-evaluates state.
     * Stations not allowed in the new category become unavailable
     * (filtered by the `availableStations` getter).
     */
    changeCertificationCategory(category: string): void {
      if (!this.aircraft) return

      const exists = this.aircraft.certificationCategories.some((c) => c.category === category)
      if (!exists) return

      this.activeCategory = category
      this._runCalculation()
      this.evaluateState()
    },

    markFieldVerified(stationIndex: number): void {
      const station = this.stations[stationIndex]
      if (!station) return

      station.verified = true
      this.evaluateState()
    },

    markAllVerified(): void {
      for (const station of this.availableStations) {
        station.verified = true
      }
      this.evaluateState()
    },

    /**
     * Re-apply a persisted session payload to a freshly loaded aircraft profile.
     *
     * Callers must first invoke `loadProfile()` so the store holds the correct
     * aircraft context; this action then overrides the default station weights
     * and the active category with the pilot's last-entered values before
     * re-running the math core.
     *
     * Defensive invariants:
     *  - No-op when no aircraft is loaded.
     *  - No-op when the payload's `aircraftId` does not match the loaded
     *    profile (prevents cross-airframe pollution after a fleet edit).
     *  - Station entries whose index is out of range are silently skipped so
     *    a stale payload from an older profile revision does not corrupt the
     *    current station array.
     *  - An unknown `activeCategory` leaves the profile default in place.
     */
    applyRestoredSession(payload: SessionPayload): void {
      if (!this.aircraft) return
      if (this.aircraft.id !== payload.aircraftId) return

      const categoryExists = this.aircraft.certificationCategories.some(
        (c) => c.category === payload.activeCategory,
      )
      if (categoryExists) {
        this.activeCategory = payload.activeCategory
      }

      for (const sp of payload.stations) {
        const station = this.stations[sp.index]
        if (!station) continue
        station.weight = sp.weight ?? Number.NaN
        station.touched = sp.touched
        station.verified = sp.verified
        if (sp.imported) station.imported = true
        else delete station.imported
        if (sp.estimated) station.estimated = true
        else delete station.estimated
      }

      this._runCalculation()
      this.evaluateState()
    },

    /**
     * Start a demo / what-if: keep a deep copy of the saved plan and let the
     * pilot edit freely. Session autosave is suspended while the demo runs
     * (see session-persistence store), so nothing edited here is stored.
     * No-op without a loaded aircraft or when a demo is already active.
     */
    enterDemo(): void {
      if (!this.aircraft || this.demoOriginal) return
      this.demoOriginal = {
        activeCategory: this.activeCategory,
        stations: structuredClone(toRaw(this.stations)),
        notifications: structuredClone(toRaw(this.notifications)),
        lastResult: structuredClone(toRaw(this.lastResult)),
        uiState: this.uiState,
        taxiBurn: structuredClone(toRaw(this.taxiBurn)),
        taxiBlocker: this.taxiBlocker,
        rampCheck: structuredClone(toRaw(this.rampCheck)),
      }
    },

    /** Discard the demo and restore the saved plan and its results exactly. */
    exitDemo(): void {
      const original = this.demoOriginal
      if (!original) return
      this.activeCategory = original.activeCategory
      this.stations = original.stations
      this.notifications = original.notifications
      this.lastResult = original.lastResult
      this.uiState = original.uiState
      this.taxiBurn = original.taxiBurn
      this.taxiBlocker = original.taxiBlocker
      this.rampCheck = original.rampCheck
      this.demoOriginal = null
    },

    /**
     * Clear the entire M&B context on aircraft hot-swap.
     *
     * Unlike `resetPayload()` (which only zeroes weights for the current
     * aircraft), this fully detaches the aircraft profile and returns the
     * store to `INITIAL`. Required so prior-aircraft load data, results, and
     * notifications cannot leak into a newly selected aircraft's computation.
     * Session-persistence clears itself via its watcher on `aircraft.id`.
     */
    clearProfile(): void {
      this.demoOriginal = null
      this.aircraft = null
      this.activeCategory = null
      this.stations = []
      this.notifications = []
      this.lastResult = null
      this.taxiFuel = NO_TAXI
      this.burnSequence = ''
      this.taxiBurn = []
      this.taxiBlocker = null
      this.rampCheck = null
      this.uiState = 'INITIAL'
    },

    /**
     * Reset all station weights to 0.
     *
     * This is a deliberate user action, so all stations are marked as touched
     * and the calculation re-runs to show the empty-aircraft result.
     */
    resetPayload(): void {
      // Reset semantics (per product call):
      //   1. Each station resets to the greater of the profile's defaultQuantity
      //      and its minimum-allowed load (unusableFuel for fuel tanks, 0 for
      //      non-fuel stations). A raw zero reset would wipe below the unusable
      //      floor on fuel tanks — modelling a dry tank that contradicts the POH.
      //   2. When defaultQuantity > 0 the pilot's "zero out" is by design a
      //      return to the profile-declared baseline, not to an empty tank.
      const lps = this.aircraft?.loadPoints ?? []
      for (const station of this.stations) {
        station.weight = resetQuantity(lps[station.index])
        station.verified = false
        station.touched = true
        station.hasError = false
        delete station.imported
        delete station.estimated
      }
      this._runCalculation()
      this.evaluateState()
    },

    // ─── Private helpers ───────────────────────────────────────────────

    /**
     * Recalculate when the UTC day changed since the last calculation, so a
     * weighing report that became valid (or a superseded one) is never kept
     * presented as current across midnight.
     */
    refreshForUtcDay(): void {
      if (!this.aircraft) return
      if (this.calculatedOnUtcDay === new Date().toISOString().slice(0, 10)) return
      this._runCalculation()
      this.evaluateState()
    },

    /**
     * Assemble math-core input from raw state and run the calculation.
     * Captures the result and notifications wholesale.
     */
    _runCalculation(): void {
      for (const station of this.stations) {
        const lp = this.aircraft?.loadPoints[station.index]
        if (lp) station.mandatory = deriveMandatory(lp, station.weight)
      }
      const catDef = this.activeCategoryDef
      this.taxiBurn = []
      this.taxiBlocker = null
      this.rampCheck = null
      if (!this.aircraft || !catDef) {
        this.notifications = []
        this.lastResult = null
        return
      }

      // A stored profile with an unsupported unit loads flagged; it never calculates as kg/m.
      const unitProblem = sourceUnitProblem(this.aircraft.sourceUnit)
      if (unitProblem) {
        this.notifications = [
          { id: 'CRIT-SYS-001', severity: 'CRITICAL', ...keyed('notif.mb.unitUnsupported'), context: 'System', persistent: true, dismissible: false },
        ]
        this.lastResult = null
        return
      }

      /** Draft fleet profiles may be used for planning but must surface H-011 / WARN-AC-002 (REQ-AC-005). */
      const draftProfileWarning: Notification | null =
        this.aircraft.status === 'draft'
          ? {
              id: 'WARN-AC-002',
              severity: 'WARNING',
              ...keyed('notif.mb.draftProfile'),
              context: 'Aircraft.Status',
              persistent: true,
              dismissible: true,
            }
          : null

      // Station limits are independent of calculation validity and use the original source quantities.
      const stationLimitViolations: MathCoreResult['violations'] = []
      for (const s of this.availableStations) {
        const def = this.aircraft.loadPoints[s.index]
        if (def?.operationalLimit != null && s.weight > def.operationalLimit) {
          stationLimitViolations.push({ type: 'STATION_LIMIT_EXCEEDED', stationIndex: s.index })
        }
      }

      // Fuel tanks are checked raw, before normalization can clamp
      // negatives or fall back to a profile unit/density, and block the whole result.
      const lookupBlocks: Notification[] = []
      for (const s of this.stations) s.hasError = false
      for (const s of this.availableStations) {
        const def = this.aircraft.loadPoints[s.index]
        const block = def && fuelInputReason(def, s.weight, this.aircraft.sourceUnit)
        if (!def || !block) continue
        const station = this.stations[s.index]
        if (station) station.hasError = true
        lookupBlocks.push(lookupFuelNotification(def.name, block.reason))
      }

      // The report in force today (UTC); future-dated, tied or malformed reports fail closed.
      const today = new Date().toISOString().slice(0, 10)
      this.calculatedOnUtcDay = today
      const selection = selectActiveWeighingReport(this.aircraft.weighingReports, today)
      if (selection.status !== 'active') {
        const crit: Notification = {
          id: 'CRIT-SYS-001',
          severity: 'CRITICAL',
          ...weighingNotice(selection),
          context: 'System',
          persistent: false,
          dismissible: true,
        }
        this.notifications = [
          ...(draftProfileWarning ? [draftProfileWarning] : []),
          crit,
          ...lookupBlocks,
          ...this._collectPlausibilityWarnings(),
          ...stationLimitViolations.map((v) => stationLimitNotification(v.stationIndex)),
        ]
        this.lastResult = null
        return
      }
      const activeReport = selection.report

      if (lookupBlocks.length > 0) {
        this.notifications = [
          ...(draftProfileWarning ? [draftProfileWarning] : []),
          ...lookupBlocks,
          ...this._collectPlausibilityWarnings(),
          ...stationLimitViolations.map((v) => stationLimitNotification(v.stationIndex)),
        ]
        this.lastResult = null
        return
      }

      // Values are stored at rest in their original source unit (REQ-AD-014).
      // Normalize EVERY geometric quantity to SI (kg, m, kg·m) at the adapter
      // boundary before passing to the math core — not just mass. The arm unit
      // is derived from the profile's `sourceUnit` (e.g. `lb-in`) rather than
      // hardcoded to metres: an imperial profile with
      // arms in inches would otherwise yield a wrong CG and a false in-envelope
      // verdict (H-005 / H-006 class defect).
      const { massUnit: profileMassUnit } = parseSourceUnit(this.aircraft!.sourceUnit)!

      // Fail-closed on an unrecognized fuel type: surface a WARNING instead of
      // silently substituting the conservative fallback density. Collected here
      // and merged into the notification set below.
      const fuelFallbackNotes: Notification[] = []

      // H-003: a volume quantity on a tank whose fuel types differ in density
      // is not converted; the result is unavailable with a named reason.
      const mixedDensityNotes: Notification[] = this.availableStations.flatMap((s) => {
        const def = this.aircraft!.loadPoints[s.index]
        const unit = def?.unit || profileMassUnit
        return def?.fuelTank && unit !== 'kg' && unit !== 'lb' &&
          hasMixedFuelDensity(def.fuelTank.permissibleFuelTypes)
          ? [{
              id: 'ERR-FE-003',
              severity: 'ERROR' as const,
              ...keyed('notif.mb.mixedDensity', { tank: def.name }),
              context: 'FuelEndurance.Density',
              persistent: false,
              dismissible: true,
            }]
          : []
      })
      if (mixedDensityNotes.length > 0) {
        this.notifications = [
          ...(draftProfileWarning ? [draftProfileWarning] : []),
          ...mixedDensityNotes,
        ]
        this.lastResult = null
        return
      }

      const input = assembleMathInput({ aircraft: this.aircraft, catDef, envelope: this.activeEnvelopeSI }, activeReport, this.availableStations, fuelFallbackNotes)

      let result: MathCoreResult
      try {
        result = calculateMassBalance(input)
      } catch {
        const crit: Notification = {
          id: 'CRIT-SYS-002',
          severity: 'CRITICAL',
          ...keyed('notif.mb.calcFailed'),
          context: 'System',
          persistent: false,
          dismissible: true,
        }
        this.notifications = [
          ...(draftProfileWarning ? [draftProfileWarning] : []),
          ...fuelFallbackNotes,
          crit,
          ...this._collectPlausibilityWarnings(),
          ...stationLimitViolations.map((v) => stationLimitNotification(v.stationIndex)),
        ]
        this.lastResult = null
        return
      }

      // Fail-closed on adapter validation failure. The adapter
      // returns `success: false` with NaN-filled CgPoints; if we assigned that
      // to `lastResult` the UI would render "NaN kg" to the pilot, masking the
      // failure. Take the notifications path and NEVER set `lastResult` from a
      // failed compute. The error/warning violations still surface so the state
      // machine resolves to ERROR_CRITICAL / WARNING (never VERIFIED_SAFE).
      if (!result.success) {
        const fuelStationName = (v: { path?: readonly (string | number)[] }) => {
          const i = v.path?.[0] === 'fuelStations' ? v.path[1] : undefined
          const station = typeof i === 'number' ? input.fuelStations[i] : undefined
          return (station && this.aircraft!.loadPoints[station.index]?.name) ?? 'Fuel tank'
        }
        const failureNotes = result.violations.map((v): Notification =>
          lookupFuelViolationMessage(v) !== null
            ? lookupFuelNotification(fuelStationName(v), lookupFuelViolationMessage(v)!)
            : v.type === 'INVALID_INPUT' && v.code === 'OUT_OF_RANGE'
              ? {
                  id: 'WARN-UI-001',
                  severity: 'WARNING',
                  ...outOfRange(v.field),
                  context: 'MassBalance.Validation',
                  persistent: false,
                  dismissible: true,
                }
              : {
                  id: 'ERR-SYS-001',
                  severity: 'ERROR',
                  ...keyed('notif.mb.invalidInput', { field: v.field ?? 'unknown', code: v.code ?? 'validation failed' }),
                  context: 'MassBalance.Validation',
                  persistent: false,
                  dismissible: true,
                },
        )
        this.notifications = [
          ...(draftProfileWarning ? [draftProfileWarning] : []),
          ...fuelFallbackNotes,
          ...failureNotes,
          ...this._collectPlausibilityWarnings(),
          ...stationLimitViolations.map((v) => stationLimitNotification(v.stationIndex)),
        ]
        this.lastResult = null
        this._updateStationErrorFlags(result.violations)
        return
      }

      // The result so far is the loading at engine start. With taxi fuel the takeoff values come
      // from a second run on the tanks as they are after taxi.
      const taxiKg = this.aircraft.powertrain === 'electric' ? 0 : this.taxiFuel.status === 'ok' ? this.taxiFuel.kg : 0
      const loadedMassKg = result.takeoffCenterOfGravityPoint.mass
      let blocker: TaxiBlocker | null = this.aircraft.powertrain !== 'electric' && this.taxiFuel.status === 'invalid' ? 'taxi fuel' : null
      if (!blocker && taxiKg > 0) {
        const taken = this._takeTaxiFuel(taxiKg, input)
        if (typeof taken === 'string') blocker = taken
        else result = taken
      }
      this.taxiBlocker = blocker
      const maxRampMassKg = catDef.maxRampMass != null ? normalizeMassToKg(catDef.maxRampMass, profileMassUnit) : null
      const ramp = checkRampMass({
        loadedMassKg,
        taxiFuelKg: taxiKg,
        maxRampMassKg,
        maxTakeoffMassKg: input.maxTakeoffMass,
        takeoffMassUnknown: blocker !== null,
      })
      this.rampCheck = ramp

      // Below the ramp limit, MTOM is checked on the takeoff mass of the run above.
      result.violations.push(...(ramp?.exceeded ? [{ type: 'RAMP_MASS_EXCEEDED' as const }] : []), ...stationLimitViolations)
      // Without a takeoff loading only the limits that taxi fuel does not move remain stated.
      if (blocker) result.violations = result.violations.filter((v) => v.type === 'RAMP_MASS_EXCEEDED' || v.type === 'MZFM_EXCEEDED' || v.type === 'STATION_LIMIT_EXCEEDED' || v.type === 'INVALID_INPUT')

      // Map raw violations to UI notifications
      const violationNotes: Notification[] = result.violations.map((v): Notification => {
        switch (v.type) {
          case 'MTOM_EXCEEDED':
            return {
              id: 'CRIT-MB-002',
              severity: 'CRITICAL',
              ...keyed('notif.mb.mtom'),
              context: 'MassBalance.TotalMass',
              persistent: false,
              dismissible: true,
            }
          case 'RAMP_MASS_EXCEEDED':
            return {
              id: 'CRIT-MB-005',
              severity: 'CRITICAL',
              ...keyed(ramp?.basis === 'ramp' ? 'notif.mb.rampMass' : maxRampMassKg === null ? 'notif.mb.rampMtom' : 'notif.mb.rampMtomLoaded'),
              context: 'MassBalance.TotalMass',
              persistent: false,
              dismissible: true,
            }
          case 'MZFM_EXCEEDED':
            return {
              id: 'CRIT-MB-004',
              severity: 'CRITICAL',
              ...keyed('notif.mb.mzfm'),
              context: 'MassBalance.ZFM',
              persistent: false,
              dismissible: true,
            }
          case 'CG_OUT_OF_ENVELOPE':
            return {
              id: 'CRIT-MB-001',
              severity: 'CRITICAL',
              ...keyed('notif.mb.cgEnvelope'),
              context: 'MassBalance.CG',
              persistent: false,
              dismissible: true,
            }
          case 'CG_MIGRATION_EXCEEDED':
            return {
              id: 'CRIT-MB-003',
              severity: 'CRITICAL',
              ...keyed('notif.mb.cgMigration'),
              context: 'MassBalance.CG',
              persistent: false,
              dismissible: true,
            }
          case 'STATION_LIMIT_EXCEEDED':
            return stationLimitNotification(v.stationIndex)
          case 'INVALID_INPUT':
            // OUT_OF_RANGE is an operational range advisory (soft WARNING);
            // all other INVALID_INPUT codes are hard validation ERRORs.
            if (v.code === 'OUT_OF_RANGE') {
              return {
                id: 'WARN-UI-001',
                severity: 'WARNING',
                ...outOfRange(v.field),
                context: 'MassBalance.Validation',
                persistent: false,
                dismissible: true,
              }
            }
            return {
              id: 'ERR-SYS-001',
              severity: 'ERROR',
              ...keyed('notif.mb.invalidInput', { field: v.field ?? 'unknown', code: v.code ?? 'validation failed' }),
              context: 'MassBalance.Validation',
              persistent: false,
              dismissible: true,
            }
          default:
            return {
              id: 'UNKNOWN',
              severity: 'WARNING',
              ...keyed('notif.mb.unknownViolation'),
              context: 'System',
              persistent: false,
              dismissible: true,
            }
        }
      })

      this.notifications = [
        ...(draftProfileWarning ? [draftProfileWarning] : []),
        ...fuelFallbackNotes,
        ...this._collectPlausibilityWarnings(),
        ...violationNotes,
        ...(blocker ? [{
          id: 'WARN-FE-005',
          severity: 'WARNING' as const,
          ...keyed(blocker === 'burn sequence' ? 'notif.mb.taxiSequence' : blocker === 'taxi fuel' ? 'notif.mb.taxiAmount' : 'notif.mb.taxiTank'),
          context: 'FuelEndurance.Taxi',
          persistent: false,
          dismissible: true,
        }] : []),
      ]

      this.lastResult = blocker ? null : result

      // Update per-station error flags from INVALID_INPUT violations so the UI
      // can highlight the affected input fields as described in the validation
      // error message.
      this._updateStationErrorFlags(result.violations)
    },

    /**
     * The calculation with the taxi fuel taken out of the tanks that supply it, or the input that
     * keeps that from being possible. It works on the tanks as calculated, so a tank above its
     * limit still shows its takeoff values.
     */
    _takeTaxiFuel(taxiKg: number, input: MathCoreInput): MathCoreResult | TaxiBlocker {
      const points = this.aircraft!.loadPoints
      const burn = burnTaxiFuel({
        taxiFuelKg: taxiKg,
        sequenceName: this.burnSequence,
        tanks: input.fuelStations.map((tank) => ({ usableFuelKg: tank.mass - tank.unusableFuel, burnSequences: tank.burnSequences })),
      })
      if (!burn.ok) return burn.reason === 'SEQUENCE_REQUIRED' ? 'burn sequence' : burn.reason === 'EXCEEDS_USABLE_FUEL' ? 'taxi fuel' : 'fuel tank data'
      // A sequence that also names a tank of another category does not describe this burn.
      const counted = new Set(input.fuelStations.map((tank) => tank.index))
      if (input.fuelStations.length > 1 && points.some((point, index) => !counted.has(index) && point.fuelTank?.burnSequences.some((entry) => entry.sequenceName === this.burnSequence)))
        return 'burn sequence'
      const tanks: TankAfterTaxi[] = []
      for (const [i, station] of input.fuelStations.entries()) {
        const { unit, fuelTank } = points[station.index]!
        const burnedKg = burn.burnedKg[i]!
        if (burnedKg === 0) continue
        if (!isFuelQuantityUnit(unit)) return 'fuel tank data'
        const quantity = fuelKgToTankQuantity(Math.max(station.unusableFuel, station.mass - burnedKg), unit, fuelTank!.permissibleFuelTypes)
        tanks.push({ index: station.index, quantity, burnedKg })
      }
      const after = calculateMassBalance({
        ...input,
        fuelStations: input.fuelStations.map((station) => {
          const tank = tanks.find((t) => t.index === station.index)
          return tank ? { ...station, mass: Math.max(station.unusableFuel, station.mass - tank.burnedKg) } : station
        }),
      })
      if (!after.success) return 'fuel tank data'
      this.taxiBurn = tanks
      const loaded = calculateMassBalance(input)
      return {
        ...after,
        loadStations: loaded.loadStations!,
        taxiFuel: {
          mass: loaded.takeoffCenterOfGravityPoint.mass - after.takeoffCenterOfGravityPoint.mass,
          moment: loaded.takeoffCenterOfGravityPoint.moment - after.takeoffCenterOfGravityPoint.moment,
        },
      }
    },

    /**
     * Plausibility check — Zero-Value occupant station mass.
     *
     * Emits one WARN-UQ-001 listing every required occupant station (resolved from the
     * load point's `kind`, unclassified non-fuel stations count as occupant)
     * whose current weight is exactly zero. Fuel and baggage are excluded:
     * both are legitimately empty, and false alarms train pilots to dismiss
     * the warning.
     *
     * The predicate is **strict equality with zero** (`s.weight === 0`).
     * Small positive masses are not flagged — REQ-UQ-006 narrows the
     * checked condition to "recorded weight of zero", and widening to a
     * threshold (e.g. < 10 kg) would put this branch in the path of a
     * different hazard class (low-mass plausibility) that is not yet
     * specified. Do not loosen this predicate without an accompanying
     * requirement and updated UT-MB-STORE-060…063.
     */
    _collectPlausibilityWarnings(): Notification[] {
      if (!this.aircraft) return []

      const zeroNames = this.availableStations
        .filter((s) => {
          const def = this.aircraft!.loadPoints[s.index]
          if (!def || !requiresOccupancy(def)) return false
          return s.weight === 0
        })
        .map((s) => s.name)

      if (zeroNames.length === 0) return []

      return [
        {
          id: 'WARN-UQ-001',
          severity: 'WARNING',
          ...keyed(zeroNames.length === 1 ? 'notif.mb.implausibleOne' : 'notif.mb.implausibleMany', { names: zeroNames.join(', ') }),
          context: 'MassBalance.Plausibility',
          persistent: true,
          dismissible: true,
        },
      ]
    },

    /**
     * Derive which stations have validation errors from the violation list and
     * mark them via the `hasError` flag on StationInput. Clears all flags first
     * so stale errors are not left on fields that have since been corrected.
     */
    _updateStationErrorFlags(
      violations: import('@/core/domain/mass-balance.math-types').Violation[],
    ): void {
      // Clear all existing error flags
      for (const s of this.stations) s.hasError = false

      const nonFuelInputStations = this.availableStations.filter((s) => {
        const def = this.aircraft?.loadPoints[s.index]
        return def && def.fuelTank === null
      })
      const fuelInputStations = this.availableStations.filter((s) => {
        const def = this.aircraft?.loadPoints[s.index]
        return def && def.fuelTank !== null
      })

      for (const v of violations) {
        if (v.type !== 'INVALID_INPUT') continue

        // Prefer the structured Zod path (`path[0] === 'stations'`,
        // `path[1] === arrayIdx`). Fall back to regex on the legacy
        // stringified `field` so older callers — and any non-Zod producer
        // of violations — still resolve to the correct station.
        let stationIndex: number | null = null
        const path = v.path
        if (path && path.length >= 2 && typeof path[1] === 'number') {
          const arrayIdx = path[1] as number
          if (path[0] === 'stations') {
            stationIndex = nonFuelInputStations[arrayIdx]?.index ?? null
          } else if (path[0] === 'fuelStations') {
            stationIndex = fuelInputStations[arrayIdx]?.index ?? null
          }
        } else if (v.field) {
          const stationMatch = v.field.match(/^STATIONS\[(\d+)\]/)
          const fuelMatch = v.field.match(/^FUEL_STATIONS\[(\d+)\]/)
          if (stationMatch) {
            const arrayIdx = Number.parseInt(stationMatch[1]!, 10)
            stationIndex = nonFuelInputStations[arrayIdx]?.index ?? null
          } else if (fuelMatch) {
            const arrayIdx = Number.parseInt(fuelMatch[1]!, 10)
            stationIndex = fuelInputStations[arrayIdx]?.index ?? null
          }
        }

        if (stationIndex !== null) {
          const station = this.stations[stationIndex]
          if (station) station.hasError = true
        }
      }
    },

    // ─── State Machine ─────────────────────────────────────────────────

    /**
     * Deterministic state resolution.
     *
     * This is the ONLY function that sets `uiState` except LOADING. Priority order:
     *
     *   1. No aircraft loaded        → INITIAL
     *   2. Mandatory fields missing  → UNCONFIGURED
     *   3. Critical notifications    → ERROR_CRITICAL
     *   4. Error notifications       → ERROR_CRITICAL
     *   5. Warning notifications     → WARNING
     *   6. All clear                 → VERIFIED_SAFE
     *
     * LOADING is a transitional state and should not be set by this function.
     *
     * NOTE: The UNVERIFIED state is intentionally not used here. M&B station
     * weights are entered directly by the pilot and require no external-source
     * verification. The `verified` field on StationInput, and the actions
     * `markFieldVerified` / `markAllVerified`, are retained for future modules
     * where fields are auto-populated from external sources (e.g. airport DB,
     * weather) and must be explicitly confirmed per REQ-UI-014 / REQ-AP-005.
     *
     * @see docs/architecture/frontend_state_machine.md §2
     */
    evaluateState(): void {
      // Guard: no aircraft loaded
      if (!this.aircraft || !this.activeCategory) {
        this.uiState = 'INITIAL'
        return
      }

      // Mandatory fields not yet populated
      if (!this.allMandatoryFieldsPopulated) {
        this.uiState = 'UNCONFIGURED'
        return
      }

      // Safety violations take priority
      if (this.hasCriticalNotification) {
        this.uiState = 'ERROR_CRITICAL'
        return
      }

      // Validation errors: computation cannot proceed
      if (this.hasErrorNotification) {
        this.uiState = 'ERROR_CRITICAL'
        return
      }

      if (this.hasWarningNotification) {
        this.uiState = 'WARNING'
        return
      }

      // Everything checks out
      this.uiState = 'VERIFIED_SAFE'
    },
  },
})
