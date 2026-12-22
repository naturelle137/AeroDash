@offline @sys @advanced-open
Feature: Departure preparation without connectivity
  Synthetic aircraft and runway values prove browser wiring, never aircraft or airport data.

  Scenario Outline: UJ-G-003 Offline takeoff calculation uses the stored profile and manual weather
    Given the Flight Prep viewport is <width> by <height> and a synthetic aircraft is cached
    When the pilot reopens Flight Prep offline
    Then online forecast data is unavailable
    When the pilot prepares mass, fuel and manual runway performance offline
    And the pilot enters runway heading "270", wind from "330" and speed "20" "kt"
    Then the wind components show "Headwind" "10.0 kt" and crosswind "17.4 kt from the right"
    And the briefing preview contains the offline preparation
    And the briefing pack states "Headwind: 10.0 kt."
    And the briefing pack states "missing: takeoff wind component"
    And the briefing pack states "Not entered for decision"
    And the journey evidence is captured as "uj-g-003-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
