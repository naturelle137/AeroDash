@flight-prep @decision-view @advanced-open @local-flight
Feature: Takeoff and landing roll pairs follow the aircraft profile corrections
  Synthetic corrections verify software wiring only, not operational performance.

  @e2e
  Scenario Outline: A headwind stated for the total distance keeps both roll pairs and is named once
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "headwind on the total distance" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "10" kt and slope "0" %
    And the pilot enters landing headwind "10" kt and slope "0" %
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    Then the decision view pairs the takeoff roll with "TORA 2,000 m"
    And the decision view pairs the landing roll with "LDA 550 m"
    And the decision view names "headwind not credited to the ground roll" once
    And the decision view evidence is captured as "roll-headwind-total-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: A tailwind stated for all distances corrects both rolls
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "tailwind on all distances" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "-8" kt and slope "0" %
    And the pilot enters landing headwind "-8" kt and slope "0" %
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    Then the decision view pairs the takeoff roll with "TORA 2,000 m"
    And the decision view pairs the landing roll with "LDA 550 m"
    And the decision view evidence is captured as "roll-tailwind-all-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: A tailwind stated for the total distance only leaves the landing roll missing
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "tailwind on the total distance" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "-8" kt and slope "0" %
    And the pilot enters landing headwind "-8" kt and slope "0" %
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    Then the decision view reads the landing roll as missing "tailwind correction for the ground roll (aircraft profile)"
    And the decision view reads the takeoff roll as "tailwind correction for the ground roll (aircraft profile)"
    And the decision view evidence is captured as "roll-tailwind-total-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: An uphill slope withholds the takeoff roll and keeps the landing roll with its benefit named
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "uphill slope on the total distance" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "2" %
    And the pilot enters landing headwind "0" kt and slope "2" %
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    Then the decision view reads the takeoff roll as "uphill slope correction for the ground roll (aircraft profile)"
    And the decision view pairs the landing roll with "LDA 550 m"
    And the decision view names "uphill slope not credited to the ground roll" once
    And the decision view evidence is captured as "roll-uphill-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
