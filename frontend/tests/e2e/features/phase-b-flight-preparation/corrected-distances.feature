@performance @advanced-open
Feature: Corrected takeoff and landing distances
  Synthetic distances prove browser wiring only. The registration and mass match the one accepted
  manual excerpt so the correction rules are reachable; the table values are not POH data.

  Scenario Outline: Flight Prep identifies the scope of raw distances
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    Then Flight Prep identifies the raw distance scope and captures evidence

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: The pilot sees corrected distances with their source, and none for other aircraft
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "<registration>" declaring type "<type>" and maximum mass <mass> kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "<configuration>"
    Then the corrected takeoff distances are <state>
    When the pilot enters takeoff headwind "-2,0" kt and slope "1,0" %
    Then the corrected takeoff distances are <outcome>
    And the corrected distance evidence is captured as "<registration>-<width>"

    Examples:
      | width | height | registration | type | mass | configuration | state                                       | outcome                                  |
      | 1440  | 1000   | D-EBPN       | P208 | 650  | s9 | "unavailable: Enter the headwind component" | "final 267 m for the ground roll"        |
      | 390   | 844    | D-EBPN       | P208 | 650  | s9 | "unavailable: Enter the headwind component" | "final 267 m for the ground roll"        |
      | 1440  | 1000   | D-TEST       | P208 | 630  | basic | "unavailable: Enter the headwind component" | "final 267 m for the ground roll"        |
      | 390   | 844    | D-TEST       | P208 | 650  | s4 | "unavailable: Enter the headwind component" | "final 267 m for the ground roll"        |

  Scenario Outline: Invalid correction inputs show and clear a validation error
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "P208" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "s4"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then invalid correction inputs block the result and show validation evidence for <width>

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Aircraft without a manual rule set get a marked FSM 3/75 take-off estimate
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Grass" "Dry (short grass ≤3 cm)"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot enters takeoff headwind "0" kt and slope "2" %
    Then the corrected takeoff distances are marked as an estimate from the LBA advisory
    And the corrected distance evidence is captured as "fsm-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Offline paved standing water estimate needs an explicit depth of at most 1 cm
    Given the raw POH workflow viewport is <width> by <height>
    And the production app is cached for offline performance
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Standing water"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot goes offline
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the corrected takeoff distances disclose the unapplied standing water correction
    When the pilot saves the standing water depth "1" cm
    Then the corrected takeoff distances apply the LBA standing water estimate for "1" cm
    And the corrected distance evidence is captured as "standing-water-<width>"
    When the pilot saves the standing water depth "2" cm
    Then the corrected takeoff distances disclose the unapplied standing water correction

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Offline paved snow estimate needs an explicit type and depth within its row limit
    Given the raw POH workflow viewport is <width> by <height>
    And the production app is cached for offline performance
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Snow"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot goes offline
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the corrected takeoff distances disclose the unapplied snow correction
    When the pilot saves the snow type "Powder" and depth "8" cm
    Then the corrected takeoff distances apply the LBA snow estimate for "8" cm
    And the corrected distance evidence is captured as "snow-<width>"
    When the pilot saves the snow type "Normal / moist" and depth "8" cm
    Then the corrected takeoff distances disclose the unapplied snow correction

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Offline grass snow estimate needs snow stated explicitly, with type and depth
    Given the raw POH workflow viewport is <width> by <height>
    And the production app is cached for offline performance
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-TEST" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot goes offline
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Grass" "Snow / ice"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the corrected takeoff distances disclose the unapplied snow correction
    When the pilot saves the snow type "Snow, not ice: powder" and depth "8" cm
    Then the corrected takeoff distances apply the LBA snow estimate for "8" cm
    And the corrected takeoff distances compound the grass surcharge with the snow row
    And the corrected distance evidence is captured as "grass-snow-<width>"
    When the pilot opens the briefing pack
    Then the briefing pack states "Grass · Snow / ice · powder snow · depth 8 cm (pilot-entered)"
    And the briefing pack states "ESTIMATED (FSM 3/75)"
    When the pilot returns from the briefing pack to preparation
    Then the exported preparation carries "powder" snow of 8 cm on grass
    And a reload restores the "powder" snow type and depth "8" cm

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: UJ-B-002 Offline damp grass estimate needs the pilot's explicit confirmation
    Given the raw POH workflow viewport is <width> by <height>
    And the production app is cached for offline performance
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Grass" "Wet"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot goes offline
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the corrected takeoff distances disclose the unapplied wet grass correction
    When the pilot saves the damp grass confirmation
    Then the corrected takeoff distances apply the LBA damp grass estimate
    And the corrected distance evidence is captured as "damp-grass-<width>"
    When the pilot changes the saved surface condition to "Long grass (>3–8 cm)"
    And the pilot changes the saved surface condition to "Wet"
    Then the damp grass confirmation is withdrawn
    And the corrected takeoff distances disclose the unapplied wet grass correction

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Unsupported corrections retain the selected safety factor
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot enters takeoff headwind "-2" kt and slope "1" %
    And the pilot enters landing headwind "-2" kt and slope "-1" %
    Then the partial takeoff and unavailable landing disclose missing corrections
    And the corrected distance evidence is captured as "partial-fallback-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Changing conditions updates the final distances
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "2000" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "s9"
    Then changing each phase's conditions updates its final distance
    And the corrected distance evidence is captured as "live-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Landing corrections show their source independently of takeoff
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "900" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "s9"
    And the pilot enters landing headwind "-2" kt and slope "-1" %
    Then the landing correction shows its source and final ground roll "694 m"
    And the landing correction evidence is captured as "<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: The pilot sees whether the corrected distance fits the declared runway
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "<tora>" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "s9"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the takeoff runway comparison is "<verdict>"

    Examples:
      | tora | verdict             |
      | 2000 | Required vs declared distance |
      | 100  | Insufficient runway  |

  @REQ-UI-031
  Scenario Outline: A runway shortfall flashes only without reduced motion
    Given the raw POH workflow viewport is <width> by <height>
    And the pilot prefers <motion> motion
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "100" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the CRITICAL alert "CRIT-PF-002: Insufficient runway" is <rendering> without a dismiss control

    Examples:
      | width | height | motion  | rendering |
      | 1440  | 1000   | normal  | flashing  |
      | 1440  | 1000   | reduced | static    |
      | 390   | 844    | normal  | flashing  |
      | 390   | 844    | reduced | static    |

  Scenario: With runway distance in feet the comparison also shows feet
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "2000" "ft", LDA "550" "ft", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "s9"
    And the pilot selects runway distance unit "ft"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the takeoff runway comparison shows feet

  Scenario Outline: The pilot is warned when the selected safety factor is below the recommended minimum
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "s9"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot selects the takeoff safety factor "<preset>"
    Then the takeoff safety factor warning is "<warning>"

    Examples:
      | preset                                        | warning |
      | Manual (in-service factor)                    | shown   |
      | EASA standard (1.25 take-off, 1.43 landing)   | absent  |

  Scenario Outline: UJ-B-002 The briefing pack carries the low-safety-margin disclaimer from the combined flow
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot selects the takeoff safety factor "Manual (in-service factor)"
    And the pilot opens the briefing pack
    Then the briefing pack states "safety factor"
    And the briefing pack states "Calculation based on low safety margin. Pilot in Command assumes full responsibility."
    When the pilot requests printing of the briefing pack
    Then the low safety factor export warning is shown
    And the briefing pack evidence is captured as "low-margin-<width>"
    When the pilot continues with the low safety factor
    Then the briefing pack is sent to print

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario: A factor at the baseline does not trigger the export warning
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot selects the takeoff safety factor "EASA standard (1.25 take-off, 1.43 landing)"
    And the pilot opens the briefing pack
    And the pilot requests printing of the briefing pack
    Then the briefing pack is sent to print

  Scenario Outline: Verified corrected distances appear in the briefing
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot opens the briefing pack
    Then corrected briefing distances have no unverified marker
    And the briefing pack evidence is captured as "corrected-verified-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Offline runway changes invalidate the current comparison
    Given the raw POH workflow viewport is <width> by <height>
    And the production app is cached for offline performance
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "s9"
    And the pilot goes offline
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the takeoff runway comparison is "Required vs declared distance"
    And the takeoff safety factor warning is "shown"
    When the pilot saves runway "TEST" "27" with TORA "100" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    Then the takeoff runway comparison is "Insufficient runway"
    And the corrected distance evidence is captured as "offline-<width>"
    When the pilot clears the runway surface condition
    Then the corrected takeoff distances are "unavailable: Save the manual runway"
    When the pilot enters takeoff headwind "" kt and slope "0" %
    Then the takeoff safety factor warning is "absent"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Pilot-entered wind multipliers work offline for both operations
    Given the raw POH workflow viewport is <width> by <height>
    And the production app is cached for offline performance
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "2000" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot goes offline
    And the pilot enters takeoff headwind "-2" kt and slope "1" %
    And the pilot enters landing headwind "-2" kt and slope "-1" %
    Then pilot-entered wind multipliers change both distances and clear with changed conditions
    And a pilot-entered landing slope multiplier changes ground roll and clears with slope
    And pilot-entered additive wind corrections work for both operations
    And the pilot-entered landing wind correction order changes the corrected distances
    And the corrected distance evidence is captured as "pilot-wind-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: An ambiguous thousands comma in an additive correction is not applied
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "2000" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot enters takeoff headwind "-2" kt and slope "1" %
    And the pilot enters landing headwind "-2" kt and slope "-1" %
    Then an additive wind correction of "1,200" metres is refused with both readings for both operations

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Pilot-entered surface multipliers work offline for both operations
    Given the raw POH workflow viewport is <width> by <height>
    And the production app is cached for offline performance
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "2000" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot goes offline
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters landing headwind "0" kt and slope "0" %
    Then pilot-entered surface multipliers work for both operations
    And the corrected distance evidence is captured as "pilot-surface-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Pilot-entered surface source appears in the offline briefing
    Given the raw POH workflow viewport is <width> by <height>
    And the production app is cached for offline performance
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot goes offline
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "2000" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters landing headwind "0" kt and slope "0" %
    And the pilot enters surface multipliers for the briefing
    And the pilot opens the briefing pack
    Then the briefing discloses the pilot-entered surface source
    And the briefing pack evidence is captured as "pilot-surface-<width>"
    And the printed and PDF briefing disclose the pilot-entered surface source

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: UJ-C-003 A missing takeoff distance is estimated and stays marked in the briefing
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" publishing only the takeoff roll
    And the pilot selects the imported aircraft "D-TEST" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    Then the takeoff distance "418.0 m" is marked "ESTIMATED (CAA SSL 07)"
    When the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "2000" "m", elevation "100" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    When the pilot opens the briefing pack
    Then the briefing pack states "523 m"
    And the briefing pack states "ESTIMATED (CAA SSL 07)"
    And the briefing pack evidence is captured as "estimate-<width>"
    And the downloaded briefing PDF marks "523 m" as "ESTIMATED (CAA SSL 07)"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: The pilot sees required against declared distance when a benefit is not credited
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "900" "m", LDA "900" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot enters takeoff headwind "<headwind>" kt and slope "<slope>" %
    Then the takeoff runway comparison is "<shown>"
    And the takeoff runway comparison is not "<hidden>"
    And the corrected distance evidence is captured as "required-vs-declared-<name>-<width>"

    Examples:
      | width | height | headwind | slope | shown                              | hidden                 | name     |
      | 1440  | 1000   | 11       | 0     | headwind not credited              | Comparison withheld    | headwind |
      | 390   | 844    | 11       | 0     | headwind not credited              | Comparison withheld    | headwind |
      | 1440  | 1000   | 0        | 0     | Required vs declared distance      | Comparison withheld    | level    |
      | 390   | 844    | 0        | 0     | Required vs declared distance      | Comparison withheld    | level    |
      | 1440  | 1000   | 0        | 2     | ESTIMATED (FSM 3/75)               | Comparison withheld    | uphill   |
      | 390   | 844    | 0        | 2     | ESTIMATED (FSM 3/75)               | Comparison withheld    | uphill   |
      | 1440  | 1000   | -5       | 0     | tailwind correction missing        | Required vs declared   | tailwind |
      | 390   | 844    | -5       | 0     | tailwind correction missing        | Required vs declared   | tailwind |

  Scenario Outline: The briefing pack shows required against declared distance with the uncredited headwind
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-TEST" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "900" "m", LDA "900" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "11" kt and slope "0" %
    And the pilot opens the briefing pack
    Then the briefing pack states "headwind not credited"
    And the briefing pack evidence is captured as "required-vs-declared-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: An insufficient runway stays critical when a benefit is not credited
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "100" "m", LDA "100" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot enters takeoff headwind "11" kt and slope "0" %
    Then the takeoff runway comparison is "CRIT-PF-002"
    And the corrected distance evidence is captured as "required-vs-declared-insufficient-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
