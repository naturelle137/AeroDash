@performance @flight-prep @advanced-open
Feature: Stress journeys at load, density and connectivity limits
  Synthetic aircraft and distances test software wiring only, never aviation correctness.

  Scenario Outline: UJ-STRESS-004 Heavy load with aft balance is flagged before departure
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EAMB"
    And loads heavy rear passengers and aft baggage
    And adds a full fuel load
    Then a critical notification "CG Migration Limit Exceeded" is displayed

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario Outline: UJ-STRESS-005 Hot and high takeoff keeps a density altitude warning
    Given the raw POH workflow viewport is <width> by <height>
    And the verified synthetic hot-and-high Test POH aircraft is open in Performance
    When the pilot enters mass "900" kg
    And the pilot changes the temperature to "54" °C
    Then the high density altitude warning cannot be dismissed

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: UJ-STRESS-006 Upper-axis extrapolation stays withheld until acknowledged
    Given the raw POH workflow viewport is <width> by <height>
    And the verified synthetic Test POH aircraft is open in Performance
    When the pilot enters mass "1050" kg
    Then the extrapolated distances are withheld until acknowledged
    When the pilot acknowledges the extrapolated data
    Then the extrapolated estimate "384.0 m" is shown with its penalty note

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: UJ-STRESS-007 Offline reopen keeps the entries made before connectivity was lost
    Given the Flight Prep viewport is <width> by <height> and a synthetic aircraft is cached
    When the pilot enters payload "100" kg before connectivity is lost
    And the pilot reopens Flight Prep offline
    Then the payload "100" kg is still entered

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
