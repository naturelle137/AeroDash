@performance @offline @advanced-open
Feature: Obstacles saved with the runway
  Synthetic entries prove browser wiring only; no obstacle clearance is ever claimed. The estimated heights are in obstacle-climb.feature.

  Scenario Outline: Save an obstacle with the runway while offline and keep it after reload
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance and then loses connectivity
    When the pilot declares an obstacle height "50" "ft" at distance "600" "m" with the runway
    Then the saved obstacle is listed with the runway
    And the obstacle evidence is captured as "offline-<width>"
    When the pilot reloads and still sees the obstacle with the runway
    Then the saved obstacle is listed with the runway
    When the pilot deletes the runway obstacles
    Then no obstacle is listed with the runway

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Reject an invalid obstacle at the field
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Performance
    When the pilot tries to save an obstacle height "-5" "ft" at distance "600" "m"
    Then the obstacle height error "Obstacle height must be greater than zero." is shown
    And no obstacle is listed with the runway

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Obstacles entered once appear on a new preparation from that runway
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot declares two obstacles with the runway
    And the pilot starts a new preparation
    Then the Flight Prep lists the obstacle "Tree line" and "Mast" without input
    And the saved obstacles are listed with the runway

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: The briefing carries the obstacle row, the missing climb table and the method once
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the browser goes offline for forecast planning
    And the pilot declares an obstacle height "50" "ft" at distance "600" "m" with the runway
    Then the saved obstacle is listed with the runway
    And the obstacle rows are accessible around mobile navigation
    And the obstacle evidence is captured as "briefing-input-<width>"
    When the pilot reloads and still sees the obstacle with the runway
    Then the saved obstacle is listed with the runway
    When the pilot opens the briefing pack
    Then the briefing pack states "50 ft above aerodrome elevation, 600 m beyond the end of TORA"
    And the briefing pack states "missing: POH climb table (aircraft profile)"
    And the briefing pack states "no turn, acceleration, engine failure or pilot margin"
    And the briefing pack evidence is captured as "obstacle-<width>"
    When the pilot closes the briefing and deletes the runway obstacles
    Then no obstacle is listed with the runway

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
      | 320   | 700    |

  Scenario Outline: A new obstacle row starts in the preferred units
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot prefers field elevation in "m" and runway distances in "ft"
    Then a new obstacle row starts in height unit "m" and distance unit "ft"
    And the obstacle evidence is captured as "preferred-units-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
