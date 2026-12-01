Feature: Fleet editor asks before discarding unsaved changes
  Scenario Outline: Keep editing or discard when leaving with unsaved changes
    Given a single Draft profile "D-EBPN" already exists in the fleet
    And the pilot is on the Fleet page
    When the pilot edits the aircraft "D-EBPN" and changes its source unit at width <width>
    And the pilot cancels the edit
    Then the editor asks whether to discard the changes
    When the pilot chooses to keep editing
    Then the pilot is still editing the aircraft
    When the pilot cancels the edit
    And the pilot chooses to discard the changes
    Then the pilot has left the aircraft editor
    And the stored profile "D-EBPN" keeps its source unit

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario: Browser back from an edited aircraft asks first
    Given a single Draft profile "D-EBPN" already exists in the fleet
    And the pilot is on the Fleet page
    When the pilot edits the aircraft "D-EBPN" and changes its source unit at width 1440
    And the pilot goes back in the browser
    Then the editor asks whether to discard the changes
