Feature: Reveal CG migration risk across burn sequences
  As a pilot
  I want to see CG behavior under all fuel burn sequences
  So that I can identify dangers hidden by a single-line trend

  Background:
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation

  @phase-B @e2e @burn-polygon @module-mb
  Scenario: UJ-B-004 Alternative burn sequence pushes CG beyond aft envelope limit
    When the pilot selects aircraft "D-EMTK"
    And loads a pilot with a rear passenger and aft baggage
    And fills both fuel tanks to capacity
    Then a critical notification "CG Migration Limit Exceeded" is displayed

  @phase-B @e2e @burn-polygon @module-mb
  Scenario: UJ-B-004 Redistributing load resolves burn-sequence CG migration violation
    When the pilot selects aircraft "D-EMTK"
    And loads a pilot with a rear passenger and aft baggage
    And fills both fuel tanks to capacity
    And the pilot moves the passenger forward and reduces aft baggage
    Then the center of gravity remains within the envelope during the flight
    And no critical notifications are displayed

  @phase-B @e2e @burn-polygon @module-mb
  Scenario Outline: UJ-B-004 Loading chart shows every burn sequence and a burn-down region
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EMTK"
    And loads a pilot with a rear passenger and aft baggage
    And fills both fuel tanks to capacity
    Then the loading chart labels every burn sequence
    And the loading chart shades a burn-down region that does not decide limits

    Examples:
      | width |
      | 390   |
      | 1440  |
