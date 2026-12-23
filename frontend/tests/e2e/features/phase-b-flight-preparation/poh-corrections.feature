@performance @advanced-open
Feature: POH corrections entered once per aircraft
  Synthetic corrections prove browser wiring only; they are not POH data and not operational validation.

  Scenario Outline: A verified profile's corrections give a cited corrected distance without per-flight factors
    Given the raw POH workflow viewport is <width> by <height>
    When I import a synthetic POH profile for registration "D-TEST" without corrections
    And the pilot opens the POH corrections of "D-TEST"
    And the pilot enters the synthetic "Take-off" correction "Uphill slope" of "10" % per "1" citing "SYNTHETIC p. 5-9"
    And the pilot enters the synthetic "Take-off" correction "Grass: Dry (short grass ≤3 cm)" of "20" % per "" citing "SYNTHETIC p. 5-10"
    Then the POH corrections step is complete and flagged synthetic
    And the POH corrections editor is captured
    When the pilot saves the aircraft
    And the pilot verifies "D-TEST" with initials "TS" and revision "Synthetic rev"
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Grass" "Dry (short grass ≤3 cm)"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot enters takeoff headwind "0" kt and slope "2" %
    Then the corrected takeoff distances cite "SYNTHETIC p. 5-9" from the verified profile

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario: Editing a verified profile returns it to Draft and withdraws the corrections
    Given the raw POH workflow viewport is 1440 by 1000
    When I import a synthetic POH profile for registration "D-TEST" without corrections
    And the pilot opens the POH corrections of "D-TEST"
    And the pilot enters the synthetic "Take-off" correction "Uphill slope" of "10" % per "1" citing "SYNTHETIC p. 5-9"
    And the pilot saves the aircraft
    And the pilot verifies "D-TEST" with initials "TS" and revision "Synthetic rev"
    And the pilot opens the POH corrections of "D-TEST"
    And the pilot enters the synthetic "Landing" correction "Downhill slope" of "5" % per "1" citing "SYNTHETIC p. 5-20"
    And the pilot saves the aircraft
    Then the profile "D-TEST" is shown as Draft
