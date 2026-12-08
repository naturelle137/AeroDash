@flight-prep @briefing-pack @advanced-open
Feature: Verify a runway declaration before briefing
  Synthetic aircraft and runway values prove browser wiring, never aircraft or airport data.

  Scenario Outline: UJ-D-002 Verify runway fields one by one, then the rest, and export without markers
    Given the manual runway viewport is <width> by <height>
    When I import the synthetic Test POH exchange file
    And I explicitly verify the Test POH profile in Fleet
    And the pilot prepares a flight with the verified Test profile
    And the pilot saves runway "TEST" "09" with source "Synthetic source"
    Then the runway fields "TORA, LDA, Field elevation, Surface" are unverified
    When the pilot verifies the runway field "TORA"
    And the pilot verifies the runway field "LDA"
    And the pilot verifies the runway field "Field elevation"
    Then the runway fields "TORA, LDA, Field elevation" are verified
    And the runway fields "Surface" are unverified
    When the pilot opens the briefing pack
    And the pilot requests the PDF download of the briefing pack
    Then the PDF download is blocked pending acknowledgment of unverified data
    When the pilot marks all as verified
    Then the briefing pack preview is invalidated without acknowledgment
    When the pilot opens the briefing pack again
    Then the briefing runway carries no unverified marker
    And the journey evidence is captured as "uj-d-002-<width>"
    When the pilot downloads the briefing pack PDF without any warning
    Then the downloaded PDF states "Synthetic source"
    And the downloaded PDF does not state "[UNVERIFIED]"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
