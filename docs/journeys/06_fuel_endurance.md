# User Journeys - Phase F: Fuel & Endurance

Focus: Fuel management, endurance calculations, and fuel type interactions.

The examples use synthetic aircraft and values for software verification, not POH data.

## <a name="UJ-F-001"></a>UJ-F-001: Endurance and reserve check

**Persona:** Pilot

**Context:** Planning a flight with a synthetic aircraft and checking fuel endurance.

**Goal:** Identify and resolve a fuel shortfall for the planned trip and reserve.

| Phase | User action | Observable system reaction |
| :--- | :--- | :--- |
| **Fuel plan** | Loads 50 kg of fuel, including 10 kg unusable, and enters a consumption of 20 kg/h. | The system shows 40 kg usable fuel and 120 minutes of endurance. |
| **Flight time entry** | Plans 110 minutes with a 30-minute reserve. | The system warns that fuel is insufficient for the trip plus reserve. |
| **Adjustment** | Shortens the trip to 60 minutes while retaining the reserve. | The shortfall warning clears. |

**Outcome:** The pilot sees and resolves the planned fuel shortfall.

Evidence: `unusable-fuel.feature`, UJ-F-001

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
