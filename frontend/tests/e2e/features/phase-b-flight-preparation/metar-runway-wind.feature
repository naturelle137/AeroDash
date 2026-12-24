@weather @performance @advanced-open @local-flight
Feature: Current METAR runway wind
  Synthetic weather proves browser wiring only.

  Scenario Outline: METAR wind drives the corrected distances and the pilot can override it
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "s9"
    And the pilot saves a synthetic runway with a heading
    And a synthetic METAR wind of 240 degrees and 12 knots is retrieved
    Then the METAR wind feeds conservative performance corrections at "<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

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
