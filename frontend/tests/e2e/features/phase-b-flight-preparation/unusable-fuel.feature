@phase-B @e2e @module-mb @module-fe @H-010 @REQ-FE-002
Feature: Unusable fuel handling in flight preparation
  As a pilot
  I want unusable fuel excluded from my fuel planning but counted in the aircraft mass
  So that endurance is not overstated and the mass is not understated
  Synthetic data verifies software wiring only, not operational performance.

  Scenario Outline: Unusable fuel is excluded from endurance and counted in mass
    Given a synthetic aircraft with a tank holding 10 kg unusable fuel is prepared at <width> pixels wide
    When the pilot loads 50 kg in the tank and plans a consumption of 20 kg/h
    Then the usable fuel is 40.0 kg and the excluded unusable fuel is 10.0 kg
    And the total endurance is 120.0 min
    And the takeoff mass is 890.0 kg

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario Outline: UJ-F-001 A fuel shortfall warning clears after shortening the trip
    Given a synthetic aircraft with a tank holding 10 kg unusable fuel is prepared at <width> pixels wide
    When the pilot loads 50 kg in the tank and plans a consumption of 20 kg/h
    Then the usable fuel is 40.0 kg and the excluded unusable fuel is 10.0 kg
    And the total endurance is 120.0 min
    When the pilot plans 110 minutes with 30 minutes reserve at 20 kg/h
    Then the fuel shortfall warning is displayed
    When the pilot plans 60 minutes with 30 minutes reserve at 20 kg/h
    Then the fuel shortfall warning is cleared

    Examples:
      | width |
      | 390   |
      | 1440  |
