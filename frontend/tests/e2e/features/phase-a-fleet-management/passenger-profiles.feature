Feature: Passenger standard-weight profiles
  Scenario Outline: Manage passenger profiles on desktop and mobile
    Given a single Draft profile "D-EBPN" already exists in the fleet
    And the pilot is on the Fleet page
    When the pilot manages passenger profiles at width <width>
    Then the saved passenger profiles survive reload at width <width>

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario Outline: An incomplete passenger weight is flagged and blocks saving at width <width>
    Given a single Draft profile "D-EBPN" already exists in the fleet
    And the pilot is on the Fleet page
    When the pilot enters the incomplete passenger weight "12." at width <width>
    Then the passenger weight keeps "12." flagged as invalid and saving is blocked

    Examples:
      | width |
      | 1440  |
      | 390   |
