@advanced-open
Feature: Warnings can be dismissed or stay at their field and critical notifications stay
  As a pilot
  I want a warning to be dismissible and a critical notification to stay in view
  So that I can clear a known notice without hiding a limit breach

  Rule: Mass & Balance banner

    Background:
      Given the fleet holds the synthetic Mass & Balance test aircraft
      And the pilot starts a new flight preparation

    @e2e @module-mb @REQ-UI-030
    Scenario Outline: Dismissing a warning hides only its banner
      When the viewport for occupancy is <width> pixels wide
      And the pilot selects aircraft "D-ECSM"
      And loads a pilot, a rear passenger, and training fuel
      Then the Mass & Balance banner is labelled "WARNING"
      When the pilot dismisses the warning banner
      Then the Mass & Balance banner is not displayed
      And the active preparation notifications still list "Draft Profile Active"

      Examples:
        | width |
        | 1440  |
        | 390   |

    @e2e @module-mb @REQ-UI-031
    Scenario Outline: A critical notification cannot be dismissed and flashes only without reduced motion
      When the viewport for occupancy is <width> pixels wide
      And the pilot prefers <motion> motion
      And the pilot selects aircraft "D-ECSM"
      And loads four heavy adults and maximum baggage
      Then the Mass & Balance banner is labelled "CRITICAL"
      And the Mass & Balance banner offers no dismiss control
      And the critical banner is <rendering>

      Examples:
        | width | motion  | rendering |
        | 1440  | normal  | flashing  |
        | 1440  | reduced | static    |
        | 390   | normal  | flashing  |
        | 390   | reduced | static    |

  Rule: Performance and wind limit warnings

    @e2e @module-pf @REQ-UI-030
    Scenario Outline: A dismissed safety factor warning returns when it recurs and stays in the briefing
      Given the raw POH workflow viewport is <width> by <height>
      When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
      And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
      And the pilot enters pressure altitude "1000" ft directly
      And the pilot sets temperature "10" °C in Flight Prep
      And the pilot selects manual configuration "s9"
      And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
      And the pilot enters takeoff headwind "0" kt and slope "0" %
      And the pilot selects the takeoff safety factor "Manual (in-service factor)"
      Then the warning "takeoff safety factor" is a labelled dismissible alert
      When the pilot dismisses the "takeoff safety factor" warning
      Then the takeoff safety factor warning is "absent"
      And the active preparation notifications still list "safety factor"
      When the pilot opens the briefing pack
      Then the briefing pack states "safety factor"
      When the pilot returns from the briefing pack
      And the pilot selects the takeoff safety factor "EASA standard (1.25 take-off, 1.43 landing)"
      And the pilot selects the takeoff safety factor "Manual (in-service factor)"
      Then the takeoff safety factor warning is "shown"

      Examples:
        | width | height |
        | 1440  | 1000   |
        | 390   | 844    |

    @e2e @module-pf @REQ-UI-030
    Scenario Outline: The unverified obstacle warning stays at the obstacle entry
      Given the raw POH workflow viewport is <width> by <height>
      When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
      And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
      And the pilot declares an obstacle height "50" "ft" at distance "600" "m" with the runway
      Then the unverified obstacle warning stays at the obstacle entry without a dismiss control
      And the active preparation notifications still list "Unverified obstacle data in use"

      Examples:
        | width | height |
        | 1440  | 1000   |
        | 390   | 844    |

    @e2e @module-wx @REQ-UI-030
    Scenario Outline: A dismissed wind limit warning returns when the wind changes
      Given the raw POH workflow viewport is <width> by <height>
      When the pilot imports a synthetic aircraft with wind limits
      And the pilot selects the imported aircraft "D-WIND" in Flight Prep
      And the pilot enters runway heading "270", wind from "150" and speed "20" "kt"
      Then the warning "crosswind limit" is a labelled dismissible alert
      When the pilot dismisses the "crosswind limit" warning
      Then the warning "crosswind limit" is not displayed
      When the pilot opens the briefing pack
      Then the briefing pack states "WARNING: Crosswind exceeds Demonstrated 10 kt"
      When the pilot returns from the briefing pack
      And the pilot enters runway heading "270", wind from "150" and speed "22" "kt"
      Then the warning "crosswind limit" is a labelled dismissible alert

      Examples:
        | width | height |
        | 1440  | 1000   |
        | 390   | 844    |
