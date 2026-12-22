@performance @offline @advanced-open
Feature: Offline manual wind components
  Synthetic entries prove browser wiring only, never weather or a runway assessment.

  Scenario: Wind entered in mph is computed and shown in mph
    Given the manual runway viewport is 390 by 844
    And the pilot opens Performance and then loses connectivity
    When the pilot enters runway heading "270", wind from "330" and speed "20" "mph"
    Then the wind components show "Headwind" "10.0 mph" and crosswind "17.4 mph from the right"

  Scenario: The preferred wind unit sets the unit of an empty wind entry
    Given the manual runway viewport is 390 by 844
    And the pilot opens Performance and then loses connectivity
    When the pilot prefers wind speed unit "km/h"
    Then the empty manual wind entry uses the unit "km/h"

  Scenario: Wind components follow a non-kt wind unit preference
    Given the manual runway viewport is 390 by 844
    And the pilot opens Performance and then loses connectivity
    When the pilot prefers wind speed unit "mph"
    And the pilot enters runway heading "270", wind from "330" and speed "20" "kt"
    Then the wind components show "Headwind" "11.5 mph" and crosswind "20.0 mph from the right"

  Scenario Outline: UJ-E-002 Compute wind components while offline
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance and then loses connectivity
    When the pilot enters runway heading "270", wind from "330" and speed "20" "kt"
    Then the wind components show "Headwind" "10.0 kt" and crosswind "17.4 kt from the right"
    When the pilot enters runway heading "270", wind from "150" and speed "20" "kt"
    Then the wind components show "Tailwind" "10.0 kt" and crosswind "17.4 kt from the left"
    And the wind components are labelled as user-entered and advisory
    And the wind component evidence is captured as "offline-<width>"
    When the pilot enters runway heading "270", wind from "VRB" and speed "20" "kt"
    Then no wind components are shown

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Compute wind components online
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot enters runway heading "360", wind from "10" and speed "10" "kt"
    Then the wind components show "Headwind" "9.8 kt" and crosswind "1.8 kt from the right"
    And the wind component evidence is captured as "online-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Wind components follow the selected runway heading
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot saves runway "09" with bearing "92"
    And the pilot enters wind from "92" and speed "10" "kt" without a runway heading
    Then the wind components show "Headwind" "10.0 kt" and crosswind "0.0 kt"
    When the pilot saves runway "27" with bearing "272"
    Then the wind components show "Tailwind" "10.0 kt" and crosswind "0.0 kt"
    And the wind component evidence is captured as "runway-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Wind controls remain reachable in Flight Prep
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters runway heading "270", wind from "330" and speed "20" "kt"
    Then the wind components show "Headwind" "10.0 kt" and crosswind "17.4 kt from the right"
    And the Flight Prep wind controls are reachable by keyboard at "<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Briefing includes current manual wind only
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters runway heading "270", wind from "330" and speed "20" "kt"
    And the pilot opens the briefing pack
    Then the briefing pack states "Headwind: 10.0 kt."
    And the briefing pack states "Crosswind: 17.4 kt from the right"
    And the briefing pack states "See Performance for the wind used in corrections"
    And the briefing pack evidence is captured as "wind-<width>"
    When the pilot returns from the briefing pack
    And the pilot enters runway heading "270", wind from "VRB" and speed "20" "kt"
    Then no wind components are shown
    When the pilot opens the briefing pack
    Then the briefing pack does not contain manual wind components

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: UJ-E-004 Compare synthetic aircraft wind limits in Flight Prep and briefing
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot imports a synthetic aircraft with wind limits
    And the pilot selects the imported aircraft "D-WIND" in Flight Prep
    And the pilot enters runway heading "270", wind from "150" and speed "20" "kt"
    Then the manual wind warnings show both exceedances
    And the CRITICAL alert "CRITICAL CRIT-WX-001" is flashing without a dismiss control
    When the pilot prefers reduced motion
    Then the CRITICAL alert "CRITICAL CRIT-WX-001" is static without a dismiss control
    When the pilot opens the briefing pack
    Then the briefing pack states "WARNING: Crosswind exceeds Demonstrated 10 kt"
    And the briefing pack states "CRITICAL: Tailwind exceeds Limit 5 kt"
    When the pilot returns from the briefing pack
    And the pilot enters runway heading "270", wind from "VRB" and speed "20" "kt"
    Then no wind components are shown
    When the pilot opens the briefing pack
    Then the briefing pack does not contain manual wind components

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Signal when wind limits could not be checked
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot imports a synthetic aircraft with wind limits
    And the pilot selects the imported aircraft "D-WIND" in Flight Prep
    And the pilot enters wind from "150" and speed "20" "kt" without a runway heading
    Then the wind limits not checked advisory names "runway heading missing"
    And the wind limits advisory evidence is captured
    When the pilot opens the briefing pack
    Then the briefing pack states "Wind limits: not checked — runway heading missing"
    When the pilot returns from the briefing pack
    And the pilot enters runway heading "270", wind from "150" and speed "20" "kt"
    Then the wind limits not checked advisory is gone

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Briefing adds the preferred wind unit to components and limits
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot imports a synthetic aircraft with wind limits
    And the pilot selects the imported aircraft "D-WIND" in Flight Prep
    And the pilot prefers wind speed unit "km/h"
    And the pilot enters runway heading "270", wind from "150" and speed "20" "kt"
    And the pilot opens the briefing pack
    Then the briefing pack states "Tailwind: 10.0 kt (18.6 km/h)."
    And the briefing pack states "Crosswind: 17.4 kt (32.1 km/h) from the left."
    And the briefing pack states "Crosswind exceeds Demonstrated 10 kt (18.5 km/h) (manual wind)"
    And the briefing pack states "Tailwind exceeds Limit 5 kt (9.2 km/h) (manual wind)"
    And the briefing wind section evidence is captured as "wind-units-<width>"
    When the pilot returns from the briefing pack
    And the pilot prefers wind speed unit "kt"
    And the pilot opens the briefing pack
    Then the briefing pack states "Tailwind: 10.0 kt."
    And the briefing pack states "Tailwind exceeds Limit 5 kt (manual wind)"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Compare manual gusts and clear stale warnings
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot imports a synthetic aircraft with wind limits
    And the pilot selects the imported aircraft "D-WIND" in Flight Prep
    And the pilot enters runway heading "270", wind from "150" and speed "5" "kt"
    And the pilot enters a gust of "20"
    Then the gust warnings appear and evidence is captured
    When the pilot opens the briefing pack
    Then the briefing pack states "Crosswind exceeds Demonstrated 10 kt (manual gust)"
    And the briefing pack states "Tailwind exceeds Limit 5 kt (manual gust)"
    And the briefing pack states "Gust exceeds Limit 15 kt (manual gust)"
    When the pilot returns from the briefing pack
    And the pilot enters runway heading "270", wind from "VRB" and speed "5" "kt"
    Then the gust is cleared

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Wind references are declared, converted only with a variation and shown in the briefing
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters unreferenced heading "270", wind from "330" and speed "20" "kt"
    Then the wind components name the missing variation
    When the pilot opens the briefing pack
    Then the briefing pack does not contain manual wind components
    When the pilot returns from the briefing pack
    When the pilot declares a magnetic runway heading and a true wind with variation "10" "E"
    Then the wind components show "Headwind" "12.8 kt" and crosswind "15.4 kt from the right"
    When the pilot opens the briefing pack
    Then the briefing pack states "converted from true to magnetic"
    And the briefing pack evidence is captured as "wind-reference-<width>"
    When the pilot returns from the briefing pack
    And the pilot declares the wind reference "Not stated"
    And the pilot opens the briefing pack
    Then the briefing pack states "unstated reference bounded by stored variation"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
