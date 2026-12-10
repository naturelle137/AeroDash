@flight-prep
Feature: Trip time from distance and ground speed
  Synthetic data verifies software wiring only, not operational performance.

  Scenario Outline: The trip time fills the duration only when applied
    Given the Flight Prep viewport is <width> by <height> and a synthetic aircraft is cached
    When the pilot reopens Flight Prep offline
    And the pilot enters a trip of 101 nm at 120 kt for duration-based fuel planning
    Then the trip time of 51 minutes is offered and the flight duration is still empty
    When the pilot applies the trip time
    Then the flight duration is 51 minutes
    When the pilot edits the flight duration to 55 minutes
    Then the distance and ground speed entries are unchanged
    And trip time evidence is captured at <width> pixels
    And the trip time helper is still open with the entered distance after a reload

    Examples:
      | width | height |
      | 390   | 844    |
      | 1440  | 1000   |
