@flight-prep @decision-view @advanced-open
Feature: The decision view estimates the aircraft's height at each obstacle saved with the runway
  Synthetic climb tables and obstacles verify software wiring only, not operational performance or clearance.

  @e2e @REQ-PF-008 @REQ-PF-104
  Scenario Outline: An obstacle below the estimated aircraft height reads as an estimate with its margin
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile "D-EBPN" with a synthetic climb table
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves the obstacle "Trees" of height "15" "m" at distance "300" "m" with the runway
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the decision view row for "Trees" reads "aircraft ≈ 203 m (ESTIMATED) · obstacle 15 m · +188 m"
    And the decision view row for "Trees" is not marked as failing
    And the obstacle evidence of the decision view is captured as "clear-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-PF-009
  Scenario Outline: An obstacle the estimate does not clear stands out by colour and text
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile "D-EBPN" with a synthetic climb table
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves the obstacle "Mast" of height "400" "m" at distance "300" "m" with the runway
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the decision view row for "Mast" reads "not above the obstacle"
    And the decision view row for "Mast" is marked as failing
    And the obstacle evidence of the decision view is captured as "not-above-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-PF-009
  Scenario Outline: An obstacle inside the takeoff distance gets no height estimate
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile "D-EBPN" with a synthetic climb table
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "150" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves the obstacle "Fence" of height "3" "m" at distance "10" "m" with the runway
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the decision view row for "Fence" reads "inside the takeoff distance to 50 ft: no height estimate"
    And the decision view row for "Fence" does not state an aircraft height
    And the obstacle evidence of the decision view is captured as "within-tod-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-PF-009
  Scenario Outline: Without a climb table the row names it and links to the aircraft profile
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile "D-EBPN" without a climb table
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves the obstacle "Trees" of height "15" "m" at distance "300" "m" with the runway
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the decision view row for "Trees" reads "missing: POH climb table (aircraft profile)"
    And the obstacle evidence of the decision view is captured as "missing-<width>"
    When the pilot follows the missing climb table link of "Trees"
    Then the aircraft profile editor of "D-EBPN" is open
    And the climb section of the aircraft editor is open

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-PF-104
  Scenario Outline: A climb table entered in the aircraft editor gives the obstacle row its estimate
    Given the raw POH workflow viewport is <width> by <height>
    When I import a synthetic POH profile "D-EBPN" without a climb table
    And the pilot enters the synthetic climb table and climb speed in the editor of "D-EBPN"
    And I verify the synthetic POH profile "D-EBPN" in Fleet
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves the obstacle "Trees" of height "15" "m" at distance "300" "m" with the runway
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the decision view row for "Trees" reads "aircraft ≈ 203 m (ESTIMATED) · obstacle 15 m · +188 m"
    And the obstacle evidence of the decision view is captured as "entered-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-PF-008
  Scenario Outline: The briefing pack carries the obstacle rows on page one and the method once
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile "D-EBPN" with a synthetic climb table
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves the obstacle "Trees" of height "15" "m" at distance "300" "m" with the runway
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot opens the briefing pack
    Then the briefing pack states "ESTIMATED"
    And the briefing pack states "Trees 15 m at 300 m past TORA end"
    And the briefing pack evidence is captured as "obstacle-climb-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
