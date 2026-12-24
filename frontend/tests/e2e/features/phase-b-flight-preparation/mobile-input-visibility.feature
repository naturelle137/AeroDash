@performance @offline @narrow-layout @advanced-open @local-flight
Feature: Flight Prep inputs stay clear of fixed navigation
  Synthetic aircraft entries test layout only.

  Scenario Outline: Keyboard focus keeps every Flight Prep input visible on a phone
    Given the Flight Prep viewport is <width> by <height> and a synthetic aircraft is cached
    When the pilot reopens Flight Prep offline
    And the pilot prepares mass, fuel and manual runway performance offline
    Then every Flight Prep input stays clear of the fixed strips when focused by keyboard

    Examples:
      | width | height |
      | 390   | 844    |
      | 375   | 667    |
