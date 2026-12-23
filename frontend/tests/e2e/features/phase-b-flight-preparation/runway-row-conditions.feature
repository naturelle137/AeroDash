@flight-prep @decision-view @advanced-open
Feature: Runway rows name their conditions, mark estimates and link the input that supplies a missing value
  Synthetic data verifies software wiring only, not operational performance.

  @e2e
  Scenario Outline: A distance computed from an FSM estimate is marked on the screen and on page one of the briefing
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-TEST" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "900" "m", LDA "900" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "2" %
    Then the decision view marks the runway row "tod" as "ESTIMATED (FSM 3/75)"
    And the decision view evidence is captured as "estimate-<width>"
    When the pilot opens the briefing pack
    Then page one of the briefing pack marks the runway row "tod" as "ESTIMATED (FSM 3/75)"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: A wind component that waits for a stored magnetic variation links to the variation field
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-TEST" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "900" "m", LDA "900" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "" kt and slope "0" %
    And the pilot enters landing headwind "" kt and slope "0" %
    And the pilot stores a magnetic runway bearing without variation and enters a true wind
    Then the decision view reads the runway row "tor" as "missing: magnetic variation of TEST"
    And the runway row "tor" links to the field "manual-runway-variation"
    And Flight Prep shows no raw validation code
    And the decision view evidence is captured as "variation-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: A tailwind without a profile correction links to the aircraft's POH corrections
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-TEST" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "900" "m", LDA "900" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "-8" kt and slope "0" %
    Then the decision view reads the runway row "tor" as "missing: tailwind correction (aircraft profile)"
    And the decision view evidence is captured as "tailwind-<width>"
    When the pilot follows the link of the runway row "tor"
    Then the aircraft editor shows its POH corrections

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: A grass departure and a paved destination each name their own conditions
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-TEST" declaring type "C172" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-TEST" in Flight Prep
    And the pilot saves runway "EDXB" "05" with TORA "900" "m", LDA "900" "m", elevation "420" "ft" and surface "Paved" "Dry"
    And the pilot saves runway "EDXA" "26" with TORA "900" "m", LDA "900" "m", elevation "1250" "ft" and surface "Grass" "Dry (short grass ≤3 cm)"
    And the pilot plans a flight to the saved runway "EDXB" "05" with destination QNH "1013" hPa and temperature "14" °C
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "12" °C in Flight Prep
    Then the runway conditions of the "takeoff" group name "EDXA" and "Grass"
    And the runway conditions of the "landing" group name "EDXB" and "Paved"
    And the shared runway line names neither pressure altitude nor surface
    And the decision view fits the viewport
    And the decision view evidence is captured as "conditions-<width>"
    When the pilot opens the briefing pack
    Then page one of the briefing pack names the "landing" conditions "EDXB"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
