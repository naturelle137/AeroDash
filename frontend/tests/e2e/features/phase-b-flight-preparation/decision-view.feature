@flight-prep @decision-view @advanced-open @local-flight
Feature: The decision view answers load, fuel and runway at the top of Flight Prep
  Synthetic data verifies software wiring only, not operational performance.

  @e2e @REQ-UI-077 @REQ-UI-080 @REQ-UI-082
  Scenario Outline: A fuel shortfall is named in text and the status card is gone
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "80" kg payload and "40" kg fuel and plans "55" kg trip fuel
    Then the decision view shows the Load, Fuel and Runway blocks above the export tools
    And the decision view marks the fuel as "short by 15.0 kg"
    And Flight Prep shows no overall status
    And the decision view fits the viewport
    And the decision view evidence is captured as "<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-UI-081 @REQ-UI-083
  Scenario Outline: Runway rows pair the final distances with the saved runway and name what is missing
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the decision view pairs the takeoff roll with "TORA 2,000 m"
    And the decision view reads the landing roll as "missing: trip fuel"
    And the decision view evidence is captured as "runway-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-UI-081
  Scenario Outline: A headwind that is not credited keeps the runway pairs and is named once
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "10" kt and slope "0" %
    Then the decision view pairs the takeoff roll with "TORA 2,000 m"
    And the decision view pairs the takeoff distance with "TORA 2,000 m"
    And the decision view names "headwind not credited" once
    And the decision view evidence is captured as "headwind-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-UQ-001
  Scenario Outline: Missing-input links of neighbouring runway rows stay apart on touch widths
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    Then the decision view keeps its missing-input links at least 8 px apart
    And the decision view evidence is captured as "links-<width>"

    Examples:
      | width | height |
      | 390   | 844    |
      | 600   | 900    |
      | 1440  | 1000   |

  @e2e @REQ-DOC-039 @REQ-DOC-040
  Scenario Outline: The downloaded briefing pack opens with the decision view and keeps the rest in a short appendix
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot selects manual configuration "s9"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot plans 30 minutes with 10 minutes reserve and a consumption of "12 L" per hour
    And the pilot opens the briefing pack
    Then the briefing pack carries no per-value unverified tags
    And the briefing pack evidence is captured as "decision-page-<width>"
    When the pilot requests the PDF download of the briefing pack
    And the pilot acknowledges the unverified data for the PDF download
    Then the downloaded PDF has at most 3 pages
    And page one of the downloaded PDF states "Load"
    And page one of the downloaded PDF states "Fuel"
    And page one of the downloaded PDF states "Runway"
    And page one of the downloaded PDF states "Takeoff roll (TOR)"
    And page one of the downloaded PDF states "Pilot in Command assumes full responsibility."
    And page one of the downloaded PDF does not state "Advisory preparation status"
    And the appendix of the downloaded PDF follows the decision view
    And the downloaded PDF does not state "poh-afm"
    And the downloaded PDF does not state "[UNVERIFIED]"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
