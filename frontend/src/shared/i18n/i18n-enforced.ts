import { ENFORCED_WIZARD } from './enforced-wizard'
import { ENFORCED_TABLES } from './enforced-tables'
import { ENFORCED_FLEET } from './enforced-fleet'
import { ENFORCED_PAGES } from './enforced-pages'
import { ENFORCED_SYNC } from './enforced-sync'

/**
 * Components that must carry no raw UI text: every visible string, `aria-label`,
 * `title`, `placeholder` and `alt` goes through the message catalogue. Globs are
 * relative to `src/`; a migrated component is listed here in the same change.
 * One section per area so areas can grow independently.
 */
export const ENFORCED_SHELL = [
  'shared/components/AppLanguageSwitch.vue',
  'App.vue',
  'shared/components/AppLockScreen.vue',
  'shared/components/ConnectivityStatus.vue',
  'shared/components/ErrorBoundary.vue',
  'shared/components/HelpLinks.vue',
  'views/HomeView.vue',
] as const

export const ENFORCED_MASS_BALANCE = [
  'modules/mass-balance/views/MassBalanceView.vue',
  'modules/mass-balance/components/ResultSummary.vue',
  'modules/mass-balance/components/DecisionView.vue',
  'modules/mass-balance/components/DecisionRows.vue',
  'modules/mass-balance/components/AnswerLine.vue',
  'modules/mass-balance/components/MassStationInput.vue',
  'modules/mass-balance/components/CGEnvelopeChart.vue',
  'modules/mass-balance/components/InputGroupCard.vue',
  'shared/components/DecimalInput.vue',
  'shared/components/InfoPopover.vue',
  'shared/components/InfoIcon.vue',
  'shared/components/DismissibleWarning.vue',
  'shared/components/UndoToast.vue',
  'shared/components/ConfirmDialog.vue',
  'shared/components/ActionChoiceDialog.vue',
  'shared/components/NewPreparationAction.vue',
  'shared/components/AdvancedSection.vue',
  'shared/components/GuideText.vue',
] as readonly string[]
export const ENFORCED_PERFORMANCE = [
  'modules/performance/components/FlightPrepPerformance.vue',
  'modules/performance/components/PerformanceStepPanel.vue',
  'modules/performance/components/ManualWindComponentPanel.vue',
  'modules/performance/components/LegWindLimits.vue',
  'modules/performance/components/CorrectionSourcePanel.vue',
  'modules/performance/components/PerformanceTableBounds.vue',
  'modules/performance/components/PressureAltitudeFieldset.vue',
  'modules/performance/components/UnitPreferencesFieldset.vue',
  'modules/performance/components/InputHelp.vue',
  'modules/performance/components/WeatherLink.vue',
  'modules/performance/views/PerformanceView.vue',
] as const
export const ENFORCED_FUEL_WEATHER_AIRPORT = [
  'modules/fuel-endurance/components/FuelEnduranceCard.vue',
  'modules/fuel-endurance/components/FuelRangeLine.vue',
  'modules/fuel-endurance/components/ElectricEnergyCard.vue',
  'modules/fuel-endurance/components/TripTimeHelper.vue',
  'modules/weather/WeatherPanel.vue',
  'modules/weather/TafView.vue',
  'modules/weather/components/ForecastSelection.vue',
  'modules/weather/components/WeatherVerify.vue',
  'modules/airport/components/ManualRunwayPanel.vue',
  'modules/airport/views/AirportView.vue',
] as readonly string[]
export const ENFORCED_NOTIFICATIONS = [
  'modules/export/UnverifiedExportGate.vue',
] as const
export const ENFORCED_BRIEFING = [
  'modules/export/MbPrintPreview.vue',
] as const
export const ENFORCED_FLIGHT_PREP_EXTRAS = [
  'modules/flight-plan/FlightSection.vue',
  'modules/sync/FlightPlansPanel.vue',
  'modules/export/HandoverExchange.vue',
  'modules/training/TrainingReview.vue',
  'modules/annotations/AnnotationPanel.vue',
  'modules/aircraft/components/WindLimitsSummary.vue',
] as const

export const ENFORCED_COMPONENTS: readonly string[] = [
  ...ENFORCED_SHELL,
  ...ENFORCED_MASS_BALANCE,
  ...ENFORCED_PERFORMANCE,
  ...ENFORCED_FUEL_WEATHER_AIRPORT,
  ...ENFORCED_NOTIFICATIONS,
  ...ENFORCED_BRIEFING,
  ...ENFORCED_FLIGHT_PREP_EXTRAS,
  ...ENFORCED_WIZARD,
  ...ENFORCED_TABLES,
  ...ENFORCED_FLEET,
  ...ENFORCED_PAGES,
  ...ENFORCED_SYNC,
]
