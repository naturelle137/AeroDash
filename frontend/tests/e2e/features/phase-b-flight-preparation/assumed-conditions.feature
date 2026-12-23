@flight-prep @decision-view @advanced-open
Feature: Each runway block names the wind component and slope it assumes
  Synthetic corrections verify software wiring only, not operational performance.

  @e2e
  Scenario Outline: Headwind and level at takeoff, tailwind and uphill at landing are named in both views
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "headwind on the total distance" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "10" kt and slope "0" %
    And the pilot enters landing headwind "-3" kt and slope "1" %
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    Then the decision view names the runway assumptions "Takeoff assumes headwind 10 kt" and "Landing assumes tailwind 3 kt"
    And the decision view names the runway assumptions "level" and "slope 1 % up"
    And the decision view fits the viewport
    And the decision view evidence is captured as "assumed-conditions-<width>"
    And the briefing pack names the same runway assumptions

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
