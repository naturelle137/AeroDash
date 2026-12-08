# User Journeys - Phase F: Fuel & Endurance

Focus: Fuel management, endurance calculations, and fuel type interactions.

The examples use synthetic aircraft and values for software verification, not POH data.

## <a name="UJ-F-001"></a>UJ-F-001: Endurance and consumption units

**Persona:** Pilot

**Context:** Planning a flight with a synthetic aircraft and checking fuel endurance.

**Goal:** Compare the fuel plan when the same consumption is entered in litres or US gallons.

| Phase | User action | Observable system reaction |
| :--- | :--- | :--- |
| **Fuel plan** | Plans 120 minutes, a 30-minute reserve and a consumption of 37.85411784 L/h. | The fuel plan displays endurance, trip fuel and reserve fuel. |
| **Unit change** | Enters the equivalent consumption of 10 US gal/h. | The displayed endurance and fuel quantities remain the same. |

**Outcome:** Equivalent consumption entries produce the same fuel plan.

Evidence: `fuel-volume-units.feature`, UJ-F-001

## <a name="UJ-F-002"></a>UJ-F-002: Fuel type density mix-up

**Persona:** Pilot / Fleet Operator

**Context:** A synthetic aircraft tank permits fuel types with different densities.

**Goal:** Avoid an ambiguous conversion from fuel volume to mass.

| Phase | User action | Observable system reaction |
| :--- | :--- | :--- |
| **Volume entry** | Enters 50 L in the tank. | The system reports that the volume cannot be converted because the permitted fuel types have different densities. |
| **Correction guidance** | Reads the explanation. | The system directs the pilot to set a single fuel type or a mass unit in the Fleet editor. |

**Outcome:** The system does not silently choose a density for an ambiguous volume entry.

Evidence: `fuel-volume-units.feature`, UJ-F-002
