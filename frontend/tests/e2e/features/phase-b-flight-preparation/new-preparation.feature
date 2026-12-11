Feature: Start the next leg with one action
  As a pilot
  I want to clear my preparation in one step
  So that nothing from the previous leg carries over

  Background:
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation

  @phase-B @e2e @module-mb
  Scenario: A new preparation can be undone
    When the pilot selects aircraft "D-ECSM"
    And loads four heavy adults with reduced baggage
    And the pilot starts a new preparation
    Then no payload is entered
    When the pilot undoes the new preparation
    Then the entered payload is back
