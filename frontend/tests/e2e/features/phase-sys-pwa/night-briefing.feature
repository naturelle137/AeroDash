@offline @sys @advanced-open
Feature: Night preparation without connectivity
  Synthetic aircraft and runway values prove browser wiring, never aircraft or airport data.

  Scenario Outline: UJ-D-001 Dark offline preparation ends in a flagged, self-contained briefing
    Given the manual runway viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot switches to the dark theme
    And connectivity is lost and the app is reopened
    Then the dark theme is active
    When the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the pilot saves runway "TEST" "09" with TORA "900" "m", LDA "800" "m", elevation "1250" "ft" and surface "Paved" "Dry"
    And the pilot derives pressure altitude from QNH "1008" "hPa" and field elevation "" "ft"
    And the pilot copies the saved runway elevation
    Then the derived pressure altitude is "1394 ft" from field elevation "1250 ft" copied from runway "TEST 09"
    When the pilot changes the QNH to "800"
    Then no derived pressure altitude is shown and the pilot is told "outside the supported 850–1100 hPa model range"
    When the pilot changes the QNH to "940"
    Then the pilot is warned "WARN-UI-001"
    When the pilot confirms the QNH entry "940" "hPa"
    Then the QNH warning is confirmed by the pilot and still active
    And the journey evidence is captured as "uj-d-001-dark-<width>"
    When the pilot opens the briefing pack
    And the pilot requests the PDF download of the briefing pack
    Then the PDF download is blocked pending acknowledgment of unverified data
    When the pilot acknowledges the unverified data for the PDF download
    Then the downloaded PDF does not state "[UNVERIFIED]"
    And the downloaded PDF states "Calculation based on unverified external data. Pilot in Command assumes full responsibility."
    And the downloaded PDF states "WARNING: QNH 940"
    And the downloaded PDF states "WARNING: Draft Profile Active"
    And the journey evidence is captured as "uj-d-001-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
