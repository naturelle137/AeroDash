@weather @performance @local-flight
Feature: Weather-first inputs
  Synthetic entries prove browser wiring only, never weather or operational validity.

  Scenario Outline: Reuse temperature, wind and QNH entered once in Weather
    Given the manual runway viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-EBPN"
    And the pilot enters temperature "15", wind from "330" at "20" kt and QNH "1013" in Weather
    And the pilot enters runway heading "270" in Performance
    Then Performance shows the Weather temperature, wind and QNH as coming from Weather
    And the weather-first evidence is captured as "online-<width>"
    When the pilot types temperature "30" in Performance
    Then Performance states that its temperature overrides Weather
    When the pilot overrides the takeoff headwind with "-3" kt in Performance
    Then Performance shows "-3" kt as the active takeoff headwind override
    And the weather-first evidence is captured as "override-<width>"
    When the pilot follows the temperature link to Weather
    Then the Weather temperature field has focus

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Missing temperature and wind are each reported once with a Weather link
    Given the manual runway viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-EBPN"
    Then Performance reports the missing temperature and wind once each with Weather links
    And the missing pressure-altitude method is reported by its alert only
    And the weather-first evidence is captured as "missing-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario Outline: Changing the Weather units converts the entered numbers
    Given the manual runway viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-EBPN"
    And the pilot enters temperature "15", wind from "330" at "20" kt and QNH "1013.25" in Weather
    And the pilot changes the Weather wind unit to "mph" and QNH unit to "inHg"
    Then the Weather wind speed reads "23.02" and the QNH reads "29.921"
    And the weather units evidence is captured as "<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @offline
  Scenario Outline: Enter weather manually without connectivity
    Given the manual runway viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-EBPN"
    And the browser goes offline for forecast planning
    And the pilot enters temperature "15", wind from "330" at "20" kt and QNH "1013" in Weather
    And the pilot enters runway heading "270" in Performance
    Then Performance shows the Weather temperature, wind and QNH as coming from Weather
    And the weather-first evidence is captured as "offline-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
