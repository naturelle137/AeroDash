@phone-bar
Feature: Flight Prep starts with the first input on a phone
  Synthetic aircraft entries test wiring only.

  Scenario Outline: A new preparation shows the date and the departure without scrolling
    Given the Flight Prep language viewport is 390 by 844
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot chooses the language "<language>"
    Then the date and time and the departure are on the first screen
    And the section links are left to the bar but reachable by keyboard

    Examples:
      | language |
      | English  |
      | Deutsch  |

  Scenario Outline: A restored preparation shows the date and the departure without scrolling
    Given the Flight Prep language viewport is 390 by 844
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    And the pilot selects aircraft "D-EBPN"
    And the pilot enters a payload
    When the pilot chooses the language "<language>"
    And the pilot returns to Flight Prep after a reload
    Then the date and time and the departure are on the first screen
    And the restored draft notice says when it was saved and to check the values
    And the demo and a new preparation are one tap away
    And clearing the restored draft still asks for confirmation
    And the restored draft notice can be dismissed

    Examples:
      | language |
      | English  |
      | Deutsch  |

  Scenario: A wide screen keeps the section links
    Given the Flight Prep language viewport is 1440 by 900
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    Then the section links are shown
    And the date and time and the departure are on the first screen
