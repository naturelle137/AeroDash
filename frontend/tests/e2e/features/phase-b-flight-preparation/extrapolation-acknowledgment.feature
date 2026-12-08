@performance
Feature: Bounded extrapolation with acknowledgment
  Synthetic Test aircraft proves browser wiring, never aviation correctness.

  Scenario Outline: Every extrapolation outcome is shown honestly
    Given the raw POH workflow viewport is <width> by <height>
    And the verified synthetic Test POH aircraft is open in Performance
    When the pilot enters mass "900" kg
    Then four raw Test distances are computed inside the envelope
    When the pilot enters mass "1050" kg
    Then the extrapolated distances are withheld until acknowledged
    When the pilot acknowledges the extrapolated data
    Then the extrapolated estimate "384.0 m" is shown with its penalty note
    And the extrapolation evidence is captured as "acknowledged-<width>"
    When the pilot changes the temperature to "11" °C
    Then the extrapolated distances are withheld until acknowledged
    And the extrapolation evidence is captured as "revoked-<width>"
    When the pilot enters mass "1100" kg
    Then the extrapolated estimate is shown only after a fresh acknowledgment
    When the pilot enters mass "1101" kg
    Then the distances are blocked beyond the extrapolation limit
    And the extrapolation evidence is captured as "blocked-<width>"
    When the pilot enters mass "700" kg
    Then the distance "121.0 m" is shown at the documented minimum without an acknowledgment
    And the extrapolation evidence is captured as "benefit-capped-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: UJ-C-001 Hot and high conditions are penalised until the limit and refused beyond it
    Given the raw POH workflow viewport is <width> by <height>
    And the verified synthetic hot-and-high Test POH aircraft is open in Performance
    When the pilot enters mass "900" kg
    And the pilot changes the temperature to "54" °C
    Then the extrapolated distances are withheld until acknowledged
    When the pilot acknowledges the extrapolated data
    Then the extrapolated estimate "312.0 m" is shown with its penalty note
    And the extrapolation evidence is captured as "hot-acknowledged-<width>"
    When the pilot changes the temperature to "57" °C
    Then the distances are refused because "temperature 57 °C" exceeds the table maximum "50 °C"
    And the extrapolation evidence is captured as "hot-refused-<width>"
    When the pilot changes the temperature to "20" °C
    And the pilot enters pressure altitude "11100" ft directly
    Then the distances are refused because "pressure altitude 11100 ft" exceeds the table maximum "10000 ft"
    And the extrapolation evidence is captured as "high-refused-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: UJ-E-003 Block unsupported cold temperature boundary
    Given the raw POH workflow viewport is <width> by <height>
    And the synthetic Test aircraft with decreasing temperature distances is open in Performance
    When the pilot enters mass "900" kg
    And the pilot changes the temperature to "-30" °C
    Then the cold temperature distance is blocked with an explanation

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
