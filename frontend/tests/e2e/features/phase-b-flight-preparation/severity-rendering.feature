Feature: Mass & Balance warnings can be dismissed and critical notifications stay
  As a pilot
  I want a warning to be dismissible and a critical notification to stay in view
  So that I can clear a known notice without hiding a limit breach

  Background:
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation

  @e2e @module-mb @REQ-UI-030
  Scenario Outline: Dismissing a warning hides only its banner
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-ECSM"
    And loads a pilot, a rear passenger, and training fuel
    Then the Mass & Balance banner is labelled "WARNING"
    When the pilot dismisses the warning banner
    Then the Mass & Balance banner is not displayed
    And the active preparation notifications still list "Draft Profile Active"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @module-mb @REQ-UI-031
  Scenario Outline: A critical notification cannot be dismissed and flashes only without reduced motion
    When the viewport for occupancy is <width> pixels wide
    And the pilot prefers <motion> motion
    And the pilot selects aircraft "D-ECSM"
    And loads four heavy adults and maximum baggage
    Then the Mass & Balance banner is labelled "CRITICAL"
    And the Mass & Balance banner offers no dismiss control
    And the critical banner is <rendering>

    Examples:
      | width | motion  | rendering |
      | 1440  | normal  | flashing  |
      | 1440  | reduced | static    |
      | 390   | normal  | flashing  |
      | 390   | reduced | static    |
