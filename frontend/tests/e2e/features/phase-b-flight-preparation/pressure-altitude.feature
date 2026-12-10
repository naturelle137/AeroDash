@performance @offline
Feature: Explicit pressure-altitude method
  Synthetic Test aircraft and runway values prove browser wiring and arithmetic, never aircraft or airport data.

  Scenario Outline: Derive pressure altitude from QNH and field elevation while offline
    Given the raw POH workflow viewport is <width> by <height>
    When I import the synthetic Test POH exchange file
    And I explicitly verify the Test POH profile in Fleet
    And the pilot opens Performance and then loses connectivity
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    Then raw distances are refused until a pressure-altitude method is chosen
    When the pilot enters pressure altitude "1000" ft directly
    Then the takeoff roll is "220.0 m" using pressure altitude "1000 ft, entered directly"
    When the pilot derives pressure altitude from QNH "1000" "hPa" and field elevation "457.2" "m"
    Then the derived pressure altitude is "1864 ft" from field elevation "457.2 m (1500.0 ft)" entered by the pilot
    And the takeoff roll is "228.7 m" using pressure altitude "1864 ft, derived from QNH and field elevation"
    When the pilot changes the QNH to "1001"
    Then the QNH edit updates raw distances live
    When the pilot switches back to direct pressure-altitude entry
    Then the direct pressure altitude still reads "1000"
    And the takeoff roll is "220.0 m" using pressure altitude "1000 ft, entered directly"
    And the pressure-altitude evidence is captured as "derived-<width>"
    When the pilot reloads the app
    Then no pressure-altitude method or derived value remains

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Enter pressure altitude directly in metres
    Given the raw POH workflow viewport is <width> by <height>
    When I import the synthetic Test POH exchange file
    And I explicitly verify the Test POH profile in Fleet
    And the pilot opens Performance and then loses connectivity
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    When the pilot enters pressure altitude "304.8" m directly
    Then the takeoff roll is "220.0 m" using pressure altitude "304.8 m (1000 ft, rounded up; unrounded value used), entered directly"
    And the direct pressure-altitude evidence is captured as "direct-metres-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Invalid QNH or field elevation never yields a pressure altitude
    Given the manual runway viewport is 390 by 844
    And the pilot opens Performance
    When the pilot derives pressure altitude from QNH "<qnh>" "<qnhUnit>" and field elevation "<elevation>" "<elevationUnit>"
    Then no derived pressure altitude is shown and the pilot is told "<message>"

    Examples:
      | qnh     | qnhUnit | elevation | elevationUnit | message                                        |
      | NaN     | hPa     | 100       | ft            | Enter QNH as a finite decimal number.          |
      | 1013    |         | 100       | ft            | Select the QNH unit (hPa, inHg or mmHg).                 |
      | 849     | hPa     | 100       | ft            | outside the supported 850–1100 hPa model range |
      | 1100.5  | hPa     | 100       | ft            | outside the supported 850–1100 hPa model range |
      | 1013    | hPa     | Infinity  | m             | Enter field elevation as a finite decimal number. |
      | 1013    | hPa     | 100       |               | Select the field elevation unit (ft or m).     |
      | 1013    | hPa     | -458      | m             | outside the supported -1500 to 15000 ft        |
      | 1,013   | hPa     | 100       | ft            | could mean 1.013 or 1013                       |
      | 1013    | hPa     | 1,500     | ft            | could mean 1.500 or 1500                       |
      | 1,013.2 | hPa     | 100       | ft            | Enter QNH as a finite decimal number.          |
      | 1013    | hPa     | 1,0,0     | ft            | Enter field elevation as a finite decimal number. |

  Scenario Outline: Missing QNH and field elevation are asked for once, without errors
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot derives pressure altitude from QNH "" "hPa" and field elevation "" "ft"
    Then the pilot is asked only to "Enter QNH and field elevation."
    When the pilot derives pressure altitude from QNH "" "hPa" and field elevation "100" "ft"
    Then the pilot is asked only to "Enter QNH."

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: A decimal comma gives the same pressure altitude as a decimal point
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot derives pressure altitude from QNH "1013,25" "hPa" and field elevation "1500,0" "ft"
    Then the derived pressure altitude is "1500 ft" from field elevation "1500,0 ft (1500.0 ft)" entered by the pilot

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: QNH entered in inHg or mmHg gives the pressure altitude of its hPa equivalent
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot derives pressure altitude from QNH "<qnh>" "<qnhUnit>" and field elevation "1500" "ft"
    Then the derived pressure altitude is "<altitude> ft" from field elevation "1500 ft (1500.0 ft)" entered by the pilot

    Examples:
      | width | height | qnh   | qnhUnit | altitude |
      | 1440  | 1000   | 29.53 | inHg    | 1864     |
      | 390   | 844    | 750   | mmHg    | 1867     |

  Scenario: QNH outside the standard band warns without blocking
    Given the manual runway viewport is 1440 by 1000
    And the pilot opens Performance
    When the pilot derives pressure altitude from QNH "940" "hPa" and field elevation "-30.48" "m"
    Then the pilot is warned "WARN-UI-001"
    And the derived pressure altitude is "1962 ft" from field elevation "-30.48 m (-100.0 ft)" entered by the pilot

  Scenario Outline: A QNH outside the standard band is confirmed for that value only
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot derives pressure altitude from QNH "940" "hPa" and field elevation "0" "ft"
    And the pilot confirms the QNH entry "940" "hPa"
    Then the QNH warning is confirmed by the pilot and still active
    When the pilot derives pressure altitude from QNH "941" "hPa" and field elevation "0" "ft"
    Then the QNH warning is not confirmed

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @advanced-open
  Scenario Outline: A saved runway elevation is used only on request and never outlives its runway
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot saves runway "TEST" "09" with TORA "1000" "m", LDA "900" "m", elevation "-12" "ft" and surface "Paved" "Dry"
    And the pilot derives pressure altitude from QNH "1013.25" "hPa" and field elevation "" ""
    Then no derived pressure altitude is shown
    When the pilot copies the saved runway elevation
    Then the derived pressure altitude is "-12 ft" from field elevation "-12 ft (-12.0 ft)" copied from runway "TEST 09"
    When the pilot changes the LDA to "1800" "ft"
    Then the copied field elevation has been removed
    When the pilot saves the runway inputs
    And the pilot copies the saved runway elevation
    And the pilot deletes all local data from Privacy
    And the pilot returns to Performance without reloading
    Then no pressure-altitude method or derived value remains
    And no saved runway is shown

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Temperature outside the standard range is advised without blocking while offline
    Given the raw POH workflow viewport is <width> by <height>
    When I import the synthetic Test POH exchange file
    And I explicitly verify the Test POH profile in Fleet
    And the pilot opens Performance and then loses connectivity
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    Then no temperature advisory is shown
    When the pilot enters temperature "50" °C
    Then no temperature advisory is shown
    When the pilot enters temperature "50.5" °C
    Then the temperature advisory names "50.5" °C
    And the temperature advisory evidence is captured as "above-<width>"
    When the pilot confirms the temperature entry "50.5" °C
    Then the temperature advisory is confirmed by the pilot and still active
    And the temperature confirmation evidence is captured as "above-<width>"
    When the pilot enters temperature "50.6" °C
    Then the temperature advisory is not confirmed
    When the pilot enters temperature "-40" °C
    Then no temperature advisory is shown
    When the pilot enters temperature "-41" °C
    Then the temperature advisory names "-41" °C
    When the pilot clears the temperature
    Then no temperature advisory is shown

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
