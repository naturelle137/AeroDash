@phase-A @fleet
Feature: Units follow the selected aircraft in a mixed fleet
  As a pilot who flies metric and imperial aircraft
  I want every entry and result to name its unit
  So that I never read a number in the wrong system
  Synthetic data verifies software wiring only, not operational limits.

  @phase-A @e2e
  Scenario Outline: UJ-A-002 Switching from a metric to an imperial aircraft changes the entry units
    Given the fleet holds a synthetic metric and a synthetic imperial test aircraft
    And the pilot uses a screen <width> pixels wide
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-TMET"
    And the pilot loads "15" at "Baggage"
    Then station "Baggage" is entered in "kg"
    And station "Fuel Tank" is entered in "L"

    When the pilot selects aircraft "D-TIMP"
    Then station "Baggage" is entered in "lb"
    And station "Fuel Tank" is entered in "USG"
    When the pilot loads "180" at "Seats"
    And the pilot loads "20" at "Baggage"
    And the pilot loads "30" at "Fuel Tank"
    Then every mass and balance result is labelled "kg" or "m"
    When the pilot chooses result units "lb" and "in"
    Then every mass and balance result is labelled "lb" or "in"
    And the takeoff mass limit reads "2600.0 lb"
    And the CG envelope chart is labelled in "lb" and "in"

    Examples:
      | width |
      | 390   |
      | 1440  |
