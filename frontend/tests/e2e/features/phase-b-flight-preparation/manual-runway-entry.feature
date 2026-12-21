@performance @offline @advanced-open
Feature: Offline manual runway entry
  Synthetic runway values prove browser wiring and storage, never airport data or a runway assessment.

  Scenario Outline: Enter, edit and reload a manual runway while offline
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance and then loses connectivity
    When the pilot saves runway "TEST" "09" with TORA "2000" "ft", LDA "550" "m", elevation "-12" "ft" and surface "Paved" "Wet"
    Then the saved runway shows TORA "2000 ft (609.6 m)", LDA "550 m (550.0 m)" and elevation "-12 ft (-3.7 m)"
    And the runway is labelled as a user-entered declaration
    When the pilot changes the LDA to "1800" "ft"
    Then the saved runway is no longer shown as current
    When the pilot saves the runway inputs
    And the pilot reloads the app
    Then the runway form still holds LDA "1800" in "ft" and TORA "2000" in "ft"
    And the saved runway shows TORA "2000 ft (609.6 m)", LDA "1800 ft (548.6 m)" and elevation "-12 ft (-3.7 m)"
    And the field elevation is not used as pressure altitude
    And the manual runway evidence is captured as "offline-<width>"
    When the pilot clears the runway inputs
    And the pilot reloads the app
    Then no saved runway is shown

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Enter a manual runway with a decimal comma
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot saves runway "TEST" "09" with TORA "914,4" "m", LDA "550,5" "m", elevation "-12,5" "ft" and surface "Paved" "Wet"
    Then the saved runway shows TORA "914.4 m (914.4 m)", LDA "550.5 m (550.5 m)" and elevation "-12.5 ft (-3.8 m)"
    And the manual runway evidence is captured as "comma-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Deleting all local data also removes the runway shown in the same session
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot saves runway "TEST" "09" with TORA "1000" "m", LDA "900" "m", elevation "-12" "ft" and surface "Paved" "Dry"
    And the pilot deletes all local data from Privacy
    And the pilot returns to Performance without reloading
    Then no saved runway is shown
    And the runway form is empty
    When the pilot reloads the app
    Then no saved runway is shown
    And the runway form is empty

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Metre and foot declarations are retained independently
    Given the manual runway viewport is <width> by 1000
    And the pilot opens Performance
    When the pilot saves runway "TEST" "<rwy>" with TORA "<tora>" "<toraUnit>", LDA "<lda>" "<ldaUnit>", elevation "<elev>" "<elevUnit>" and surface "Grass" "Damaged turf"
    And the pilot reloads the app
    Then the saved runway shows TORA "<toraShown>", LDA "<ldaShown>" and elevation "<elevShown>"

    Examples:
      | width | rwy | tora  | toraUnit | lda  | ldaUnit | elev   | elevUnit | toraShown              | ldaShown              | elevShown              |
      | 1440  | 18  | 3280  | ft       | 1000 | m       | -100   | ft       | 3280 ft (999.7 m)      | 1000 m (1000.0 m)     | -100 ft (-30.5 m)      |
      | 390   | 36  | 304.8 | m        | 1000 | ft      | -30.48 | m        | 304.8 m (304.8 m)      | 1000 ft (304.8 m)     | -30.48 m (-100.0 ft)   |

  Scenario: A runway without surface condition is not saved
    Given the manual runway viewport is 390 by 844
    And the pilot opens Performance
    When the pilot enters runway "TEST" "27" with TORA "800" "m", LDA "700" "m", elevation "0" "m" and surface type "Paved" only
    And the pilot saves the runway inputs
    Then saving is refused because "Select the surface condition."
    And no saved runway is shown

  Scenario Outline: Unusable available distances are not saved
    Given the manual runway viewport is 1440 by 1000
    And the pilot opens Performance
    When the pilot enters runway "TEST" "27" with TORA "<tora>" "m", LDA "<lda>" "<ldaUnit>", elevation "100" "m" and surface "Paved" "Dry"
    And the pilot saves the runway inputs
    Then saving is refused because "<message>"
    And no saved runway is shown

    Examples:
      | tora     | lda | ldaUnit | message                                   |
      |          | 700 | m       | Enter TORA as a decimal number.    |
      | 0        | 700 | m       | TORA must be greater than zero.           |
      | -800     | 700 | m       | TORA must be greater than zero.           |
      | Infinity | 700 | m       | Enter TORA as a decimal number.    |
      | 800      | NaN | m       | Enter LDA as a decimal number.     |
      | 800      | 700 |         | Select the LDA unit (m or ft).            |

  Scenario Outline: Declare airport name, ASDA and slope and copy the slope only on request
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot enters runway "TEST" "09" with TORA "1000" "m", LDA "900" "m", elevation "0" "m" and surface "Paved" "Dry"
    And the pilot declares airport name "Testfield", ASDA "950" "m" and slope "1.5" "Down"
    And the pilot saves the runway inputs
    Then the saved runway shows airport name "Testfield", ASDA "950 m" and slope "1.5 % down (pilot-declared)"
    And the takeoff runway slope is empty
    When the pilot uses the declared slope for takeoff
    Then the takeoff runway slope is "-1.5"
    And the manual runway evidence is captured as "declared-<width>"
    When the pilot changes the LDA to "800" "m"
    Then the takeoff runway slope is empty

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Damaged or newer saved runway data is never used
    Given the manual runway viewport is 390 by 844
    And the browser holds <stored> manual runway data
    When the pilot opens Performance
    Then the pilot is told "<message>"
    And no saved runway is shown
    When the pilot clears the runway inputs
    And the pilot reloads the app
    Then no storage problem is reported

    Examples:
      | stored  | message                                     |
      | damaged | damaged or invalid                          |
      | newer   | newer format version 9                      |

  Scenario Outline: Recall recent manual airports without connectivity
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance and then loses connectivity
    When the pilot saves runway "TESA" "09" with TORA "1000" "m", LDA "900" "m", elevation "0" "ft" and surface "Paved" "Dry"
    And the pilot saves runway "TESB" "27" with TORA "1200" "m", LDA "1100" "m", elevation "0" "ft" and surface "Paved" "Dry"
    And the pilot reloads the app
    And the pilot selects recent airport "TESA"
    Then the recent airport "TESA" is first and its manual runway is restored
    And the manual runway evidence is captured as "recent-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: UJ-C-002 Plan an unlisted strip with pilot-entered runway and obstacle
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-TEST" in Flight Prep
    And the pilot loads "60" kg payload and "40" kg fuel and plans "20" kg trip fuel
    Then the estimated arrival mass is "830.0 kg"
    When the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves an unlisted grass strip "Test family strip" runway "27" heading "270" with TORA "600" m and LDA "550" m
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters landing headwind "0" kt and slope "0" %
    Then the runway is labelled as a user-entered declaration
    And the takeoff runway comparison is "Required vs declared distance"
    And the landing runway comparison is "Insufficient runway" with "Required 644 m · LDA 550.0 m"
    And the landing correction evidence is captured as "unlisted-strip-<width>"
    When the pilot declares an obstacle height "50" "ft" at distance "600" "m" with the runway
    Then the unverified obstacle warning is shown
    And the obstacle evidence is captured as "unlisted-strip-<width>"
    When the pilot opens the briefing pack
    Then the briefing pack states "Test family strip"
    And the briefing pack states "User-entered, not airport-validated"
    And the briefing pack states "WARNING: Unverified obstacle data in use"
    And the briefing pack states "clearance cannot be determined"
    And the briefing pack states "the final distance over 50 ft exceeds the declared LDA"
    And the briefing pack evidence is captured as "unlisted-strip-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
