@privacy @regression
Feature: Keep, erase and restore local aircraft data
  Synthetic aircraft and deterministic browser API failures verify software behavior, not physical devices.

  Scenario Outline: UJ-D-004 Denied storage retains data until access is restored and deletion retried
    Given Privacy holds saved data at <width> by <height>
    When the pilot deletes all data while the <store> getter is denied
    Then Privacy reports incomplete erasure and still clears reachable stores
    When storage access is restored and the pilot retries deletion
    Then Privacy reports successful erasure and the retained data is gone

    Examples:
      | store          | width | height |
      | localStorage   | 1440  | 1000   |
      | sessionStorage | 1440  | 1000   |
      | localStorage   | 390   | 844    |
      | sessionStorage | 390   | 844    |

  Scenario Outline: UJ-D-004 A fleet backup survives deletion and returns as unverified Drafts
    Given the manual runway viewport is <width> by <height>
    When I import the synthetic Test POH exchange file
    And I explicitly verify the Test POH profile in Fleet
    And the pilot downloads a fleet backup from Privacy
    And the pilot starts deleting all data and cancels
    Then the fleet still counts 1 profile
    When the pilot confirms deletion of all data
    Then Privacy reports successful erasure
    When the pilot previews the saved backup in Fleet and cancels
    Then no aircraft was restored
    When the pilot restores the saved backup
    Then the restored aircraft "D-TEST" is an unverified Draft
    And the restore evidence is captured

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
