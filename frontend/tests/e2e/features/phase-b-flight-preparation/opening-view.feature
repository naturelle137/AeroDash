@flight-prep @decision-view @advanced-open @local-flight
Feature: Flight Prep opens on the answers once the flight is complete
  Synthetic aircraft verify software wiring only, not operational performance.

  @e2e
  Scenario Outline: A complete flight reloads onto the three answers
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "headwind on the total distance" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "10" kt and slope "0" %
    And the pilot enters landing headwind "10" kt and slope "0" %
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot reloads Flight Prep
    Then the load, fuel and runway answers are in the first viewport
    And the opening view evidence is captured as "complete-<width>"
    When the pilot chooses to edit the flight
    Then the Flight step is in the first viewport

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: An incomplete flight reloads onto the Flight step
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "headwind on the total distance" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot reloads Flight Prep
    Then the Flight step is in the first viewport
    And the opening view evidence is captured as "incomplete-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
