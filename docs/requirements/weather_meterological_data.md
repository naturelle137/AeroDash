# AeroDash Software Requirements - Weather & Meteorological Data (WX)

## Requirements

### REQ-WX-001: METAR/TAF Retrieval

When a user enters an ICAO airport code, the system shall retrieve the current METAR from the configured aviation weather service.

**Status:** Implemented. Test: `frontend/src/modules/weather/WeatherPanel.spec.ts` (valid ICAO request and synthetic response). Retrieval requires the pilot to submit the station.

### REQ-WX-002: Time-Specific Weather Forecast

When a departure or arrival time is defined, the system shall retrieve forecast weather data (Temperature, QNH, Wind) for that specific time and location from a meteorological data service.

**Status:** Partial. Temperature and wind are retrieved for US stations (NWS) and by coordinates (DWD ICON, global model); retrieval of QNH is missing because the global model supplies none and the DWD value is an explicitly labelled model estimate. Pilot-entered QNH covers the gap. Tests: `frontend/src/modules/weather/components/ForecastSelection.spec.ts`, `frontend/src/modules/weather/forecast.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/forecast-selection.feature`.

### REQ-WX-003: Weather Auto-population

While forecast weather is unavailable, when the pilot selects a valid current METAR wind, the system shall apply it to Flight Prep wind inputs.

While Performance and Weather inputs are empty, the system shall use each valid current METAR temperature or QNH for the matching saved aerodrome as an unverified fallback.

The system shall take METAR wind, temperature and QNH only from the observation, ignoring everything from TEMPO, BECMG or NOSIG onward, and shall use two pressure groups only when they agree within the rounding of their units.

**Status:** Implemented. Tests: `frontend/src/modules/weather/WeatherPanel.spec.ts`, `frontend/src/modules/weather/stores/weather-inputs.store.spec.ts`, `frontend/src/modules/weather/metar-values.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/metar.feature`. Selection is explicit and copied values are unverified.

### REQ-WX-004: Precipitation Surface Default

While a METAR/TAF indicates any form of liquid precipitation (RA, DZ), the system shall default the Runway Surface to "Wet".

**Status:** Implemented for valid current retrieved or manually pasted METAR and retrieved TAF. Suggestions apply only to an empty, unsaved runway with matching station and known surface type; a pilot choice is preserved. Tests: `frontend/src/modules/weather/metar-surface.spec.ts`, `frontend/src/modules/weather/taf-surface.spec.ts`, `frontend/src/modules/airport/stores/manual-runway.int.spec.ts`.

### REQ-WX-005: Heavy Precipitation Surface Default

While a METAR/TAF indicates heavy precipitation (+RA) or long-lasting precipitation (> 2h in TAF), the system shall default Grass runways to "Soft Ground".

**Status:** Implemented for valid current retrieved or manually pasted METAR and retrieved TAF. Soft ground is suggested only for an empty, unsaved matching grass runway and never replaces a pilot choice. Tests: `frontend/src/modules/weather/metar-surface.spec.ts`, `frontend/src/modules/weather/taf-surface.spec.ts`, `frontend/src/modules/airport/stores/manual-runway.int.spec.ts`.

### REQ-WX-006: Manual Surface Override

The system shall allow the user to manually override any weather-inferred surface condition.

**Status:** Implemented. Test: `frontend/src/modules/airport/stores/manual-runway.int.spec.ts` (pilot override and provenance removal).

### REQ-WX-007: Wind Components Calculation

When a runway is selected, the system shall calculate the Wind Components (Headwind, Tailwind, Crosswind) based on the latest METAR wind data and the selected runway's heading.

**Status:** Implemented for a current, eligible METAR at the saved runway aerodrome, when no wind is entered manually or explicitly copied. The METAR is retrieved and unverified. The heading comes from a saved runway entered by the pilot, unless overridden; it is never derived from the designator or an airport dataset. Tests: `frontend/src/core/logic/wind-components.spec.ts`, `frontend/src/modules/performance/components/ManualWindComponentPanel.spec.ts`.

### REQ-WX-007a: Manual wind components

When the pilot enters a runway heading, wind direction and wind speed, the system shall display the headwind or tailwind and the signed crosswind component as advisory, user-entered values. The system shall round the displayed headwind down and the displayed tailwind and crosswind up to 0.1, without rounding values used for limit comparison.

**Status:** Implemented. Tests: `frontend/src/core/logic/wind-components.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/manual-wind-components.feature`.

### REQ-WX-007b: Manual wind input rejection

If a required manual wind input is missing or outside 1–360° (speed 0–200), then the system shall show no wind components. Calm wind and a retrieved `VRB` wind (REQ-WX-104) require no direction.

**Status:** Implemented. Tests: `frontend/src/core/logic/wind-components.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/manual-wind-components.feature`.

### REQ-WX-007c: Manual wind in briefing

When valid manual wind components are available, the system shall include them and their inputs in the briefing.

**Status:** Implemented. Tests: `frontend/src/modules/export/briefing-pdf.int.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/manual-wind-components.feature`.

### REQ-WX-007d: Wind direction reference

The system shall label retrieved METAR, TAF and model wind directions as true with their source, and shall treat a manual wind direction and a runway heading as having the reference the pilot declares (true, magnetic or not stated; default not stated).

**Status:** Implemented. Tests: `frontend/src/core/logic/wind-components.spec.ts`, `frontend/src/modules/performance/components/ManualWindComponentPanel.spec.ts`.

### REQ-WX-007e: Reference conversion

Where the wind direction and runway heading have different declared references, the advisory comparison shall convert the wind direction only with a pilot-entered variation in degrees east or west, labelled pilot-entered and unverified.

**Status:** Implemented. Tests: `frontend/src/core/logic/wind-components.spec.ts`.

### REQ-WX-007f: Unreconciled references

If the references differ without a variation, or one is not stated, then the system shall mark the components as calculated with unreconciled references, shall not state a common reference in the Briefing Pack, and shall keep wind limit warnings active.

**Status:** Implemented. Tests: `frontend/src/core/logic/wind-limits.spec.ts`, `frontend/src/modules/export/briefing-pdf.int.spec.ts`.

### REQ-WX-008: Weather Metadata Display

While an applied METAR value remains unchanged, the system shall display its source and observation time.

While a METAR or TAF is displayed, the system shall update its age at least once per minute and on return to a visible page, rounding up except below one minute ("less than 1 min ago").

**Status:** Implemented. Test: `frontend/src/modules/weather/WeatherPanel.spec.ts` (copied observation source and time, removed on edit; age advance, visibility return, unmount).

### REQ-WX-009: Wind Limit Exceedance Notification

If a wind or gust component exceeds a stored Demonstrated limit, then the system shall emit WARNING `WARN-WX-001` identifying that exceedance.

The system shall compare the stored wind limits with the departure wind, the destination wind of a flight to another aerodrome and the wind of a planned alternate, each on its selected runway, and name the destination or alternate in its warnings.

While the selected profile has a Limit or Demonstrated wind limit and the wind comparison is not valid, the system shall show a non-dismissible "Wind limits not checked" advisory in the Wind panel and state "Wind limits: not checked" in the briefing pack, each naming the missing or invalid runway heading, wind direction or wind speed. For the destination and alternate, the advisory also names a runway not selected, an unreadable gust or an uncertain wind reference.

Manual steady wind is compared with stored total-wind, tailwind and crosswind values in knots; for a changing direction the components of REQ-WX-105 are compared. Pilot-entered gusts are also compared with stored maximum-gust values. Equality is not an exceedance. A METAR gust that is not below the mean wind and within the supported range is kept with the METAR wind, labelled retrieved and unverified, and compared the same way; a pilot-entered gust takes precedence; calm or invalid groups offer no gust; gusts contribute to conservative tailwind and crosswind components used for performance corrections. Missing or invalid inputs do not imply safety, and the advisory clears when the comparison is valid; it has no new notification code and no export gate; pilot-entered gusts use the same direction and unit and are cleared when the effective steady wind direction, speed, unit or source changes.

**Status:** Implemented. Tests: `frontend/src/core/logic/wind-limits.spec.ts`, `frontend/src/core/logic/wind-limits.legs.spec.ts`, `frontend/tests/e2e/features/phase-b-flight-preparation/destination-wind-limits.feature`, `frontend/tests/e2e/features/phase-b-flight-preparation/manual-wind-components.feature` (synthetic aircraft and inputs).

### REQ-WX-010: TAF retrieval

When a user enters an ICAO airport code, the system shall retrieve the current TAF from the configured aviation weather service.

**Status:** Implemented. Tests: `frontend/src/modules/weather/TafView.spec.ts` (request URL, raw TAF, failure and offline), `frontend/src/modules/weather/WeatherPanel.spec.ts`.

### REQ-WX-011: Hard wind limit warning

If a wind or gust component exceeds a stored Limit value, then the system shall emit CRITICAL `CRIT-WX-001` identifying that exceedance.

**Status:** Implemented. Tests: `frontend/src/core/logic/wind-limits.spec.ts`, `frontend/src/modules/performance/components/ManualWindComponentPanel.spec.ts`.

### REQ-WX-012: Weather temperature population

While forecast weather is unavailable, when the pilot selects a valid current METAR temperature, the system shall apply it to the Flight Prep temperature input.

**Status:** Implemented. Test: `frontend/src/modules/weather/WeatherPanel.spec.ts` (pilot chooses the METAR temperature; nothing is applied automatically).

### REQ-WX-013: Weather QNH population

While forecast weather is unavailable, when the pilot selects a valid current METAR QNH, the system shall apply it to the Flight Prep QNH input.

**Status:** Implemented. Test: `frontend/src/modules/weather/WeatherPanel.spec.ts` (pilot chooses the METAR QNH; nothing is applied automatically).

### REQ-WX-014: Pilot-entered forecast application

When the pilot selects a valid forecast value entered for a future local time and location, the system shall apply that value to Flight Prep with its manual provenance.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (future selection, manual provenance in the applied source).

### REQ-WX-092: Decimal comma in forecast entries

When the pilot enters forecast coordinates, temperature, QNH or wind with one decimal comma or point, the system shall treat both separators equally and pass the value on with a decimal point.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (comma and point, coordinates sent with a point).

### REQ-WX-093: Ambiguous decimal separators

If a forecast entry contains more than one separator, or a QNH in hPa is a comma followed by exactly three digits, the system shall reject the value.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (repeated, mixed and thousands separators rejected).

### REQ-WX-015: Forecast selection changes

When the pilot changes the forecast phase, location or time, the system shall clear the entered forecast values.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (phase, location and time changes).

### REQ-WX-016: Pilot-declared QNH validity

When the pilot declares a QNH validity interval, the system shall allow application only when the selected flight time is within its start-inclusive, end-exclusive interval.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (start included, end excluded).

### REQ-WX-017: QNH unit drafts

When the pilot switches forecast QNH units, the system shall retain the separate entry and its source details for each unit until the selection or QNH entry is cleared.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (hPa, inHg and mmHg drafts, both switch directions, cleared with the selection or entry; per-unit conversion and range limits).

## Design References

- **<a name="notificationScheme"></a>Notification Scheme:** [`docs/architecture/notification_schema.md`](../architecture/notification_schema.md)

### REQ-WX-018: Clear one QNH draft

When the pilot clears the selected forecast QNH draft, the system shall retain the other unit’s draft.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (other unit’s draft retained).

### REQ-WX-019: Manual QNH entry access

When the pilot selects manual QNH entry, the system shall focus the forecast QNH input.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (focus moves to the QNH input).

### REQ-WX-020: Nonexistent local forecast times

When a selected forecast time or declared QNH source or validity time does not exist in the device time zone, the system shall prevent application of the affected forecast value.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (Europe/Berlin spring clock change for flight, QNH source and validity times).

### REQ-WX-021: Repeated local QNH times

When a QNH flight, source or validity time occurs twice in the device time zone, the system shall require the pilot to confirm the displayed UTC interpretations before applying QNH.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (Europe/Berlin autumn clock change; flight and QNH application wait for confirmation).

### REQ-WX-022: QNH source time type

When the pilot declares a QNH source time type, the system shall retain it with the applied QNH provenance.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (time type in the applied provenance, per unit).

### REQ-WX-023: Current QNH before replacement

While a pilot-entered forecast QNH is present, the system shall show the current Flight Prep QNH and its unit or indicate that it is empty.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (current Flight Prep QNH and unit shown before replacement). The empty state reads "not entered" for pilot entries and "empty" for the DWD estimate.

### REQ-WX-024: QNH validity feedback

When a declared QNH validity interval cannot be applied, the system shall explain the validity error.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (missing, reversed, before-start and at-end validity errors).

### REQ-WX-025: UTC QNH time entry

When the pilot copies a representable UTC time to a QNH source or validity field, the system shall convert it to device-local time.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (UTC copy keeps the instant).

### REQ-WX-026: Unrepresentable UTC QNH time

When a UTC time maps to the second occurrence of a repeated local time, the system shall reject copying it to a QNH time field.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (second occurrence rejected).

### REQ-WX-027: UTC flight time entry

When the pilot selects a representable UTC flight time, the system shall convert it to device-local time.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (UTC flight time converted to local time).

### REQ-WX-028: Unrepresentable UTC flight time

When a UTC flight time maps to the second occurrence of a repeated local time, the system shall reject it.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (second occurrence rejected).

### REQ-WX-060: Model gust forecast

When a global model gust forecast is available for the selected hour, the system shall show the maximum gust for the preceding hour without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-061: Model precipitation probability

When a global model precipitation probability is available for the selected hour, the system shall show the probability for the preceding hour without determining runway conditions.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-029: Model cloud cover and visibility

When global model cloud cover or visibility is available for the selected hour, the system shall show it as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-030: Model dew point

When global model dew point is available for the selected hour, the system shall show it as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-031: Model precipitation amount

When a global model precipitation amount is available for the selected hour, the system shall show the total for the preceding hour without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-032: Model freezing level

When a global model freezing level is available for the selected hour, the system shall show it in metres above mean sea level as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-033: Model CAPE

When a global model convective available potential energy is available for the selected hour, the system shall show it in J/kg as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-034: Model cloud cover layers

When global model low, mid or high cloud cover is available for the selected hour, the system shall show each available layer in percent as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-035: Model snowfall

When a global model snowfall is available for the selected hour, the system shall show it in centimetres for the preceding hour as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-036: Model sea-level pressure

When a global model mean sea-level pressure is available for the selected hour, the system shall show it in hectopascals labelled as not aviation QNH without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-037: Model weather classification

When a global model WMO weather code of a known category is available for the selected hour, the system shall show its description as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-038: Model boundary layer height

When a global model boundary layer height is available for the selected hour, the system shall show it in metres as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-039: Model relative humidity

When a global model 2 m relative humidity is available for the selected hour, the system shall show it in percent as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-040: Model lifted index

When a global model lifted index is available for the selected hour, the system shall show it as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-041: Model convective inhibition

When a global model convective inhibition is available for the selected hour, the system shall show it in J/kg as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-042: Model 80 m wind

When a global model wind at 80 m above ground is available for the selected hour, the system shall show it in knots and true degrees as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-043: Model 850 hPa wind

When a global model wind at the 850 hPa pressure level is available for the selected hour, the system shall show it in knots and true degrees, with the model temperature and geopotential height where available, as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-044: Model dew point spread

When a global model 2 m temperature and dew point are both available for the selected hour, the system shall show their difference in °C as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-045: Model daylight flag

When a global model day or night flag is available for the selected hour, the system shall show it as a model sun-position value, not sunrise, sunset or legal night, without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-046: Model snow depth

When a global model snow depth is available for the selected hour, the system shall show it in metres as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-047: Model 700 hPa wind

When a global model wind at the 700 hPa pressure level is available for the selected hour, the system shall show it in knots and true degrees, with the model geopotential height where available, as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-048: Model 500 hPa wind

When a global model wind at the 500 hPa pressure level is available for the selected hour, the system shall show it in knots and true degrees, with the model geopotential height where available, as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-049: Model 925 hPa wind

When a global model wind at the 925 hPa pressure level is available for the selected hour, the system shall show it in knots and true degrees, with the model geopotential height where available, as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-050: Model 600 hPa wind

When a global model wind at the 600 hPa pressure level is available for the selected hour, the system shall show it in knots and true degrees, with the model geopotential height where available, as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-051: Model 800 hPa wind

When a global model wind at the 800 hPa pressure level is available for the selected hour, the system shall show it in knots and true degrees, with the model geopotential height where available, as model data without applying it to calculations.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast.spec.ts` (parsing and plausibility), `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (display as model data, nothing applied).

### REQ-WX-052: DWD model forecast

When the pilot requests DWD model weather for valid coordinates and a future forecast hour, the system shall offer available temperature and wind values with their source and retrieval time.

**Status:** Implemented. Tests: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (DWD request, source and retrieval time in the applied provenance), `frontend/src/modules/weather/forecast.spec.ts`.

### REQ-WX-053: TAF wind

While the planned time of an aerodrome lies more than 60 minutes after its METAR observation, or after the present where no METAR is shown, and its TAF is valid at that time, the system shall propose the TAF wind for that time, gust included, marked as forecast with station, issue time and validity.

Where BECMG, TEMPO, INTER or PROB groups cover the planned time, the system shall propose the strongest applicable wind, judged by the higher of mean and gust, name its group and list the other applicable winds.

While a TAF wind proposed from several applicable winds is in the inputs, the system shall calculate each runway direction with the lowest headwind or highest tailwind and the largest crosswind of those winds, shall judge the wind limits on each of them, and shall count a variable wind as tailwind and as crosswind.

If the strongest applicable wind cannot be taken as an input, then the system shall propose no wind and shall show that wind with its group.

**Status:** Implemented. Tests: `frontend/src/modules/weather/forecast-worst-wind.spec.ts`, `frontend/src/modules/weather/taf-forecast.spec.ts`, `frontend/src/modules/weather/WeatherPanel.spec.ts`, `frontend/tests/offline-production/planned-weather.spec.ts`.

### REQ-WX-054: Observation mark

While the planned time of an aerodrome differs by more than 60 minutes from its METAR observation, the system shall mark every value proposed or used from that METAR as an observation that is not for the planned time.

If no TAF wind exists for the planned time because the TAF is missing, unreadable or not valid then, then the system shall state the reason and propose the METAR wind as an observation.

The system shall judge each used value against the currently planned time and carry the mark to the Summary and the Briefing Pack.

**Status:** Implemented. Tests: `frontend/src/modules/weather/plan-time.spec.ts`, `frontend/src/modules/weather/WeatherPanel.spec.ts`, `frontend/tests/offline-production/planned-weather.spec.ts`.

### REQ-WX-062: Derived model altimeter estimate

When valid DWD model surface pressure and matching grid elevation are available for the selected hour, the system shall offer their ISA-derived altimeter-setting estimate as an explicitly labelled model value for pilot-selected replacement.

**Status:** Implemented. Tests: `frontend/src/modules/weather/components/ForecastSelection.spec.ts` (labelled estimate, applied only on the pilot’s selection), `frontend/src/modules/weather/forecast.spec.ts`, `frontend/src/core/logic/model-qnh.spec.ts`.

### REQ-WX-055: Shared weather inputs

The system shall keep one session-only set of temperature, wind direction, speed, gust and QNH, entered in Weather and read by Performance, Flight Prep and the wind-component and limit comparison.

**Status:** Implemented. Tests (synthetic inputs, software behaviour only): `frontend/tests/e2e/features/phase-b-flight-preparation/weather-first-inputs.feature`, `frontend/src/modules/performance/components/ManualWindComponentPanel.spec.ts`, and Flight Prep reuse in `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.handover.spec.ts`.

### REQ-WX-056: Weather input precedence

While a Performance temperature, QNH or wind field holds an entry, the system shall use that entry instead of the shared value and shall state on the field that it overrides Weather.

**Status:** Implemented. Tests: `frontend/src/core/logic/weather-inputs.spec.ts` (precedence), `frontend/tests/e2e/features/phase-b-flight-preparation/weather-first-inputs.feature` (temperature override statement).

### REQ-WX-057: Retrieved value copy

When the pilot chooses to copy a METAR, TAF or forecast value into the shared set, the system shall label it as retrieved and unverified until the pilot edits it.

**Status:** Implemented. Test: `frontend/src/modules/weather/stores/weather-inputs.store.spec.ts`.

### REQ-WX-058: Offline weather entry

While the browser is offline, the system shall accept manually entered shared weather inputs without substituting any value.

**Status:** Implemented. Test: `frontend/tests/e2e/features/phase-b-flight-preparation/weather-first-inputs.feature`.

### REQ-WX-059: Briefing weather snapshot

When the pilot opens the Briefing Pack, the system shall show current preparation weather inputs with their source, time and unavailable states as unverified.

When a weather input or its source changes, the system shall invalidate the open Briefing Pack snapshot.

**Status:** Implemented. Test: `frontend/src/modules/export/mb-print.int.spec.ts` (source, time and unavailable states shown as unverified; preview invalidated on change).

### REQ-WX-063: Weather entry number format

If a non-blank Weather temperature, wind direction, wind speed, gust or QNH entry is not a usable number, then the system shall show an error naming that field at the field.

**Status:** Implemented. Tests: `frontend/src/core/logic/entry-checks.spec.ts`, `frontend/src/modules/weather/WeatherPanel.spec.ts`.

### REQ-WX-064: Weather wind bounds

If a Weather wind direction is outside 1–360°, or a wind speed or gust is outside 0–200 in the selected speed unit, then the system shall show an error naming that field at the field.

**Status:** Implemented. Test: `frontend/src/core/logic/entry-checks.spec.ts`.

### REQ-WX-065: Weather gust below wind speed

If the Weather gust speed is below the wind speed, then the system shall show an error at the gust field.

**Status:** Implemented. Tests: `frontend/src/core/logic/entry-checks.spec.ts`, `frontend/src/modules/weather/WeatherPanel.spec.ts`.

### REQ-WX-066: Rejected Weather entry retention

When the system reports a Weather entry error or range warning, the system shall retain the entered text unchanged.

**Status:** Implemented. Test: `frontend/src/modules/weather/WeatherPanel.spec.ts`.

### REQ-WX-094: Briefing report text

While the Weather panel shows a retrieved METAR or TAF, the system shall include in the Briefing Pack its raw text, station and observation or issue time; the pack states unverified data once on page one.

**Status:** Implemented. Tests: `frontend/src/modules/export/mb-print.int.spec.ts`, `frontend/src/modules/export/briefing-pdf.int.spec.ts`, `frontend/src/modules/weather/WeatherPanel.spec.ts`.

### REQ-WX-095: Briefing stale report

If an included METAR is more than 60 minutes old or an included TAF has reached its validity end, then the system shall label that report as stale in the Briefing Pack.

**Status:** Implemented. Test: `frontend/src/modules/export/mb-print.int.spec.ts`.

### REQ-WX-096: Briefing missing report

If the Weather panel shows neither a retrieved METAR nor a retrieved TAF, then the system shall state "No METAR/TAF retrieved" in the Briefing Pack.

**Status:** Implemented. Test: `frontend/src/modules/export/mb-print.int.spec.ts`.

### REQ-WX-097: Briefing report invalidation

When an included report is replaced, discarded or becomes stale, the system shall invalidate the open Briefing Pack snapshot before printing or downloading it.

**Status:** Implemented. Test: `frontend/src/modules/export/mb-print.int.spec.ts`.

### REQ-WX-098: Report text retention

The system shall keep retrieved METAR and TAF text out of the saved flight preparation draft and the JSON export.

**Status:** Implemented. Test: `frontend/src/modules/mass-balance/views/__tests__/MassBalanceView.handover.spec.ts`.

### REQ-WX-099: Conditions once per aerodrome

The system shall take temperature, QNH and wind once for each aerodrome of the flight (departure, destination and optional alternate), by METAR or TAF for its ICAO station or by manual entry.

The system shall derive each aerodrome's pressure altitude from its own QNH and the elevation of its saved runway and its wind components from its own wind and runway bearing, using the conservative derivation of Performance.

Where a departure runway is saved and no source is chosen, the system shall derive the takeoff pressure altitude from the departure QNH and elevation, and a QNH or elevation typed in Performance shall override them.

**Status:** Implemented for entry, derived values and the takeoff pressure altitude; landing calculation at the destination is not yet part of Performance. Tests: `frontend/src/modules/flight-plan/services/aerodrome-summary.spec.ts`, `frontend/src/modules/performance/composables/pressure-altitude-input.int.spec.ts`, `frontend/tests/offline-production/flight-section.spec.ts`.


### REQ-WX-100: One-tap conditions

When the pilot chooses "Get weather for all aerodromes", the system shall retrieve the current METAR and TAF of every aerodrome of the flight that has an ICAO indicator, without a typed station code and not before that choice.

The system shall offer each aerodrome's wind, temperature and QNH with their station, report time and age in one proposal that a single "Use" action applies, and shall change no weather input before that action.

The proposal shall name every value the pilot typed that "Use" would replace and every value the report does not supply.

If the report contains a wind, temperature or QNH group that is not taken over, then the system shall show that group, ask for manual entry and not state that the value is missing from the report.

The system shall use no value of a METAR older than 60 minutes.

If no report can be shown for an aerodrome, then the system shall state the reason at that aerodrome and leave manual entry and the other aerodromes unchanged.

**Status:** Implemented. Tests: `frontend/src/modules/weather/WeatherPanel.spec.ts`, `frontend/tests/offline-production/conditions-all.spec.ts`.

### REQ-WX-101: Planned times of a flight

The system shall take one planned departure time for the flight. Where a trip time is entered, the system shall derive the arrival time from it; otherwise the system shall take the arrival time from the pilot. The alternate time is the arrival plus the entered flight time to the alternate.

While a local flight has an arrival time, the system shall name the strongest wind forecast for the return.

**Status:** Implemented. Tests: `frontend/src/modules/flight-plan/services/planned-times.spec.ts`, `frontend/tests/offline-production/planned-weather.spec.ts`.

### REQ-WX-102: Values of a former aerodrome

When another aerodrome is chosen for a leg, the system shall remove the values retrieved for another station and name them as missing there. The system shall keep values the pilot typed.

**Status:** Implemented. Tests: `frontend/src/modules/flight-plan/stores/flight-plan.store.spec.ts`, `frontend/tests/offline-production/planned-weather.spec.ts`.

### REQ-WX-103: No repeated station or time

The time-specific forecast tool shall take station and time of the selected flight phase from the flight where the flight has them and shall not ask for them. For a forecast service, the system shall use the nearest full hour and state it.

**Status:** Implemented. Test: `frontend/src/modules/weather/components/ForecastSelection.spec.ts`.

### REQ-WX-104: Changing wind direction in a report

When a METAR states a direction range (`dddVddd`) or `VRB` with a readable speed, the system shall offer the wind with its mean direction, speed, gust and range, or as `VRB`, like any other wind.

While a wind with a changing direction is in the inputs, the system shall show the range at the wind entry and offer to remove it.

When a wind direction is typed, the system shall remove the range.

The system shall keep the range in flight preparation drafts, the return flight and the data file.

**Status:** Implemented. Tests: `frontend/src/modules/weather/metar-values.spec.ts`, `frontend/src/modules/weather/direction-range.int.spec.ts`, `frontend/tests/offline-production/wind-range.spec.ts`.

### REQ-WX-105: Least favourable direction in a range

While a wind has a direction range, the system shall calculate each runway direction with the lowest headwind or highest tailwind and the largest crosswind of any direction from the first bound clockwise to the second, each component on its own, and shall judge the wind limits on the same components.

While a wind is `VRB`, the system shall count its full speed as tailwind and as crosswind.

The system shall name the range used in the runway row and the Briefing Pack.

**Status:** Implemented. Tests: `frontend/src/core/logic/wind-components.direction-range.spec.ts` (compared with a 1° scan), `frontend/tests/offline-production/wind-range.spec.ts`.
