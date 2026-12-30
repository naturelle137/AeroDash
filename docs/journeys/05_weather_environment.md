# User Journeys - Phase E: Weather & Environment

These journeys use synthetic aircraft and weather for software verification, not operational POH data.

## <a name="UJ-E-001"></a>UJ-E-001: Rain and a manual surface override

A pilot retrieves a METAR and chooses to copy its temperature, wind and QNH into Flight Prep. The pilot pastes a synthetic rain METAR for a paved runway; the app suggests Wet. The pilot saves the runway, then changes the condition to Dry. The saved manual surface no longer carries the METAR provenance. The pilot remains responsible for confirming actual conditions.

Evidence: `metar.feature`, UJ-E-001

## <a name="UJ-E-002"></a>UJ-E-002: Crosswind awareness offline

A pilot enters runway heading and wind manually while offline. The app displays headwind and crosswind components with direction, updates them for a changed wind, and labels them as user-entered and advisory. A typed variable direction does not produce components; a retrieved range or `VRB` wind counts at its least favourable direction.

Evidence: `manual-wind-components.feature`, UJ-E-002

## <a name="UJ-E-003"></a>UJ-E-003: Deep winter departure

A pilot enters a temperature below a synthetic aircraft's table minimum. When the table decreases along the temperature axis, a conservative boundary cap is unsupported: the app withholds distances and explains why. For nondecreasing tables the lower boundary is used and marked estimated, as specified by REQ-PF-011 and REQ-PF-085. Neither case establishes an operational aircraft limit.

Evidence: `extrapolation-acknowledgment.feature`, UJ-E-003

## <a name="UJ-E-004"></a>UJ-E-004: Wind limit classification

A pilot enters wind for a synthetic aircraft with a demonstrated crosswind value and a hard tailwind limit. Flight Prep and the briefing distinguish the advisory WARNING from the CRITICAL limit exceedance. When wind direction becomes variable, the components and associated briefing entries are removed.

Evidence: `manual-wind-components.feature`, UJ-E-004
