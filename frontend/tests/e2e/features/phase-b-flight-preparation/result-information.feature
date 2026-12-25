Feature: Explain flight preparation results
  @e2e @module-mb @REQ-UI-012
  Scenario Outline: Result information is accessible on desktop and mobile
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    Then the result information is available at <width> pixels

    Examples:
      | width |
      | 1440  |
      | 390   |
      | 320   |

  @e2e @module-mb @REQ-MB-016
  Scenario Outline: The Briefing Pack lists mass, arm and moment for every loaded station
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-ECSM"
    And loads four heavy adults with reduced baggage
    Then the Briefing Pack lists mass, arm and moment for "Front Seats" and "Baggage Area 1" but none for "Baggage Area 2"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @module-mb @REQ-SYS-051
  Scenario Outline: Results follow the chosen mass and arm units
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-ECSM"
    And loads four heavy adults with reduced baggage
    And the pilot shows the results in pounds and inches
    Then the Briefing Pack lists the station coordinates also in pounds, inches and inch-pounds
    And the envelope chart is labelled in pounds and inches

    Examples:
      | width |
      | 1440  |
      | 390   |
