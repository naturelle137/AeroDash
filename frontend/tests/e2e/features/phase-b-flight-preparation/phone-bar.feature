@phone-bar
Feature: One bar on phones
  Synthetic aircraft entries test wiring only.

  Scenario Outline: A phone keeps the screen for the flight and the Summary one tap away
    Given the Flight Prep language viewport is 390 by 844
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    And the pilot selects aircraft "D-EBPN"
    When the pilot chooses the language "<language>"
    Then at every step the fixed chrome is at most 127 pixels high
    And at every step one tap opens the Summary
    And at every step the Briefing Pack action is one tap away
    And the main navigation is still offered

    Examples:
      | language |
      | English  |
      | Deutsch  |

  Scenario: Other pages keep their header and navigation on phones
    Given the Flight Prep language viewport is 390 by 844
    And the fleet holds the synthetic Mass & Balance test aircraft
    Then the Fleet page keeps its header pinned above the main navigation

  Scenario: A wide screen keeps the section strip and the Briefing Pack in place
    Given the Flight Prep language viewport is 1440 by 900
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    And the pilot selects aircraft "D-EBPN"
    Then the wide layout pins the section strip below the header
