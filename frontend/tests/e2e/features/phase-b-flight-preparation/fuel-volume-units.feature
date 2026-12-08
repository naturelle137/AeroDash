@flight-prep
Feature: Fuel volume units give the same fuel mass
  Synthetic data verifies software wiring only, not operational performance.

  Scenario Outline: UJ-F-001 The same consumption in litres and US gallons gives the same fuel mass and endurance
    Given the Flight Prep viewport is <width> by <height> and a synthetic aircraft is cached
    When the pilot reopens Flight Prep offline
    And the pilot plans 120 minutes with 30 minutes reserve and a consumption of "37.85411784 L" per hour
    Then the fuel plan shows the fuel mass and endurance
    When the pilot plans 120 minutes with 30 minutes reserve and a consumption of "10 US gal" per hour
    Then the fuel plan shows the same fuel mass and endurance
    And fuel unit evidence is captured at <width> pixels

    Examples:
      | width | height |
      | 390   | 844    |
      | 1440  | 1000   |

  Scenario Outline: The same tank load in litres and US gallons gives the same fuel mass and endurance
    Given a synthetic aircraft with a single-fuel tank measured in "<unit>" is prepared at <width> pixels wide
    When the pilot loads a tank quantity of <quantity> and plans a consumption of 10 kg/h
    Then the usable fuel is 27.2 kg and the excluded unusable fuel is 0.0 kg
    And the total endurance is 163.5 min
    And the takeoff mass is 877.3 kg

    Examples:
      | width | unit | quantity    |
      | 390   | L    | 37.85411784 |
      | 390   | gal  | 10          |
      | 1440  | L    | 37.85411784 |
      | 1440  | gal  | 10          |

  Scenario Outline: UJ-F-002 A volume quantity on a tank with fuels of different density is not converted
    Given a synthetic aircraft with a tank permitting fuels of different density is prepared at <width> pixels wide
    When the pilot loads 50 L in the tank
    Then volume conversion is unavailable for the tank with the Fleet editor reason
    And mixed density evidence is captured at <width> pixels

    Examples:
      | width |
      | 390   |
      | 1440  |
