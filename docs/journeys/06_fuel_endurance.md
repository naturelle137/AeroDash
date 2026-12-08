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

**Context:** A club pilot plans with a gasoline aircraft (MoGas/AvGas), then switches to a similar diesel aircraft (Jet A-1/Diesel). Both are synthetic, with 750 kg empty mass and 100 kg payload.

**Goal:** Avoid a hidden mass error when switching between aircraft with different fuel densities.

| Phase | User action | Observable system reaction |
| :--- | :--- | :--- |
| **Gasoline aircraft** | Enters 100 L in the tank. | The system shows 72 kg of fuel at 0.72 kg/L and a takeoff mass of 922.0 kg. |
| **Aircraft switch** | Switches to the diesel aircraft and enters the same 100 L. | The system shows 84 kg of fuel at 0.84 kg/L and a takeoff mass of 934.0 kg. |
| **Mass comparison** | Reviews the envelope chart. | The chart reports the 12 kg higher takeoff mass. |
| **Ambiguous tank** | Enters a volume in a tank permitting fuels of different density. | The system does not convert it and directs the pilot to set a single fuel type or a mass unit in the Fleet editor. |

**Outcome:** The pilot sees the 12 kg difference for the same volume; the system never silently chooses a density for an ambiguous tank.

Evidence: `fuel-volume-units.feature`, UJ-F-002
