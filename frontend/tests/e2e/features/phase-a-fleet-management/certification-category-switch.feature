Feature: Switch certification category and enforce utility constraints
  As a pilot
  I want category-specific limits and stations to update when I change certification category
  So that I do not plan an aerobatic flight with normal-category assumptions

  Background:
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation

  @phase-A @e2e @category-switch @module-mb
  Scenario: UJ-A-003 Utility category applies tighter limits and removes rear-seat loading
    When the pilot selects aircraft "D-ECSM"
    And loads a pilot, a rear passenger, and training fuel
    Then the takeoff mass limit reflects the selected category
    And the rear seat station is available for loading

    When the pilot switches the certification category to "Utility"
    Then the takeoff mass limit reflects the selected category
    And the rear seat station is not available for loading
    And the takeoff mass no longer includes the rear passenger
    And the total mass is within MTOM
    And no critical notifications are displayed
    And the baggage areas are available but left empty
    And the only warning is the unverified draft-profile notice

    When the pilot switches the certification category to "Normal"
    Then the rear seat station keeps the rear passenger

  @phase-A @e2e @category-switch @module-mb
  Scenario Outline: UJ-A-003 Utility category exposes an over-limit load in the briefing pack
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-ECSM"
    And loads a heavy front-seat load and training fuel
    Then the takeoff mass limit reflects the selected category
    And the total mass is within MTOM
    When the pilot switches the certification category to "Utility"
    Then the takeoff mass limit reflects the selected category
    And a critical notification "MTOM Exceeded" is displayed
    When the pilot opens the briefing pack
    Then the briefing pack states "CRITICAL: MTOM Exceeded"
    And the briefing pack evidence is captured as "utility-over-limit-<width>"
    When the pilot requests printing of the briefing pack
    Then printing is blocked pending acknowledgment of unverified data

    Examples:
      | width |
      | 390   |
      | 1440  |
