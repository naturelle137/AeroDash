@weather @performance @advanced-open
Feature: Current METAR runway wind
  Synthetic weather proves browser wiring only.

  Scenario Outline: Current METAR wind and pilot overrides
    Given the manual runway viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-EBPN"
    And the pilot saves a synthetic runway with a heading
    And a synthetic METAR is retrieved
    Then current METAR wind is used for the runway at "<width>"
    When the pilot enters a gust and the METAR wind changes at "<width>"
    And the METAR reports a gust at "<width>"
    And the pilot overrides and clears the runway wind
    Then unavailable METAR wind produces no components

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
