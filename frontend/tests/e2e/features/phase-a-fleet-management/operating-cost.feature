Feature: Operating cost per flight hour
  Scenario Outline: Enter, keep and clear operating cost
    Given a single Draft profile "D-EBPN" already exists in the fleet
    And the pilot is on the Fleet page
    When the pilot enters an operating cost of "185.50" with fuel included at width <width>
    Then the operating cost "185.5" with fuel included survives reload
    When the pilot clears the operating cost at width <width>
    Then no operating cost is stored

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario Outline: Reject an ambiguous operating cost
    Given a single Draft profile "D-EBPN" already exists in the fleet
    And the pilot is on the Fleet page
    When the pilot enters an ambiguous operating cost at width <width>
    Then no operating cost is stored

    Examples:
      | width |
      | 1440  |
      | 390   |
