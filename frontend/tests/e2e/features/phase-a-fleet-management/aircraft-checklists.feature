Feature: Aircraft checklists
  Scenario Outline: Create and reorder a checklist on desktop and mobile
    Given a single Draft profile "D-EBPN" already exists in the fleet
    And the pilot is on the Fleet page
    When the pilot creates a checklist with two items and moves the second item up at width <width>
    Then the saved checklist keeps its title and item order after reload at width <width>

    Examples:
      | width |
      | 1440  |
      | 390   |
