Feature: Steppers do not overwrite a rejected loading entry
  As a pilot
  I want a rejected loading entry to stay visible and unchanged
  So that the loading is never silently understated

  @e2e @module-mb @REQ-SYS-026
  Scenario Outline: Steppers are unavailable while the loading entry is rejected
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EBPN"
    And the pilot enters the ambiguous value "1,500" for "Pilot & Passenger"
    Then the steppers of "Pilot & Passenger" are unavailable
    And "Pilot & Passenger" still shows "1,500" with its error

    Examples:
      | width |
      | 1440  |
      | 390   |
