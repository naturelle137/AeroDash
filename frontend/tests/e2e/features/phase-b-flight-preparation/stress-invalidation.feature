@performance @flight-prep @advanced-open @local-flight
Feature: Current results under rapid preparation changes
  Synthetic aircraft and distances test software wiring only.

  Scenario Outline: UJ-STRESS-001 Rapid aircraft, runway and wind changes
    Given a synthetic preparation at <width> pixels wide
    When the pilot rapidly alternates aircraft, runway and wind inputs
    Then only results for the current preparation are visible

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario: UJ-STRESS-002 A change withdraws an open briefing before export
    Given a synthetic preparation at 1440 pixels wide
    When an input changes with the briefing open
    Then the stale briefing cannot be printed or downloaded

  Scenario: UJ-STRESS-003 Reload restores persisted preparation only
    Given a synthetic preparation at 1440 pixels wide
    When the pilot reloads during preparation
    Then the saved runway and the latest preparation entries return
